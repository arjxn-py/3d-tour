import type { LngLat, Map as MapLibre, MapGeoJSONFeature, MapMouseEvent } from 'maplibre-gl';

import type { Note, Person } from './protocol';
import {
  EYE,
  ZOOM,
  bearing as bearingTo,
  groundDistance,
  metresPerPixel,
  moved,
  project,
  unproject,
  type Place
} from './terrain';
import { covers } from './buildings';
import type { LightResult } from './light.worker';
import { Inset } from './inset';
import { Models } from './models';
import { People } from './people';
import { Pin, element, sync } from './pin';
import {
  BUILDINGS,
  NAMES,
  PEAKS,
  addScenery,
  shine,
  showLight,
  type Lights
} from './scenery';
import { View } from './view';

const WALKING_SPEED = 120;
const CAMERA_LIFT = 4;
const FLIGHT = 2400;
const CLIMB = 6;
export const SUMMIT_REACH = 150;
const LEVEL = 88;
const LOOK_ZOOM = 15;
const OVERVIEW = { zoom: 11.3, pitch: 58 };

interface Camera {
  place: Place;
  altitude: number;
  bearing: number;
  pitch: number;
  zoom: number;
}

function isInside({ geometry }: MapGeoJSONFeature, { lng, lat }: Place): boolean {
  const polygons =
    geometry.type === 'Polygon' ? [geometry.coordinates]
    : geometry.type === 'MultiPolygon' ? geometry.coordinates
    : [];
  const rings = polygons.flat().map(ring => ring.map(([x, y]) => ({ x, y })));
  return covers(rings, lng, lat);
}

type Lit = Extract<LightResult, Lights>;

function metresPerPixelAt(lat: number, zoom: number): number {
  return metresPerPixel(lat) * 2 ** (ZOOM - zoom);
}

export interface SceneEvents {
  canStand(): boolean;
  isGlobe(): boolean;
  stand(place: Place, name?: string | null, snap?: number): void;
  drag(place: Place): void;
  turn(): void;
  look(looking: boolean): void;
}

export class Scene {
  private readonly map: MapLibre;
  private readonly view: View;
  private readonly models: Models;
  private readonly people: People;
  private readonly notes = new Map<string, Pin>();
  private readonly events: SceneEvents;
  private readonly held = new Set<string>();
  private readonly maxPitch: number;
  private readonly removeScenery: () => void;
  private readonly listeners: { unsubscribe(): void }[];
  private readonly disposed = new AbortController();
  private place: Place;
  private height = 0;
  private roof = 0;
  private roofBelow = 0;
  private lift = EYE;
  private looking = false;
  private dragging = false;
  private flight = 0;
  private inset?: Inset;
  private inSight: Person[] = [];
  private lit?: Lit;
  private heading: { bearing: number; pitch: number };

  constructor(map: MapLibre, place: Place, events: SceneEvents) {
    this.map = map;
    this.place = place;
    this.events = events;
    this.maxPitch = map.getMaxPitch();
    this.heading = { bearing: map.getBearing(), pitch: LEVEL };
    this.view = new View(map);
    this.models = new Models(map);
    this.removeScenery = addScenery(this.view, this.models, {
      canRaise: events.canStand,
      isGlobe: events.isGlobe
    });
    this.people = new People(this.view, place, this.heading.bearing, this.isBehind);
    this.people.me.onDrag({
      start: () => (this.dragging = true),
      move: target => events.drag(target),
      end: target => {
        this.dragging = false;
        events.stand(target);
      }
    });
    const stand = (event: MapMouseEvent) => {
      if (this.looking || !events.canStand()) {
        return;
      }
      const [target] = map.queryRenderedFeatures(event.point, {
        layers: [...NAMES, BUILDINGS]
      });
      const roof = target?.layer.id === BUILDINGS && this.roofAt(event.lngLat.wrap(), target);
      const monument = this.models.at(event.point);
      const from = this.camera().place;
      if (target?.geometry.type === 'Point') {
        const [lng, lat] = target.geometry.coordinates;
        const { name, name_en, 'name:latin': latin } = target.properties;
        const reach = target.layer.id === PEAKS ? SUMMIT_REACH : 0;
        events.stand({ lng, lat }, name_en ?? latin ?? name, reach);
      } else if (
        monument &&
        (!roof || groundDistance(from, monument.place) < groundDistance(from, roof))
      ) {
        events.stand(monument.place, monument.name);
      } else if (roof) {
        events.stand(roof);
      } else {
        events.stand(event.lngLat.wrap());
      }
    };
    const resize = () => {
      if (this.looking) {
        this.aim();
      }
    };
    this.listeners = [
      map.on('click', stand),
      map.on('resize', resize)
    ];
    this.turnWithCone();
    this.lookWithPointer();
    this.walkWithKeys();
  }

