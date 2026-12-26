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

const REPOSITORY = 'https://github.com/arjxn-py/jupytour';
const GITHUB = `<svg width="16" viewBox="0 0 16 16">
  <path class="jp-icon3" fill="#616161" d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z" />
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
  <button type="button" class="jp-Jupytour-github" title="Star Jupytour on GitHub">${GITHUB}<span>GitHub</span></button>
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
    this.find('github').onclick = () => window.open(REPOSITORY, '_blank', 'noopener');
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
