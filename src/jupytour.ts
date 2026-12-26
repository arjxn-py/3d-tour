import type { IJupyterGISModel } from '@jupytergis/schema';
import type { ServerConnection } from '@jupyterlab/services';
import type { CameraOptions, Map as MapLibre } from 'maplibre-gl';

import { Connection } from './connection';
import { showCredits } from './credits';
import { edit } from './editor';
import { Heights } from './heights';
import { climbFor, highlightsAround, highlightsAt, type Climb, type Highlight, type Stop } from './highlights';
import type { Footing, LightRequest, LightResult } from './light.worker';
import { Menus } from './menus';
import { Message } from './message';
import { KEEPS_PLACES, PARIS, isSame, nearestDestination, savePlaces, savedPlaces, type Destination } from './places';
import { element } from './pin';
import { hidePosition } from './privacy';
import type { FromServer, Person } from './protocol';
import { Scene } from './scene';
import { hasImagery, type Imagery } from './scenery';
import { EYE, MAX_LATITUDE, RANGE, bearing, groundDistance, metresPerPixel, moved, ZOOM, type Place } from './terrain';
import { stayAboveToasts } from './toasts';
import { Tour } from './tour';
import { Tray, type Empty } from './tray';
import type { Spot } from './view';

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const SLOW = 700;
const TURN_INTERVAL = 100;
const CLOSE_ZOOM = 8;
const RESUME_ZOOM = 14;
const SETTLE = 400;
const NEAREST = 4000;
const WIDER = 4;
const FARTHEST = 200_000;
const MANY = 40;
const NEARBY = 3000;
const BESIDE = 50;
const FACE_FROM = 300;
const FACE_WITHIN = 12_000;
const WORLD_ZOOM = 2;
const LEARNED = 'jupytour:learned';
const SHARP = 1;
const MOVING = 3;

type Standing = Place & { name: string | null; bearing?: number };
type Start = Standing & { zoom: number; climb?: Climb };
type Asked = Omit<LightRequest, 'id' | 'lift' | 'bearing' | 'targets'> & { name: string | null };

export interface JupytourOptions {
  map: MapLibre;
  model: IJupyterGISModel;
  path: string;
  serverSettings: ServerConnection.ISettings;
  imagery: Imagery;
  resume: boolean;
  inView: boolean;
  toggleJupyter?(): void;
  touring(): void;
  stopped(): void;
}

export class Jupytour {
  private readonly worker = new Worker(new URL('./light.worker.js', import.meta.url), {
    type: 'module'
  });
  private readonly map: MapLibre;
  private readonly camera: CameraOptions;
  private readonly listeners: { unsubscribe(): void }[];
  private readonly model: IJupyterGISModel;
  private readonly showPosition: () => void;
  private readonly showPanels: () => void;
  private readonly stopped: () => void;
  private readonly storageKey: string;
  readonly menus: Menus;
  private readonly heights: Heights;
  private readonly tray: Tray;
  private readonly controls = element('controls');
  private readonly message = new Message(this.controls);
  private readonly hideCredits: () => void;
  private readonly scene: Scene;
  private readonly connection: Connection;
  private readonly tour: Tour;
  private place: Place;
  private placeName: string | null;
  private going: Spot & { bearing?: number };
  private people: Person[] = [];
  private asked: Asked | null = null;
  private answering: Asked;
  private highlights: Highlight[] = [];
  private empty: Empty = 'loading';
  private inSight = new Map<string, Spot>();
  private area?: { centre: Place; radius: number };
  private arriving = false;
  private lookNext = false;
  private facing?: number;
  private settling = 0;
  private lift = EYE;
  private working = false;
  private posted = 0;
  private slow = 0;
  private turning = 0;