  dispose(): void {
    this.flight++;
    this.held.clear();
    this.disposed.abort();
    this.listeners.forEach(listener => listener.unsubscribe());
    this.inset?.dispose();
    this.people.dispose();
    this.notes.forEach(pin => pin.remove());
  }

  restoreMap(): void {
    if (this.looking) {
      this.setLooking(false);
    }
    this.map.setCenterClampedToGround(true);
    this.removeScenery();
  }

  light(result: Lit): void {
    const moving = this.dragging || this.held.size > 0;
    this.roofBelow = result.roof;
    if (!this.held.size) {
      this.roof = result.roof;
    }
    if (this.dragging) {
      this.people.me.moveTo({ ...this.people.me.place, roof: this.roof });
    }
    if (!moving) {
      this.place = result.place;
      this.height = result.height;
      this.moveMe();
    }
    this.lit = result;
    shine(this.map, result);
    this.inset?.light(result);
    this.models.shade(this.looking ? [] : result.hiddenMonuments);
    if (this.looking && !moving) {
      this.aim();
    }
  }

  showPeople(people: Person[]): void {
    this.inSight = people;
    this.people.show(people);
    this.inset?.show(people);
  }

  showNotes(notes: Note[]): void {
    sync(this.notes, notes, note => {
      const node = element('note');
      node.append(element('flag'));
      const card = element('card', note.text);
      card.append(element('by', note.name));
      node.append(card);
      node.tabIndex = 0;
      node.role = 'button';
      node.ariaLabel = `Note from ${note.name}`;
      node.addEventListener('click', event => {
        event.stopPropagation();
        node.classList.toggle('jp-mod-open');
      });
      node.addEventListener('keydown', event => {
        if (event.key === 'Enter') {
          node.classList.toggle('jp-mod-open');
        }
      });
      return new Pin(this.view, node, note, this.isBehind);
    });
  }

  speak(id: string | null, text: string): void {
    const pin = id ? this.people.find(id) : this.people.me;
    if (!pin) {
      return;
    }
    const node = pin.element;
    node.querySelector('.jp-LineOfSight-bubble')?.remove();
    const bubble = element('bubble', text);
    node.append(bubble);
    setTimeout(() => bubble.remove(), 7000);
  }

  get isLooking(): boolean {
    return this.looking;
  }

  get bearing(): number {
    return ((this.heading.bearing % 360) + 360) % 360;
  }

  raise(lift: number): void {
    this.lift = lift;
    this.moveMe();
    if (this.looking) {
      this.aim();
    }
  }

  look(towards?: Person): void {
    const from = this.looking ? this.eye() : this.camera();
    this.setLooking(true);
    this.map.setCenterClampedToGround(false);
    if (towards && groundDistance(this.place, towards) > 0) {
      this.face(towards);
    } else {
      this.turn(this.heading.bearing, LEVEL);
    }
    void this.fly(from, this.eye());
  }

  leaveLook(): void {
    this.setLooking(false);
    const { bearing } = this.heading;
    void this.fly(this.eye(), this.overview(this.place, OVERVIEW, bearing)).then(arrived => {
      if (arrived) {
        this.map.setCenterClampedToGround(true);
        this.map.jumpTo({ center: this.place, ...OVERVIEW, bearing });
      }
    });
  }

  travel(place: Place): void {
    if (this.looking) {
      this.setLooking(false);
    }
    this.flight++;
    this.map.setCenterClampedToGround(true);
    this.map.jumpTo({ center: place, ...OVERVIEW });
  }

