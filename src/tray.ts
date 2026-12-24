import { addIcon, editIcon } from '@jupyterlab/ui-components';

import type { Stop } from './highlights';
import { icon } from './icon';
import { element } from './pin';
import { KEEPS_PLACES, isSame } from './places';
import { read, type Article } from './wikipedia';

export interface TrayEvents {
  look(): void;
  tour(): void;
  visit(stop: Stop, isMine: boolean): void;
  save(stop: Stop): void;
  move(stop: Stop, position: number): void;
  editPlace(stop?: Stop): void;
}

export type Empty = keyof typeof EMPTY;

export interface ListedStop extends Stop {
  inSight?: boolean;
}

const FEW = 8;
const EMPTY = {
  mine: `Star a place, or add this spot, to make your own tour. ${KEEPS_PLACES ? 'It is saved in this map.' : 'It will be gone when you close this page.'}`,
  loading: 'Looking for famous places…',
  failed: 'The famous places here did not load. Check your internet, then move the map.',
  far: 'Zoom in to a city or a mountain range to see its famous places.',
  none: 'No famous places here. Zoom out a little, or go somewhere else.'
};
const SEEN = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" class="jp-Jupytour-seen">
  <path fill="#fff" d="M12 5C6 5 2.5 9.5 1 12c1.5 2.5 5 7 11 7s9.5-4.5 11-7c-1.5-2.5-5-7-11-7z" />
  <circle cx="12" cy="12" r="4" fill="#222" />
</svg>`;
const star = (fill: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="16" viewBox="0 0 24 24">
  <path fill="${fill}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M12 17.3 18.2 21l-1.7-7L22 9.2l-7.2-.6L12 2 9.2 8.6 2 9.2 7.5 14l-1.7 7z" />
</svg>`;
const TEMPLATE = `
  <div class="jp-Jupytour-where">
    <p class="jp-Jupytour-welcome">Stand anywhere on Earth and see what you would see.</p>
    <h2 class="jp-Jupytour-place">Loading…</h2>
    <p class="jp-Jupytour-height"></p>
    <p class="jp-Jupytour-hint">Drag to look around.</p>
  </div>
  <div class="jp-Jupytour-choices">
    <button type="button" class="jp-Jupytour-look"></button>
    <button type="button" class="jp-Jupytour-tour"></button>
  </div>
  <div class="jp-Jupytour-tabs">
    <button type="button" class="jp-Jupytour-around">Around you</button>
    <button type="button" class="jp-Jupytour-mine">My tour</button>
  </div>
  <section class="jp-Jupytour-places">
    <ul class="jp-Jupytour-stops"></ul>
    <p class="jp-Jupytour-empty"></p>
    <button type="button" class="jp-Jupytour-more"></button>
    <button type="button" class="jp-Jupytour-add"><span class="jp-Jupytour-photo">${addIcon.svgstr}</span><b>Add this spot</b></button>
  </section>
`;

export class Tray {
  private readonly node = element('tray');
  private readonly events: TrayEvents;
  private highlights: ListedStop[] = [];
  private mine: Stop[] = [];
  private touring: Stop[] = [];
  private current?: Stop;
  private dragged?: HTMLElement;
  private empty: Empty = 'loading';
  private expanded = false;
  private isLooking = false;
  private isWelcoming = false;
  isMine = false;

  constructor(container: HTMLElement, events: TrayEvents) {
    this.events = events;
    this.node.innerHTML = TEMPLATE;
    this.find('look').onclick = () => events.look();
    this.find('tour').onclick = () => events.tour();
    this.find('around').onclick = () => this.open(false);
    this.find('mine').onclick = () => this.open(true);
    this.find('more').onclick = () => {
      this.expanded = !this.expanded;
      this.list();
    };
    this.find('add').onclick = () => events.editPlace();
    this.find('stops').ondragover = event => {
      const over = (event.target as Element).closest('li');
      if (this.dragged && over) {
        event.preventDefault();
        const { x, width } = over.getBoundingClientRect();
        over[event.clientX < x + width / 2 ? 'before' : 'after'](this.dragged);
      }
    };
    this.looking = false;
    container.append(this.node);
  }

  set looking(looking: boolean) {
    this.isLooking = looking;
    this.isWelcoming &&= looking;
    this.label();
    this.list();
  }

  set loading(loading: boolean) {
    this.node.classList.toggle('jp-mod-loading', loading);
  }

  set hint(shown: boolean) {
    this.find('hint').hidden = !shown;
  }

  set online(online: boolean) {
    this.node.classList.toggle('jp-mod-offline', !online);
  }

  get listed(): ListedStop[] {
    return this.highlights.slice(0, this.expanded ? undefined : FEW);
  }

  welcome(): void {
    this.isWelcoming = true;
    this.label();
  }

  showPlace(name: string): void {
    this.find('place').textContent = name;
  }

  hideHeight(): void {
    this.find('height').textContent = '';
  }

  showHeight(height: number): void {
    const metres = Math.round(height);
    this.find('height').textContent =
      `${Math.abs(metres).toLocaleString('en')} m ${metres < 0 ? 'below' : 'above'} the sea`;
  }