  constructor(options: JupytourOptions) {
    const { map, model, path, serverSettings, imagery, resume, inView, toggleJupyter, touring, stopped } = options;
    this.map = map;
    this.model = model;
    this.camera = {
      center: map.getCenter(),
      zoom: map.getZoom(),
      bearing: map.getBearing(),
      pitch: map.getPitch()
    };
    this.listeners = [
      map.on('remove', () => this.dispose()),
      map.on('movestart', () => clearTimeout(this.settling)),
      map.on('moveend', () => {
        clearTimeout(this.settling);
        this.settling = window.setTimeout(() => void this.findHighlights(), SETTLE);
      })
    ];
    this.showPosition = hidePosition(model);
    const { leftPanelOpen = true, rightPanelOpen = true } = model.getUIState();
    model.setUIState({ leftPanelOpen: false, rightPanelOpen: false });
    this.showPanels = () => model.setUIState({ leftPanelOpen, rightPanelOpen });
    this.stopped = stopped;
    this.storageKey = `jupytour:${path}`;
    const isNew = !localStorage.getItem(this.storageKey);
    const start = this.start(resume, inView);
    this.place = this.going = start;
    this.placeName = start.name;

    const bar = element('bar');
    this.controls.append(bar);
    map.getContainer().append(this.controls);
    this.listeners.push(stayAboveToasts(this.controls));
    this.heights = new Heights(bar, {
      climb: climb => void this.standAt({ ...this.going, lift: EYE }, this.placeName, climb),
      raise: (lift, moving) => {
        this.lift = lift;
        this.scene.raise(lift, moving);
        this.light({ place: this.place, name: this.placeName, cell: moving ? MOVING : SHARP });
      }
    });
    this.tray = new Tray(bar, {
      look: () => this.look(),
      tour: () => this.startTour(),
      visit: (stop, isMine) => this.visit(stop, isMine),
      save: stop => this.toggleSaved(stop),
      move: (stop, position) => this.put(stop, position),
      editPlace: stop => void this.editPlace(stop)
    });
    this.tray.hint = !localStorage.getItem(LEARNED);
    this.menus = new Menus(this.controls, {
      goTo: destination => this.goTo(destination),
      lookAt: id => this.scene.look(this.people.find(person => person.id === id)),
      send: (type, text) => this.send(type, text),
      showSatellite: shown => (this.scene.satellite = shown),
      showSight: shown => (this.scene.shaded = shown),
      toggleJupyter
    });

    const satellite = !hasImagery(map);
    this.scene = new Scene(map, start, imagery, {
      canStand: () => model.currentMode === 'panning',
      isGlobe: () => model.getUIState().mapView === 'globe',
      stand: (target, name = null, climb) => {
        this.tour.pause();
        void this.standAt(target, name, climb);
      },
      open: (place, name) => void this.openAt(place, name),
      drag: target => {
        this.lookNext = false;
        this.light({ place: target, name: null, cell: MOVING });
      },
      turn: () => {
        this.turning ||= window.setTimeout(() => {
          this.turning = 0;
          this.stand();
        }, TURN_INTERVAL);
      },
      removeNote: id => void this.connection.send({ type: 'remove', id }),
      look: looking => {
        this.lookNext &&= looking;
        this.tray.looking = looking;
        this.tour.looking = looking;
      },
      lookAround: () => {
        if (!localStorage.getItem(LEARNED)) {
          localStorage.setItem(LEARNED, 'yes');
          this.tray.hint = false;
          if (matchMedia('(hover: hover)').matches) {
            this.message.show('Scroll to zoom in, and walk with W A S D or the arrow keys. Hold Shift to run.');
          }
        }
      }
    });
    this.tour = new Tour(bar, {
      opened: touring,
      visit: (stop, stops) => {
        this.tray.mark(stop, stops);
        this.scene.visit(stop);
      },
      look: stop => this.lookFrom(stop),
      goTo: destination => this.goTo(destination),
      closed: () => {
        this.tray.mark();
        this.showTourButton();
        void this.findHighlights();
      }
    });
    this.hideCredits = showCredits(this.controls, map);
    this.scene.satellite = this.menus.satellite = satellite;
    model.sharedMetadataChanged.connect(this.showSaved, this);
    this.showSaved();
    this.connection = new Connection(
      serverSettings,
      path,
      message => this.receive(message),
      online => {
        this.tray.online = online;
        this.menus.company.show();
      }
    );
    this.worker.onmessage = ({ data }: MessageEvent<LightResult>) => this.lit(data);
    this.scene.travel(start, start.zoom);
    if (inView) {
      this.lookNext = true;
      this.scene.look(undefined, 0);
      if (isNew) {
        this.tray.welcome();
      }
    } else if (isNew && this.camera.zoom! < CLOSE_ZOOM) {
      this.message.show('Your map was zoomed out, so this starts at a famous place. To stand on your own map, zoom in first.');
    }
    void this.standAt(start, start.name, start.climb);
  }