  private setLooking(looking: boolean): void {
    if (looking !== this.looking) {
      this.inset?.dispose();
      this.inset = looking ? this.openInset() : undefined;
    }
    this.looking = looking;
    showLight(this.map, !looking);
    this.models.shade(looking ? [] : (this.lit?.hiddenMonuments ?? []));
    this.held.clear();
    const handlers = [
      this.map.dragPan, this.map.dragRotate, this.map.scrollZoom, this.map.doubleClickZoom,
      this.map.touchZoomRotate, this.map.touchPitch, this.map.keyboard, this.map.boxZoom
    ];
    handlers.forEach(handler => (looking ? handler.disable() : handler.enable()));
    this.map.setMaxPitch(looking ? 179 : this.maxPitch);
    this.map.getContainer().classList.toggle('jp-LineOfSight-looking', looking);
    if (looking) {
      this.map.getCanvas().focus();
    }
    this.events.look(looking);
  }

  private openInset(): Inset {
    const inset = new Inset(this.map, this.place, this.heading.bearing, () => this.leaveLook());
    inset.show(this.inSight);
    if (this.lit) {
      inset.light(this.lit);
    }
    return inset;
  }

  private moveMe(): void {
    this.people.me.moveTo({ ...this.place, roof: this.roof, lift: this.lift });
    this.inset?.moveTo(this.place);
  }

  private face(target: Person): void {
    const ground = this.map.queryTerrainElevation(target) ?? this.height;
    const rise = ground + target.roof + target.lift - this.eye().altitude;
    const tilt = Math.atan2(rise, groundDistance(this.place, target));
    this.turn(bearingTo(this.place, target), 90 + (tilt * 180) / Math.PI);
  }

  private turn(bearing: number, pitch: number): void {
    this.heading = { bearing, pitch };
    this.people.face(bearing);
    this.inset?.face(bearing);
    this.events.turn();
  }

  private aim(): void {
    this.flight++;
    this.put(this.eye());
  }

  private eye(): Camera {
    const ground = Math.max(this.height, this.map.queryTerrainElevation(this.place) ?? 0);
    const altitude = ground + this.roof + this.lift + CAMERA_LIFT;
    return { place: this.place, altitude, zoom: LOOK_ZOOM, ...this.heading };
  }

  private camera(): Camera {
    const { map } = this;
    const view = { zoom: map.getZoom(), pitch: map.getPitch() };
    return this.overview(map.getCenter(), view, map.getBearing());
  }

  private roofAt(clicked: LngLat, building: MapGeoJSONFeature): Place {
    const camera = this.camera();
    const ground = this.map.queryTerrainElevation(clicked) ?? 0;
    const behind = project(clicked);
    const above = project(camera.place);
    const roof = building.properties.render_height / (camera.altitude - ground);
    const steps = 50;
    for (let step = steps; step > 0; step--) {
      const t = (roof * step) / steps;
      const place = unproject({
        x: behind.x + (above.x - behind.x) * t,
        y: behind.y + (above.y - behind.y) * t
      });
      if (isInside(building, place)) {
        return place;
      }
    }
    return clicked;
  }

  private overview(centre: Place, { zoom, pitch }: typeof OVERVIEW, bearing: number): Camera {
    const metres = this.distance(centre, zoom);
    const tilt = (pitch * Math.PI) / 180;
    return {
      place: moved(centre, bearing + 180, metres * Math.sin(tilt)),
      altitude: (this.map.queryTerrainElevation(centre) ?? this.height) + metres * Math.cos(tilt),
      bearing,
      pitch,
      zoom
    };
  }

  private distance({ lat }: Place, zoom: number): number {
    const fov = (this.map.getVerticalFieldOfView() * Math.PI) / 180;
    const pixels = this.map.getContainer().clientHeight / 2 / Math.tan(fov / 2);
    return pixels * metresPerPixelAt(lat, zoom);
  }

  private put({ place, altitude, bearing, pitch, zoom }: Camera): void {
    const metres = this.distance(place, zoom);
    const tilt = (pitch * Math.PI) / 180;
    this.map.jumpTo({
      center: moved(place, bearing, metres * Math.sin(tilt)),
      elevation: altitude - metres * Math.cos(tilt),
      zoom,
      bearing,
      pitch
    });
  }

