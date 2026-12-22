import type { IJupyterGISModel } from '@jupytergis/schema';
import type { ServerConnection } from '@jupyterlab/services';
import type { CameraOptions, Map as MapLibre } from 'maplibre-gl';

import { Connection } from './connection';
import type { LightRequest, LightResult } from './light.worker';
import { Panel } from './panel';
import { VIEWPOINTS } from './places';
import { hidePosition } from './privacy';
import type { FromServer, Person } from './protocol';
import { SUMMIT_REACH, Scene } from './scene';
import { EYE, MAX_LATITUDE, bearing, groundDistance, type Place } from './terrain';

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const SLOW = 700;
const TURN_INTERVAL = 100;
const CLOSE_ZOOM = 8;
const SHARP = 1;
const MOVING = 3;

type Standing = Place & { name: string | null };

export interface LineOfSightOptions {
  map: MapLibre;
  model: IJupyterGISModel;
  path: string;
  serverSettings: ServerConnection.ISettings;
  stopped(): void;
}

export class LineOfSight {
  private readonly worker = new Worker(new URL('./light.worker.js', import.meta.url), {
    type: 'module'
  });
  private readonly map: MapLibre;
  private readonly camera: CameraOptions;
  private readonly removal: { unsubscribe(): void };
  private readonly showPosition: () => void;
  private readonly showPanels: () => void;
  private readonly stopped: () => void;
  private readonly storageKey: string;
  readonly panel: Panel;
  private readonly scene: Scene;
  private readonly connection: Connection;
  private place: Place;
  private placeName: string | null;
  private people: Person[] = [];
  private asked: Omit<LightRequest, 'lift'> | null = null;
  private lift = EYE;
  private working = false;
  private slow = 0;
  private turning = 0;

  constructor({ map, model, path, serverSettings, stopped }: LineOfSightOptions) {
    this.map = map;
    this.camera = {
      center: map.getCenter(),
      zoom: map.getZoom(),
      bearing: map.getBearing(),
      pitch: map.getPitch()
    };
    this.removal = map.on('remove', () => this.dispose());
    this.showPosition = hidePosition(model);
    const { leftPanelOpen = true, rightPanelOpen = true } = model.getUIState();
    model.setUIState({ leftPanelOpen: false, rightPanelOpen: false });
    this.showPanels = () => model.setUIState({ leftPanelOpen, rightPanelOpen });
    this.stopped = stopped;
    this.storageKey = `jupytergis-line-of-sight:${path}`;
    const start = this.start();
    this.place = start;
    this.placeName = start.name;

    this.panel = new Panel({
      look: () => (this.scene.isLooking ? this.scene.leaveLook() : this.scene.look()),
      lookAt: id => this.scene.look(this.people.find(person => person.id === id)),
      goTo: viewpoint => {
        this.placeName = viewpoint.name;
        this.scene.travel(viewpoint);
        this.light({ place: viewpoint, snap: SUMMIT_REACH, cell: SHARP });
      },
      raise: (lift, moving) => {
        this.lift = lift;
        this.scene.raise(lift);
        this.light({ place: this.place, snap: 0, cell: moving ? MOVING : SHARP });
      },
      send: (type, text) => this.send(type, text)
    });

    this.scene = new Scene(map, start, {
      canStand: () => model.currentMode === 'panning',
      isGlobe: () => model.getUIState().mapView === 'globe',
      stand: (target, name = null, snap = 0) => {
        this.placeName = name;
        this.light({ place: target, snap, cell: SHARP });
      },
      drag: target => {
        this.placeName = null;
        this.light({ place: target, snap: 0, cell: MOVING });
      },
      turn: () => {
        this.turning ||= window.setTimeout(() => {
          this.turning = 0;
          this.stand();
        }, TURN_INTERVAL);
      },
      look: looking => (this.panel.looking = looking)
    });
    this.connection = new Connection(
      serverSettings,
      path,
      message => this.receive(message),
      online => (this.panel.online = online)
    );
    this.worker.onmessage = ({ data }: MessageEvent<LightResult>) => this.lit(data);
    this.scene.travel(start);
    this.light({ place: start, snap: start.name ? SUMMIT_REACH : 0, cell: SHARP });
  }

