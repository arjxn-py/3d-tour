import { caretDownEmptyIcon, jupyterFaviconIcon, searchIcon } from '@jupyterlab/ui-components';

import { element } from './pin';
import { DESTINATIONS, nearestDestination, type Destination } from './places';
import { search, type Found } from './search';
import { RANGE, groundDistance, type Place } from './terrain';

export interface MenuEvents {
  goTo(destination: Destination): void;
  toggleJupyter?(): void;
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
  <section class="jp-3DTour-menu" popover autofocus tabindex="-1" data-lm-suppress-shortcuts aria-label="Where next?">
    <form class="jp-3DTour-search">
      ${searchIcon.svgstr}
      <input type="search" placeholder="Search any place" aria-label="Search any place" required />
    </form>
    <p class="jp-3DTour-answer" aria-live="polite" hidden></p>
    <ul class="jp-3DTour-found"></ul>
    <ul class="jp-3DTour-destinations">${POSTCARDS.join('')}</ul>
  </section>
  <button type="button" class="jp-3DTour-jupyter">${jupyterFaviconIcon.svgstr}<span>Hide Jupyter</span></button>
`;

export class Menus {
  private readonly node = element('menus');
  private readonly events: MenuEvents;
  private readonly postcards: NodeListOf<HTMLButtonElement>;
  private readonly words: HTMLInputElement;

  constructor(parent: HTMLElement, events: MenuEvents) {
    this.events = events;
    this.node.innerHTML = TEMPLATE;
    this.postcards = this.node.querySelectorAll('.jp-3DTour-visit');
    this.words = this.node.querySelector('input')!;
    parent.append(this.node);

    const menu = this.find('menu');
    const form = this.find<HTMLFormElement>('search');
    this.find<HTMLButtonElement>('chip').popoverTargetElement = menu;
    menu.ontoggle = ({ newState }) => {
      if (newState === 'closed') {
        form.reset();
        this.answer('');
      }
    };
    form.onsubmit = event => {
      event.preventDefault();
      void this.search(this.words.value);
    };
    this.words.oninput = () => this.answer('');
    this.postcards.forEach((postcard, i) => {
      postcard.onclick = () => this.goTo(DESTINATIONS[i]);
    });
    this.find('jupyter').hidden = !events.toggleJupyter;
    this.find('jupyter').onclick = () => events.toggleJupyter?.();
  }

  showJupyter(isHidden: boolean): void {
    this.find('jupyter').querySelector('span')!.textContent = isHidden ? 'Show Jupyter' : 'Hide Jupyter';
  }

  showPlace(place: Place): void {
    const nearest = nearestDestination(place);
    const here = groundDistance(place, nearest) < RANGE ? nearest : undefined;
    this.find('chip').querySelector('b')!.textContent = here?.name ?? 'Where next?';
    this.postcards.forEach((postcard, i) => {
      postcard.ariaCurrent = DESTINATIONS[i] === here ? 'location' : null;
    });
  }

  private goTo(destination: Destination): void {
    this.find('menu').hidePopover();
    this.events.goTo(destination);
  }

  private async search(words: string): Promise<void> {
    this.answer('Searching…');
    try {
      const places = await search(words);
      if (this.words.value === words) {
        this.answer(places.length ? '' : `No places found for “${words}”.`, places);
      }
    } catch (error) {
      console.error(error);
      this.answer('The search did not answer. Try again.');
    }
  }

  private answer(message: string, places: Found[] = []): void {
    this.find('answer').textContent = message;
    this.find('answer').hidden = !message;
    this.find('destinations').hidden = !!message || places.length > 0;
    this.find('found').replaceChildren(
      ...places.map(place => {
        const item = document.createElement('li');
        const button = document.createElement('button');
        const name = document.createElement('b');
        const region = document.createElement('small');
        button.type = 'button';
        button.onclick = () => this.goTo(place);
        name.textContent = place.name;
        region.textContent = place.region;
        button.append(name, region);
        item.append(button);
        return item;
      })
    );
  }

  private find<T extends HTMLElement>(name: string): T {
    return this.node.querySelector<T>(`.jp-3DTour-${name}`)!;
  }
}