  stop(): void {
    this.scene.restoreMap();
    this.dispose();
    this.map.jumpTo(this.camera);
  }

  private dispose(): void {
    clearTimeout(this.slow);
    clearTimeout(this.turning);
    clearTimeout(this.settling);
    this.listeners.forEach(listener => listener.unsubscribe());
    this.model.sharedMetadataChanged.disconnect(this.showSaved, this);
    this.tour.dispose();
    this.hideCredits();
    this.controls.remove();
    this.worker.terminate();
    this.connection.close();
    this.scene.dispose();
    this.showPosition();
    this.showPanels();
    this.stopped();
  }

  private start(resume: boolean, inView: boolean): Start {
    const zoom = this.map.getZoom();
    const { lng, lat } = this.map.getCenter();
    const saved = localStorage.getItem(this.storageKey);
    if (saved && (resume || zoom < CLOSE_ZOOM)) {
      return { zoom: RESUME_ZOOM, ...JSON.parse(saved) };
    }
    const [first] = this.saved();
    if (resume && first && groundDistance({ lng, lat }, first) > RANGE) {
      return { ...first, zoom: RESUME_ZOOM, climb: climbFor(first) };
    }
    return zoom < WORLD_ZOOM ? PARIS
      : zoom < CLOSE_ZOOM ? nearestDestination({ lng, lat })
      : {
          lng,
          lat,
          zoom,
          name: null,
          bearing: inView ? this.map.getBearing() : undefined,
          climb: resume ? undefined : 'roof'
        };
  }

  private async standAt(
    place: Spot & { bearing?: number },
    known: string | null,
    climb?: Climb
  ): Promise<void> {
    this.arriving = true;
    this.facing = place.bearing;
    this.going = place;
    this.lift = place.lift ?? EYE;
    this.scene.raise(this.lift, false);
    this.tray.hideHeight();
    const name = known ?? (await highlightsAt(place))[0]?.name ?? null;
    if (this.going !== place) {
      return;
    }
    this.working = false;
    this.light({ place, name, climb, cell: SHARP });
  }

  private goTo(destination: Destination): void {
    this.tour.end();
    this.area = undefined;
    this.empty = 'loading';
    this.highlights = [];
    this.listHighlights();
    void highlightsAt(destination);
    this.scene.travel({ bearing: 0, ...destination }, destination.zoom);
    void this.standAt(destination, destination.name);
  }

  private look(): void {
    if (this.scene.isLooking) {
      this.scene.leaveLook();
    } else if (this.arriving) {
      this.lookNext = true;
    } else if (!this.scene.isInPicture(this.place)) {
      this.lookNext = true;
      void this.standAt(this.map.getCenter().wrap(), null, 'roof');
    } else {
      this.scene.look(this.bestView());
    }
  }

  private startTour(): void {
    if (this.tour.isPaused) {
      this.tour.resume();
      return;
    }
    const mine = this.saved();
    const { listed } = this.tray;
    const centre = this.map.getCenter().wrap();
    const isHere = this.tray.isMine || mine.some(stop => groundDistance(centre, stop) < RANGE);
    const isMine = mine.length > 1 && (isHere || listed.length < 2);
    this.tour.open(isMine ? this.saved : () => listed);
  }

  private showTourButton(): void {
    this.tray.showTour(Math.max(this.highlights.length, this.saved().length), this.tour.isPaused);
  }

  private lookFrom(stop: Stop): void {
    if (this.scene.isLooking) {
      this.scene.leaveLook();
      return;
    }
    this.lookNext = true;
    void this.standAt(stop, stop.name, climbFor(stop));
  }

  private bestView(): Place | undefined {
    if (this.facing !== undefined) {
      return moved(this.place, this.facing, FACE_WITHIN);
    }
    return this.highlights.find(highlight => {
      const distance = groundDistance(this.place, highlight);
      return distance > FACE_FROM && distance < FACE_WITHIN;
    });
  }

  private visit(stop: Stop, isMine: boolean): void {
    if (this.tour.goTo(stop)) {
      return;
    }
    const saved = this.saved();
    const index = saved.findIndex(place => isSame(place, stop));
    if (isMine) {
      this.tour.open(this.saved, index);
    } else {
      this.tour.open(() => [saved[index] ?? stop]);
    }
  }