  stop(): void {
    this.scene.restoreMap();
    this.dispose();
    this.map.jumpTo(this.camera);
  }

  private dispose(): void {
    clearTimeout(this.slow);
    clearTimeout(this.turning);
    this.removal.unsubscribe();
    this.worker.terminate();
    this.connection.close();
    this.scene.dispose();
    this.showPosition();
    this.showPanels();
    this.stopped();
  }

  private start(): Standing {
    if (this.map.getZoom() >= CLOSE_ZOOM) {
      const { lng, lat } = this.map.getCenter();
      return { lng, lat, name: null };
    }
    const saved = sessionStorage.getItem(this.storageKey);
    if (saved) {
      return JSON.parse(saved);
    }
    const viewpoints = VIEWPOINTS['Mont Blanc'];
    return viewpoints[Math.floor(Math.random() * viewpoints.length)];
  }

  private light(request: Omit<LightRequest, 'lift'>): void {
    if (Math.abs(request.place.lat) > MAX_LATITUDE) {
      this.panel.log('That is too close to the pole. Pick somewhere further away.');
      return;
    }
    this.asked = request;
    if (!this.working) {
      this.working = true;
      this.slow = window.setTimeout(() => (this.panel.loading = true), SLOW);
      this.worker.postMessage({ ...this.asked, lift: this.lift } satisfies LightRequest);
      this.asked = null;
    }
  }

  private lit(result: LightResult): void {
    this.working = false;
    clearTimeout(this.slow);
    this.panel.loading = false;
    if (this.asked) {
      this.light(this.asked);
    }
    if ('missing' in result) {
      this.panel.log(
        result.missing === 'terrain'
          ? 'The terrain here did not load. Try again.'
          : 'The buildings here did not load, so your light goes through them.'
      );
      return;
    }
    this.place = result.place;
    this.panel.showPlace(this.placeName, result.height, result.roof);
    this.stand();
    this.showPeople();
    this.scene.light(result);
  }

  private stand(): void {
    const standing: Standing = { ...this.place, name: this.placeName };
    sessionStorage.setItem(this.storageKey, JSON.stringify(standing));
    const { place, lift } = this;
    this.connection.send({ type: 'stand', ...place, bearing: this.scene.bearing, lift });
  }

  private send(type: 'say' | 'leave', text: string): boolean {
    const sent = this.connection.send({ type, text });
    if (!sent) {
      this.panel.log('You are offline, so nothing was sent.');
    } else if (type === 'leave') {
      this.panel.log('You left a note here. Only places that can see this spot can read it.');
    }
    return sent;
  }

  private receive(message: FromServer): void {
    if (message.type === 'failed') {
      this.panel.log(message.reason);
      return;
    }
    if (message.type === 'said') {
      this.panel.log(message.text, message.name);
      if (message.heardBy === 0) {
        this.panel.log('Nobody is in sight to hear that.');
      }
      this.scene.speak(message.heardBy === undefined ? message.id : null, message.text);
      return;
    }
    const { people, notes, hiddenPeople, hiddenNotes } = message.sight;
    const before = this.people;
    this.people = people;
    for (const person of people) {
      if (!before.some(({ id }) => id === person.id)) {
        this.panel.logSighting(person.id, `${person.name} came into view, ${this.where(person)}.`);
      }
    }
    for (const person of before) {
      if (!people.some(({ id }) => id === person.id)) {
        this.panel.logSighting(person.id, `${person.name} is out of sight.`);
      }
    }
    this.showPeople();
    this.panel.showHidden(hiddenPeople, hiddenNotes);
    this.scene.showPeople(people);
    this.scene.showNotes(notes);
  }

  private showPeople(): void {
    this.panel.showPeople(
      this.people.map(person => ({ id: person.id, name: person.name, where: this.where(person) }))
    );
  }

  private where(person: Place): string {
    const kilometres = (groundDistance(this.place, person) / 1000).toFixed(1);
    return `${kilometres} km ${COMPASS[Math.round(bearing(this.place, person) / 45) % 8]}`;
  }
}