  private fly(from: Camera, to: Camera): Promise<boolean> {
    const flight = ++this.flight;
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : FLIGHT;
    const start = project(from.place);
    const end = project(to.place);
    const turn = ((to.bearing - from.bearing + 540) % 360) - 180;
    const began = performance.now();
    return new Promise(resolve => {
      const step = (now: number) => {
        if (flight !== this.flight) {
          resolve(false);
          return;
        }
        const t = duration ? Math.min(1, Math.max(0, (now - began) / duration)) : 1;
        const eased = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
        const mix = (a: number, b: number) => a + (b - a) * eased;
        this.put({
          place: unproject({ x: mix(start.x, end.x), y: mix(start.y, end.y) }),
          altitude: mix(from.altitude, to.altitude),
          bearing: from.bearing + turn * eased,
          pitch: mix(from.pitch, to.pitch),
          zoom: mix(from.zoom, to.zoom)
        });
        if (t < 1) {
          requestAnimationFrame(step);
        } else {
          resolve(true);
        }
      };
      step(began);
    });
  }

  private turnWithCone(): void {
    const { me } = this.people;
    const cone = me.element.querySelector<HTMLElement>('.jp-LineOfSight-cone')!;
    const angle = ({ clientX, clientY }: PointerEvent) => {
      const { x, y, width, height } = me.element.getBoundingClientRect();
      const ahead = (y + height / 2 - clientY) / Math.cos((this.people.tilt * Math.PI) / 180);
      return (Math.atan2(clientX - x - width / 2, ahead) * 180) / Math.PI;
    };
    cone.addEventListener('pointerdown', down => {
      down.stopPropagation();
      cone.setPointerCapture(down.pointerId);
      const grabbed = this.heading.bearing - angle(down);
      const move = (event: PointerEvent) => this.turn(grabbed + angle(event), LEVEL);
      cone.addEventListener('pointermove', move);
      cone.addEventListener(
        'lostpointercapture',
        () => cone.removeEventListener('pointermove', move),
        { once: true }
      );
    });
  }

  private lookWithPointer(): void {
    const canvas = this.map.getCanvasContainer();
    const look = (event: PointerEvent) => {
      if (!this.looking || event.buttons !== 1) {
        return;
      }
      const { bearing, pitch } = this.heading;
      this.turn(
        bearing - event.movementX * 0.15,
        Math.min(130, Math.max(40, pitch + event.movementY * 0.1))
      );
      this.aim();
    };
    canvas.addEventListener('pointermove', look, { signal: this.disposed.signal });
  }

  private walkWithKeys(): void {
    const turns: Record<string, number> = { ArrowUp: 0, w: 0, ArrowRight: 90, d: 90, ArrowDown: 180, s: 180, ArrowLeft: 270, a: 270 };
    let last = 0;
    let walking = false;
    const step = (now: number) => {
      if (!this.held.size) {
        walking = false;
        this.events.stand(this.place);
        return;
      }
      const seconds = Math.min(0.1, (now - last) / 1000);
      const metres = WALKING_SPEED * seconds;
      last = now;
      for (const key of this.held) {
        this.place = moved(this.place, this.heading.bearing + turns[key], metres);
      }
      this.height = this.map.queryTerrainElevation(this.place) ?? this.height;
      this.roof += (this.roofBelow - this.roof) * Math.min(1, CLIMB * seconds);
      this.moveMe();
      this.aim();
      this.events.drag(this.place);
      requestAnimationFrame(step);
    };
    const { signal } = this.disposed;
    const press = (event: KeyboardEvent) => {
      if (!this.looking || event.metaKey || event.ctrlKey || !(event.key in turns)) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      this.held.add(event.key);
      if (!walking) {
        walking = true;
        last = performance.now();
        requestAnimationFrame(step);
      }
    };
    this.map.getCanvas().addEventListener('keydown', press, { signal });
    window.addEventListener('keyup', event => this.held.delete(event.key), { signal });
    window.addEventListener('blur', () => this.held.clear(), { signal });
  }

  private readonly isBehind = (target: Place): boolean => {
    const turn = bearingTo(this.place, target) - this.map.getBearing();
    return this.looking && Math.cos((turn * Math.PI) / 180) < 0;
  };
}
