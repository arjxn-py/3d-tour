import { caretDownEmptyIcon, jupyterFaviconIcon, keyboardIcon, searchIcon } from '@jupyterlab/ui-components';

import { COMPANY, Company, type CompanyEvents } from './company';
import { element } from './pin';
import { DESTINATIONS, destinationAt, type Destination } from './places';
import { POSTCARDS } from './postcards';
import { search, type Found } from './search';
import type { Place } from './terrain';

export interface MenuEvents extends CompanyEvents {
  goTo(destination: Destination): void;
  showSatellite(shown: boolean): void;
  showSight(shown: boolean): void;
  toggleJupyter?(): void;
}

const LAYERS = `<svg width="18" viewBox="0 0 24 24">
  <path class="jp-icon3" fill="#616161" d="M12 3 22 8.5 12 14 2 8.5zM4.5 12.4 12 16.5l7.5-4.1L22 13.8l-10 5.5-10-5.5z" />
</svg>`;

const TEMPLATE = `
  <button type="button" class="jp-Jupytour-chip" title="Where next?"><b></b>${caretDownEmptyIcon.svgstr}</button>
  <section class="jp-Jupytour-menu" popover autofocus tabindex="-1" data-lm-suppress-shortcuts aria-label="Where next?">
    <form class="jp-Jupytour-search">
      ${searchIcon.svgstr}
      <input type="search" placeholder="Search any place" aria-label="Search any place" required />
    </form>
    <p class="jp-Jupytour-answer" aria-live="polite" hidden></p>
    <ul class="jp-Jupytour-found"></ul>
    <ul class="jp-Jupytour-destinations">${POSTCARDS.join('')}</ul>
  </section>
  ${COMPANY}
  <button type="button" title="Map style">${LAYERS}</button>
  <section class="jp-Jupytour-menu" popover autofocus tabindex="-1" data-lm-suppress-shortcuts aria-label="Map style">
    <h3>Map style</h3>
    <label><input type="checkbox" class="jp-Jupytour-sight" /> Show only what I can see</label>
    <label><input type="checkbox" class="jp-Jupytour-satellite" /> Satellite photos</label>
  </section>
  <button type="button" class="jp-Jupytour-keys" title="Keyboard">${keyboardIcon.svgstr}</button>
  <section class="jp-Jupytour-menu" popover autofocus tabindex="-1" data-lm-suppress-shortcuts aria-label="Keyboard">
    <h3>When you stand somewhere</h3>
    <p><b>W A S D</b> or <b>arrows</b>: walk</p>
    <p><b>Shift</b>: run</p>
    <p><b>Esc</b>: back to the map</p>
    <h3>On the map</h3>
    <p><b>Arrows</b>: move</p>
    <p><b>Shift</b> and <b>arrows</b>: turn and tilt</p>
    <p><b>+</b> and <b>-</b>: zoom</p>
  </section>
  <button type="button" class="jp-Jupytour-jupyter">${jupyterFaviconIcon.svgstr}<span>Hide Jupyter</span></button>
`;

export class Menus {
  readonly company: Company;
  private readonly node = element('menus');
  private readonly events: MenuEvents;
  private readonly postcards: NodeListOf<HTMLButtonElement>;
  private readonly words: HTMLInputElement;

  constructor(parent: HTMLElement, events: MenuEvents) {
    this.events = events;
    this.node.innerHTML = TEMPLATE;
    this.postcards = this.node.querySelectorAll('.jp-Jupytour-visit');
    this.words = this.node.querySelector('input')!;
    parent.append(this.node);
    this.company = new Company(this.node, events);

    this.node.querySelectorAll('[popover]').forEach(menu => {
      (menu.previousElementSibling as HTMLButtonElement).popoverTargetElement = menu;
    });
    const form = this.find<HTMLFormElement>('search');
    this.find('menu').ontoggle = ({ newState }) => {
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
    const satellite = this.find<HTMLInputElement>('satellite');
    const sight = this.find<HTMLInputElement>('sight');
    satellite.onchange = () => events.showSatellite(satellite.checked);
    sight.onchange = () => events.showSight(sight.checked);
    this.find('jupyter').hidden = !events.toggleJupyter;
    this.find('jupyter').onclick = () => events.toggleJupyter?.();
  }

  set satellite(shown: boolean) {
    this.find<HTMLInputElement>('satellite').checked = shown;
  }

  showJupyter(isHidden: boolean): void {
    const button = this.find('jupyter');
    button.title = button.querySelector('span')!.textContent = isHidden ? 'Show Jupyter' : 'Hide Jupyter';
  }

  showPlace(place: Place): void {
    const here = destinationAt(place);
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
    return this.node.querySelector<T>(`.jp-Jupytour-${name}`)!;
  }
}
