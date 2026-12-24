import { caretDownEmptyIcon, searchIcon } from '@jupyterlab/ui-components';

import { element } from './pin';
import { DESTINATIONS, nearestDestination, type Destination } from './places';
import { RANGE, groundDistance, type Place } from './terrain';

export interface MenuEvents {
  goTo(destination: Destination): void;
  search(): void;
}

const POSTCARDS = DESTINATIONS.map(({ name }) => {
  const file = name.toLowerCase().replace(' ', '-');
  const photo = new URL(`../postcards/${file}.webp`, import.meta.url);
  return `<li><button type="button" class="jp-3DTour-visit">
    <span class="jp-3DTour-photo" style="background-image: url('${photo}')"></span><b>${name}</b>
  </button></li>`;
});

const TEMPLATE = `
  <button type="button" class="jp-3DTour-chip" title="Where next?"><b></b>${caretDownEmptyIcon.svgstr}</button>
  <section class="jp-3DTour-menu" popover autofocus tabindex="-1" aria-label="Where next?">
    <button type="button" class="jp-3DTour-search">${searchIcon.svgstr} Search any place</button>
    <ul class="jp-3DTour-destinations">${POSTCARDS.join('')}</ul>
  </section>
`;

export class Menus {
  private readonly node = element('menus');
  private readonly postcards: NodeListOf<HTMLButtonElement>;

  constructor(parent: HTMLElement, events: MenuEvents) {
    this.node.innerHTML = TEMPLATE;
    this.postcards = this.node.querySelectorAll('.jp-3DTour-visit');
    parent.append(this.node);
    // JupyterGIS has its own use for Escape, which would keep an open menu from closing.
    this.node.onkeydown = event => {
      if (event.key === 'Escape') {
        event.stopPropagation();
      }
    };

    const menu = this.find('menu');
    this.find<HTMLButtonElement>('chip').popoverTargetElement = menu;
    this.find('search').onclick = () => {
      menu.hidePopover();
      events.search();
    };
    this.postcards.forEach((postcard, i) => {
      postcard.onclick = () => {
        menu.hidePopover();
        events.goTo(DESTINATIONS[i]);
      };
    });
  }

  showPlace(place: Place): void {
    const nearest = nearestDestination(place);
    const here = groundDistance(place, nearest) < RANGE ? nearest : undefined;
    this.find('chip').querySelector('b')!.textContent = here?.name ?? 'Where next?';
    this.postcards.forEach((postcard, i) => {
      postcard.ariaCurrent = DESTINATIONS[i] === here ? 'location' : null;
    });
  }

  private find<T extends HTMLElement>(name: string): T {
    return this.node.querySelector<T>(`.jp-3DTour-${name}`)!;
  }
}
