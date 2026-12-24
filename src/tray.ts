import type { Stop } from './highlights';
import { element } from './pin';
import { isSame } from './places';
import { icon } from './sidebar';
import { read, type Article } from './wikipedia';

export interface TrayEvents {
  look(): void;
  tour(): void;
  visit(stop: Stop, isMine: boolean): void;
  save(stop: Stop): void;
  editPlace(stop?: Stop): void;
}

export interface ListedStop extends Stop {
  inSight?: boolean;
}

const FEW = 8;
const SEEN = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" class="jp-3DTour-seen">
  <path fill="#fff" d="M12 5C6 5 2.5 9.5 1 12c1.5 2.5 5 7 11 7s9.5-4.5 11-7c-1.5-2.5-5-7-11-7z" />
  <circle cx="12" cy="12" r="4" fill="#222" />
</svg>`;
const TEMPLATE = `
  <div class="jp-3DTour-where">
    <h2 class="jp-3DTour-place">Loading…</h2>
    <p class="jp-3DTour-height"></p>
    <p class="jp-3DTour-hint">Drag to turn, scroll to zoom in, walk with the arrow keys or WASD. Esc goes back.</p>
  </div>
  <div class="jp-3DTour-choices">
    <button type="button" class="jp-3DTour-look jp-mod-main"></button>
    <button type="button" class="jp-3DTour-tour"></button>
  </div>
  <div class="jp-3DTour-tabs">
    <button type="button" class="jp-3DTour-around">Around you</button>
    <button type="button" class="jp-3DTour-mine">My tour</button>
  </div>
  <section class="jp-3DTour-places">
    <ul class="jp-3DTour-stops"></ul>
    <p class="jp-3DTour-empty"></p>
    <button type="button" class="jp-3DTour-more"></button>
    <button type="button" class="jp-3DTour-add"><span class="jp-3DTour-photo">+</span><b>Add this spot</b></button>
  </section>
`;

export class Tray {
  private readonly node = element('tray');
  private readonly events: TrayEvents;
  private highlights: ListedStop[] = [];
  private mine: Stop[] = [];
  private touring: Stop[] = [];
  private current?: Stop;
  private tooFar = false;
  private expanded = false;
  private isLooking = false;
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
    this.looking = false;
    container.append(this.node);
  }

  set looking(looking: boolean) {
    this.isLooking = looking;
    this.find('look').textContent = looking ? 'Back to the map' : 'Stand here';
    this.list();
  }

  set loading(loading: boolean) {
    this.node.classList.toggle('jp-mod-loading', loading);
  }

  set online(online: boolean) {
    this.node.classList.toggle('jp-mod-offline', !online);
  }

  get listed(): ListedStop[] {
    return this.highlights.slice(0, this.expanded ? undefined : FEW);
  }

  showPlace(name: string): void {
    this.find('place').textContent = name;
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

  showHighlights(highlights: ListedStop[], tooFar: boolean): void {
    const isElsewhere = highlights[0]?.name !== this.highlights[0]?.name;
    this.highlights = highlights;
    this.tooFar = tooFar;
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
    this.find('empty').textContent =
      isMine ? 'Star a place, or add this spot, to make your own tour. It is saved in this map.'
      : this.tooFar ? 'Zoom in to a city or a mountain range to see its famous places.'
      : 'No famous places here. Zoom out a little, or go somewhere else.';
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
    visit.className = 'jp-3DTour-visit';
    visit.title = `${stop.name}, ${stop.kind}${inSight ? '. You can see it from here.' : ''}`;
    visit.ariaCurrent = this.current && isSame(this.current, stop) ? 'step' : null;
    visit.onclick = () => this.events.visit(stop, isMine);
    photo.className = 'jp-3DTour-photo';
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

    const button = (className: string, text: string, title: string, click: () => void) => {
      const node = document.createElement('button');
      node.type = 'button';
      node.className = `jp-3DTour-${className}`;
      node.textContent = text;
      node.title = title;
      node.ariaLabel = `${title}: ${stop.name}`;
      node.onclick = click;
      item.append(node);
    };
    item.append(visit);
    if (isMine) {
      button('edit', '✎', 'Edit this stop', () => this.events.editPlace(stop));
    }
    const isSaved = this.mine.some(place => isSame(place, stop));
    button('star', isSaved ? '★' : '☆', isSaved ? 'Remove from my tour' : 'Add to my tour', () =>
      this.events.save(stop)
    );
    return item;
  }

  private find(name: string): HTMLElement {
    return this.node.querySelector<HTMLElement>(`.jp-3DTour-${name}`)!;
  }
}