  showTour(stops: number, isPaused: boolean): void {
    this.find('tour').textContent = isPaused ? 'Back to the tour' : 'Take the tour';
    this.find('tour').hidden = !isPaused && stops < 2;
  }

  showHighlights(highlights: ListedStop[], empty: Empty): void {
    const isElsewhere = highlights[0]?.name !== this.highlights[0]?.name;
    this.highlights = highlights;
    this.empty = empty;
    this.list();
    if (isElsewhere) {
      this.find('stops').scrollLeft = 0;
    }
  }

  showMine(places: Stop[]): void {
    this.mine = places;
    this.list();
  }

  mark(stop?: Stop, stops: Stop[] = []): void {
    this.current = stop;
    this.touring = stops;
    this.node.classList.toggle('jp-mod-touring', !!stop);
    this.list();
    const list = this.find('stops');
    const tile = list.querySelector('[aria-current]')?.parentElement;
    if (tile) {
      list.scrollLeft = tile.offsetLeft - (list.clientWidth - tile.offsetWidth) / 2;
    }
  }

  private label(): void {
    const { isWelcoming, isLooking } = this;
    this.node.classList.toggle('jp-mod-welcoming', isWelcoming);
    this.find('tour').classList.toggle('jp-mod-main', isWelcoming);
    this.find('look').classList.toggle('jp-mod-main', !isWelcoming);
    this.find('look').textContent =
      isWelcoming ? 'See the map'
      : isLooking ? 'Back to the map'
      : 'Stand here';
  }

  private open(isMine: boolean): void {
    this.isMine = isMine;
    this.list();
    this.find('stops').scrollLeft = 0;
  }

  private list(): void {
    const { isMine, highlights } = this;
    const stops = this.touring.length > 1 ? this.touring : isMine ? this.mine : this.listed;
    const articles = read(stops.map(({ title }) => title));
    this.find('around').ariaPressed = `${!isMine}`;
    this.find('mine').ariaPressed = `${isMine}`;
    this.find('places').ariaLabel = isMine ? 'My tour' : 'Places around you';
    this.node.classList.toggle('jp-mod-expanded', this.expanded && !isMine);
    this.find('stops').replaceChildren(...stops.map((stop, i) => this.tile(stop, i, articles[i])));
    this.find('empty').hidden = stops.length > 0;
    this.find('empty').textContent = EMPTY[isMine ? 'mine' : this.empty];
    this.find('more').hidden = isMine || highlights.length <= FEW;
    this.find('more').textContent = this.expanded ? 'Show fewer' : `All ${highlights.length}`;
    this.find('add').hidden = !isMine && !this.isLooking;
  }

  private tile(
    { inSight, ...stop }: ListedStop,
    index: number,
    article: Promise<Article | undefined>
  ): HTMLElement {
    const { isMine } = this;
    const item = document.createElement('li');
    const visit = document.createElement('button');
    const photo = document.createElement('span');
    const name = document.createElement('b');
    visit.type = 'button';
    visit.className = 'jp-Jupytour-visit';
    visit.title = `${stop.name}, ${stop.kind}${
      isMine ? '. Drag to change the order.'
      : inSight ? '. You can see it from here.'
      : ''
    }`;
    visit.ariaCurrent = this.current && isSame(this.current, stop) ? 'step' : null;
    visit.onclick = () => this.events.visit(stop, isMine);
    photo.className = 'jp-Jupytour-photo';
    photo.innerHTML = inSight ? SEEN : '';
    name.textContent = isMine ? `${index + 1}. ${stop.name}` : stop.name;
    visit.append(photo, name);
    void article.then(found => {
      if (found?.photo) {
        photo.style.backgroundImage = `url("${found.photo.url}")`;
      } else {
        photo.prepend(icon.element({ tag: 'span' }));
      }
    });

    const button = (className: string, svg: string, title: string, click: () => void) => {
      const node = document.createElement('button');
      node.type = 'button';
      node.className = `jp-Jupytour-${className}`;
      node.innerHTML = svg;
      node.title = title;
      node.ariaLabel = `${title}: ${stop.name}`;
      node.onclick = click;
      item.append(node);
    };
    item.append(visit);
    if (isMine) {
      button('edit', editIcon.svgstr, 'Edit this stop', () => this.events.editPlace(stop));
      item.draggable = true;
      item.ondragstart = () => {
        this.dragged = item;
        item.classList.add('jp-mod-dragged');
      };
      item.ondragend = event => {
        const position = [...this.find('stops').children].indexOf(item);
        this.dragged = undefined;
        if (event.dataTransfer!.dropEffect !== 'none' && position >= 0) {
          this.events.move(stop, position);
        }
        this.list();
      };
    }
    const isSaved = this.mine.some(place => isSame(place, stop));
    button('star', star(isSaved ? 'currentColor' : 'none'), isSaved ? 'Remove from my tour' : 'Add to my tour', () =>
      this.events.save(stop)
    );
    return item;
  }

  private find(name: string): HTMLElement {
    return this.node.querySelector<HTMLElement>(`.jp-Jupytour-${name}`)!;
  }
}