  private async openAt(place: Place, name: string): Promise<void> {
    const near = await highlightsAt(place);
    const stop = near.find(highlight => highlight.name === name) ?? near[0];
    this.tour.open(() => [stop ?? { ...place, name, kind: 'Monument' }]);
  }

  private async findHighlights(): Promise<void> {
    const { isLooking } = this.scene;
    if (this.tour.isOpen && !isLooking) {
      return;
    }
    const zoom = this.map.getZoom();
    const centre = isLooking ? this.place : this.map.getCenter().wrap();
    const metres = metresPerPixel(centre.lat) * 2 ** (ZOOM - zoom);
    const { clientWidth, clientHeight } = this.map.getContainer();
    const radius = Math.max(NEAREST, clientWidth * metres, clientHeight * metres);
    if (radius > FARTHEST) {
      this.area = undefined;
      this.empty = 'far';
      this.highlights = [];
      this.listHighlights();
      return;
    }
    if (!isLooking && !this.scene.isInPicture(this.place)) {
      void this.standAt(centre, null, 'roof');
    }
    const { area } = this;
    if (area && radius * 6 > area.radius && groundDistance(area.centre, centre) + radius < area.radius * 1.2) {
      return;
    }
    this.area = { centre, radius: isLooking ? radius * WIDER : radius };
    const found = await highlightsAround(centre, this.area.radius).catch(error => console.error(error));
    if (this.area?.centre !== centre) {
      return;
    }
    if (!found) {
      this.area = undefined;
      this.empty = 'failed';
      this.listHighlights();
      return;
    }
    this.empty = 'none';
    this.highlights = found.slice(0, MANY);
    this.listHighlights();
    this.showPlace();
    if (!this.asked) {
      const climb = this.arriving ? this.answering?.climb : undefined;
      this.light({ place: this.place, name: this.placeName, climb, cell: SHARP });
    }
  }

  private listHighlights(): void {
    this.scene.showHighlights(this.highlights);
    this.scene.showSeen(
      this.highlights.flatMap(stop => {
        const spot = this.inSight.get(stop.title);
        return spot ? [{ ...stop, ...spot }] : [];
      })
    );
    this.tray.showHighlights(
      this.highlights.map(stop => ({ ...stop, inSight: this.inSight.has(stop.title) })),
      this.empty
    );
    this.showTourButton();
  }

  private readonly saved = (): Stop[] => savedPlaces(this.model);

  private showSaved(): void {
    this.tray.showMine(this.saved());
    this.showTourButton();
  }

  private toggleSaved({ name, kind, title, lng, lat }: Stop): void {
    const places = savedPlaces(this.model);
    const stop = { name, kind, title, lng, lat };
    const index = places.findIndex(place => isSame(place, stop));
    if (index < 0) {
      savePlaces(this.model, [...places, stop]);
      this.warn();
      return;
    }
    savePlaces(this.model, places.toSpliced(index, 1));
    this.message.show(`Removed ${name} from your tour.`, () => this.put(places[index], index));
  }

  private async editPlace(stop?: Stop): Promise<void> {
    const { lng, lat } = this.place;
    const bearing = this.scene.isLooking ? Math.round(this.scene.bearing) : undefined;
    const spot = stop ?? { name: this.placeName ?? '', kind: 'My place', lng, lat, bearing };
    const before = savedPlaces(this.model);
    const edited = await edit(
      stop ? 'Edit this stop' : 'Add this spot to your tour',
      spot,
      stop ? before.findIndex(place => isSame(place, stop)) : before.length,
      stop ? before.length : before.length + 1
    );
    if (edited) {
      const { position, ...changes } = edited;
      this.put(spot, position, { ...spot, ...changes });
      this.warn();
    }
  }

  private put(stop: Stop, position: number, changed = stop): void {
    const others = savedPlaces(this.model).filter(place => !isSame(place, stop));
    savePlaces(this.model, others.toSpliced(position, 0, changed));
  }

  private warn(): void {
    if (!KEEPS_PLACES) {
      this.message.show('Your tour will be gone when you close this page.');
    }
  }

