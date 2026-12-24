import type { Map as MapLibre } from 'maplibre-gl';

import { People } from './people';
import { element } from './pin';
import type { Person } from './protocol';
import { shine, type Lights } from './scenery';
import type { Place } from './terrain';
import { View } from './view';

const ZOOM = 10.5;
const EXPAND = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#666">
  <path d="M4 4h6v3H7v3H4zM14 4h6v6h-3V7h-3zM4 14h3v3h3v3H4zM17 14h3v6h-6v-3h3z" />
</svg>`;

export class Inset {
  private readonly node = document.createElement('button');
  private readonly map: MapLibre;
  private readonly people: People;
  private lit?: Lights;

  constructor(main: MapLibre, place: Place, bearing: number, expand: () => void) {
    const frame = element('insetMap');
    this.node.type = 'button';
    this.node.className = 'jp-3DTour-inset';
    this.node.title = this.node.ariaLabel = 'Back to the map';
    this.node.innerHTML = EXPAND;
    this.node.onclick = expand;
    this.node.prepend(frame);
    main.getContainer().append(this.node);

    const { terrain, sky, projection, ...style } = main.getStyle();
    const layers = style.layers.filter(({ type }) => type !== 'symbol');
    // JupyterGIS owns the only copy of MapLibre, so the class comes from its map.
    this.map = new (main.constructor as typeof MapLibre)({
      container: frame,
      style: { ...style, layers },
      center: place,
      zoom: ZOOM,
      bearing: 0,
      pitch: 0,
      interactive: false,
      attributionControl: false
    });
    const view = new View(this.map);
    this.map.once('style.load', () => {
      this.map.addLayer(view.layer);
      if (this.lit) {
        this.light(this.lit);
      }
    });
    this.people = new People(view, place, bearing, () => false);
  }

  dispose(): void {
    this.people.dispose();
    this.map.remove();
    this.node.remove();
  }

  moveTo(place: Place): void {
    this.people.me.moveTo(place);
    this.map.jumpTo({ center: place });
  }

  face(bearing: number): void {
    this.people.face(bearing);
  }

  show(people: Person[]): void {
    this.people.show(people);
  }

  light(lights: Lights): void {
    this.lit = lights;
    shine(this.map, lights);
  }
}