  private light(request: Asked): void {
    if (Math.abs(request.place.lat) > MAX_LATITUDE) {
      this.message.show('That is too close to the pole. Pick somewhere further away.');
      return;
    }
    this.asked = request;
    this.place = request.place;
    this.placeName = request.name;
    this.showPlace();
    if (!this.working) {
      this.working = true;
      clearTimeout(this.slow);
      this.slow = window.setTimeout(() => (this.tray.loading = true), SLOW);
      const targets = this.highlights.map(stop => ({ ...stop, climb: climbFor(stop) }));
      const { name: _, ...asked } = this.asked;
      this.answering = this.asked;
      const id = ++this.posted;
      const { lift, scene: { bearing } } = this;
      this.worker.postMessage({ id, ...asked, lift, bearing, targets } satisfies LightRequest);
      this.asked = null;
    }
  }

  private showPlace(): void {
    const distance = (highlight: Highlight) => groundDistance(this.place, highlight);
    const [nearest] = [...this.highlights].sort((a, b) => distance(a) - distance(b));
    const near = nearest && distance(nearest) < NEARBY ? `Near ${nearest.name}` : 'Open ground';
    this.tray.showPlace(this.placeName ?? near);
    this.menus.showPlace(this.place);
  }

  private standOn(footing: Footing): void {
    this.arriving = false;
    this.place = footing.place;
    this.placeName = this.answering.name;
    this.showPlace();
    this.tray.showHeight(footing.height + footing.roof);
    this.heights.show(footing, this.lift);
    this.stand();
    this.showPeople();
  }

  private lit(result: LightResult): void {
    if (result.id !== this.posted) {
      return;
    }
    if ('place' in result && !('near' in result)) {
      this.facing ??= result.bearing;
      this.standOn(result);
      this.scene.stand(result);
      if (this.lookNext && !this.asked) {
        this.lookNext = false;
        this.scene.look(result.towards ?? this.bestView());
      }
      return;
    }
    this.working = false;
    clearTimeout(this.slow);
    this.tray.loading = false;
    if (this.asked) {
      this.light(this.asked);
    }
    if ('missing' in result) {
      this.arriving = false;
      this.lookNext = false;
      this.message.show(
        result.missing === 'terrain'
          ? 'The terrain here did not load. Check your internet and try again.'
          : 'The buildings here did not load, so you can see through them.'
      );
      return;
    }
    this.standOn(result);
    this.scene.light(result);
    this.inSight = result.inSight;
    this.listHighlights();
  }

  private stand(): void {
    const { place: { lng, lat }, lift } = this;
    const standing: Standing = { lng, lat, name: this.placeName, bearing: this.facing };
    localStorage.setItem(this.storageKey, JSON.stringify(standing));
    this.connection.send({ type: 'stand', lng, lat, bearing: this.scene.bearing, lift });
  }

  private send(type: 'say' | 'leave', text: string): boolean {
    const { company } = this.menus;
    const sent = this.connection.send({ type, text });
    if (!sent) {
      company.log('You are offline, so nothing was sent.');
    } else if (type === 'leave') {
      company.log('You left a note here. Only places that can see this spot can read it.');
    }
    return sent;
  }

  private receive(message: FromServer): void {
    const { company } = this.menus;
    if (message.type === 'failed') {
      company.log(message.reason);
      return;
    }
    if (message.type === 'said') {
      company.log(message.text, message.name);
      if (message.heardBy === 0) {
        company.log('Nobody is in sight to hear that.');
      }
      this.scene.speak(message.heardBy === undefined ? message.id : null, message.text);
      return;
    }
    const { people, notes, hiddenPeople, hiddenNotes } = message.sight;
    const before = this.people;
    this.people = people;
    for (const person of people) {
      if (!before.some(({ id }) => id === person.id)) {
        company.logSighting(person.id, `${person.name} came into view, ${this.where(person)}.`);
      }
    }
    for (const person of before) {
      if (!people.some(({ id }) => id === person.id)) {
        company.logSighting(person.id, `${person.name} is out of sight.`);
      }
    }
    this.showPeople();
    company.showHidden(hiddenPeople, hiddenNotes, people.length);
    this.scene.showPeople(people);
    this.scene.showNotes(notes);
  }

  private showPeople(): void {
    this.menus.company.showPeople(
      this.people.map(person => ({ id: person.id, name: person.name, where: this.where(person) }))
    );
  }

  private where(person: Place): string {
    const metres = groundDistance(this.place, person);
    if (metres < BESIDE) {
      return 'next to you';
    }
    return `${(metres / 1000).toFixed(1)} km ${COMPASS[Math.round(bearing(this.place, person) / 45) % 8]}`;
  }
}
