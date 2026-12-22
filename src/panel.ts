import type { Stop } from './highlights';
import { DESTINATIONS, isSame, type Destination } from './places';
import { EYE, MAX_LIFT } from './terrain';
import { read, type Article } from './wikipedia';

export interface PanelEvents {
  look(): void;
  lookAt(id: string): void;
  visit(stop: Stop): void;
  goTo(destination: Destination): void;
  search(): void;
  tour(stops: Stop[]): void;
  save(stop: Stop): void;
  editPlace(stop?: Stop): void;
  raise(lift: number, moving: boolean): void;
  showSatellite(shown: boolean): void;
  showSight(shown: boolean): void;
  send(type: 'say' | 'leave', text: string): boolean;
}

export interface ListedStop extends Stop {
  inSight: boolean;
}

const FEW = 8;
const TEMPLATE = `
  <header>
    <p class="jp-LineOfSight-caption">You are standing at</p>
    <h2 class="jp-LineOfSight-place">Loading…</h2>
    <p class="jp-LineOfSight-height"></p>
    <button type="button" class="jp-LineOfSight-look jp-mod-main">Look around from here</button>
    <p class="jp-LineOfSight-hint"></p>
  </header>
  <div class="jp-LineOfSight-scroll">
    <section class="jp-LineOfSight-highlights" aria-label="Highlights">
      <div class="jp-LineOfSight-heading">
        <h3>Highlights here</h3>
        <button type="button" class="jp-LineOfSight-tour">Start tour</button>
      </div>
      <ul class="jp-LineOfSight-stops"></ul>
      <p class="jp-LineOfSight-empty"></p>
      <button type="button" class="jp-LineOfSight-more">Show more</button>
    </section>
    <section aria-label="My places">
      <div class="jp-LineOfSight-heading">
        <h3>My places</h3>
        <button type="button" class="jp-LineOfSight-myTour">Start tour</button>
      </div>
      <ul class="jp-LineOfSight-mine"></ul>
      <p class="jp-LineOfSight-noPlaces">Star a highlight, or add the spot you stand on, to build your own tour. It is saved in this map.</p>
      <button type="button" class="jp-LineOfSight-add">Add this spot</button>
    </section>
    <section aria-label="Go somewhere else">
      <h3>Go somewhere else</h3>
      <div class="jp-LineOfSight-actions">
        <select class="jp-LineOfSight-goto" aria-label="Go to a famous area">
          <option value="">Pick an area…</option>
        </select>
        <button type="button" class="jp-LineOfSight-search">Search</button>
      </div>
    </section>
    <section aria-label="View">
      <h3>View</h3>
      <label><input type="checkbox" class="jp-LineOfSight-satellite" /> Satellite photos</label>
      <label><input type="checkbox" class="jp-LineOfSight-sight" /> Darken what I can’t see from here</label>
      <label class="jp-LineOfSight-raise">
        Height above the ground <output class="jp-LineOfSight-lift">${EYE} m</output>
        <input class="jp-LineOfSight-slider" type="range" min="${EYE}" max="${MAX_LIFT}" step="10" value="${EYE}" />
      </label>
    </section>
    <details class="jp-LineOfSight-company" hidden>
      <summary>People and notes</summary>
      <ul class="jp-LineOfSight-people"></ul>
      <p class="jp-LineOfSight-hidden">Nobody else is on this map. Share it to explore together.</p>
      <ol class="jp-LineOfSight-log" aria-live="polite"></ol>
      <form>
        <input class="jp-LineOfSight-text" maxlength="280" autocomplete="off" aria-label="Message" />
        <button type="submit" value="say">Say</button>
        <button type="submit" value="leave">Leave as a note</button>
      </form>
    </details>
  </div>
`;

export class Panel {
  readonly element = document.createElement('div');
  private readonly events: PanelEvents;
  private readonly sightings = new Map<string, HTMLElement>();
  private highlights: ListedStop[] = [];
  private mine: Stop[] = [];
  private expanded = false;
  private shown = '';

  constructor(events: PanelEvents) {
    this.events = events;
    this.element.className = 'jp-LineOfSight-panel';
    this.element.innerHTML = TEMPLATE;
    this.looking = false;

    this.find('look').onclick = () => events.look();
    this.find('tour').onclick = () => events.tour(this.highlights.slice(0, this.visible));
    this.find('myTour').onclick = () => events.tour(this.mine);
    this.find('add').onclick = () => events.editPlace();
    this.find('search').onclick = () => events.search();
    this.find('more').onclick = () => {
      this.expanded = !this.expanded;
      this.listHighlights();
    };
    this.check('satellite').onchange = () => events.showSatellite(this.check('satellite').checked);
    this.check('sight').onchange = () => events.showSight(this.check('sight').checked);

    const goTo = this.find<HTMLSelectElement>('goto');
    for (const [region, destinations] of Object.entries(DESTINATIONS)) {
      const group = document.createElement('optgroup');
      group.label = region;
      group.append(...destinations.map(({ name }) => new Option(name)));
      goTo.append(group);
    }
    goTo.onchange = () => {
      const destinations = Object.values(DESTINATIONS).flat();
      const destination = destinations.find(({ name }) => name === goTo.value);
      goTo.value = '';
      if (destination) {
        events.goTo(destination);
      }
    };

    const slider = this.find<HTMLInputElement>('slider');
    const raise = (moving: boolean) => {
      this.find('lift').textContent = `${slider.valueAsNumber.toLocaleString('en')} m`;
      events.raise(slider.valueAsNumber, moving);
    };
    slider.oninput = () => raise(true);
    slider.onchange = () => raise(false);

    this.element.querySelector('form')!.onsubmit = event => {
      event.preventDefault();
      const input = this.find<HTMLInputElement>('text');
      const text = input.value.trim();
      const { value } = event.submitter as HTMLButtonElement;
      if (text && events.send(value === 'leave' ? 'leave' : 'say', text)) {
        input.value = '';
      }
    };
    this.showPlaces([]);
    this.showPeople([]);
  }

  set looking(looking: boolean) {
    this.find('look').textContent = looking ? 'Back to the map' : 'Look around from here';
    this.find('hint').textContent = looking
      ? 'Drag to turn, scroll to zoom in, walk with the arrow keys or WASD. Esc goes back.'
      : 'Click the map, a peak or a building to stand there.';
  }

  set touring(touring: boolean) {
    this.element.querySelector('header')!.hidden = touring;
  }

  set loading(loading: boolean) {
    this.element.classList.toggle('jp-mod-loading', loading);
  }

  set online(online: boolean) {
    this.find('company').hidden = false;
    this.element.classList.toggle('jp-mod-offline', !online);
  }

  set satellite(shown: boolean) {
    this.check('satellite').checked = shown;
  }

  showPlace(name: string): void {
    this.find('place').textContent = name;
  }

  showHeight(height: number): void {
    const metres = Math.round(height);
    this.find('height').textContent =
      `${Math.abs(metres).toLocaleString('en')} m ${metres < 0 ? 'below' : 'above'} the sea`;
  }

  showHighlights(highlights: ListedStop[], tooFar: boolean): void {
    this.highlights = highlights;
    this.find('empty').textContent = tooFar
      ? 'Zoom in to a city or a mountain range to see its highlights.'
      : highlights.length
        ? ''
        : 'No well-known places here. Zoom out a little, or go somewhere else.';
    this.listHighlights();
  }

  showPlaces(places: Stop[]): void {
    this.mine = places;
    this.find('noPlaces').hidden = places.length > 0;
    this.find('myTour').hidden = places.length < 2;
    const rows = this.rows(places.map(place => ({ ...place, inSight: false })));
    rows.forEach((row, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'jp-LineOfSight-edit';
      button.textContent = '✎';
      button.title = 'Edit this stop';
      button.ariaLabel = `${button.title}: ${places[i].name}`;
      button.onclick = () => this.events.editPlace(places[i]);
      row.querySelector('.jp-LineOfSight-star')!.before(button);
    });
    this.find('mine').replaceChildren(...rows);
    this.listHighlights();
  }

  private get visible(): number {
    return this.expanded ? this.highlights.length : FEW;
  }

  private listHighlights(): void {
    this.find('tour').hidden = this.highlights.length < 2;
    this.find('more').hidden = this.highlights.length <= FEW;
    this.find('more').textContent = this.expanded ? 'Show fewer' : `Show all ${this.highlights.length}`;
    this.find('stops').replaceChildren(...this.rows(this.highlights.slice(0, this.visible)));
  }

  private rows(stops: ListedStop[]): HTMLElement[] {
    const articles = read(stops.map(({ title }) => title));
    return stops.map((stop, i) => this.row(stop, articles[i]));
  }

  private row({ inSight, ...stop }: ListedStop, article: Promise<Article | undefined>): HTMLElement {
    const item = document.createElement('li');
    const visit = document.createElement('button');
    const photo = document.createElement('span');
    const text = document.createElement('span');
    const name = document.createElement('b');
    const kind = document.createElement('small');
    visit.type = 'button';
    visit.className = 'jp-LineOfSight-visit';
    photo.className = 'jp-LineOfSight-photo';
    name.textContent = stop.name;
    kind.textContent = inSight ? `${stop.kind} · in sight` : stop.kind;
    text.append(name, kind);
    visit.append(photo, text);
    visit.onclick = () => this.events.visit(stop);
    void article.then(found => {
      photo.style.backgroundImage = found?.photo ? `url("${found.photo.url}")` : '';
    });

    const saved = this.mine.some(place => isSame(place, stop));
    const star = document.createElement('button');
    star.type = 'button';
    star.className = 'jp-LineOfSight-star';
    star.textContent = saved ? '★' : '☆';
    star.title = saved ? 'Remove from my places' : 'Add to my places';
    star.ariaLabel = `${star.title}: ${stop.name}`;
    star.onclick = () => this.events.save(stop);
    item.append(visit, star);
    return item;
  }

  showPeople(people: { id: string; name: string; where: string }[]): void {
    const shown = JSON.stringify(people);
    if (shown === this.shown) {
      return;
    }
    this.shown = shown;
    this.find('people').replaceChildren(
      ...people.map(({ id, name, where }) => {
        const item = document.createElement('li');
        const button = document.createElement('button');
        const strong = document.createElement('b');
        button.type = 'button';
        strong.textContent = name;
        button.append(strong, where);
        button.onclick = () => this.events.lookAt(id);
        item.append(button);
        return item;
      })
    );
    this.find<HTMLInputElement>('text').placeholder = people.length
      ? 'Anyone in sight will hear'
      : 'Nobody in sight yet';
    if (people.length) {
      this.find<HTMLDetailsElement>('company').open = true;
    }
  }

  showHidden(people: number, notes: number, inSight: number): void {
    const parts = [];
    if (people) {
      parts.push(people === 1 ? '1 person' : `${people} people`);
    }
    if (notes) {
      parts.push(notes === 1 ? '1 note' : `${notes} notes`);
    }
    this.find('hidden').textContent = parts.length
      ? `Hidden behind terrain or buildings within 30 km: ${parts.join(' and ')}.`
      : inSight
        ? ''
        : 'Nobody else is nearby. Share this map to explore together.';
  }

  log(message: string, speaker?: string): HTMLElement {
    const log = this.find('log');
    const line = document.createElement('li');
    if (speaker) {
      const who = document.createElement('b');
      who.textContent = speaker;
      line.append(who, ' ');
    } else {
      line.className = 'jp-LineOfSight-event';
    }
    line.append(message);
    log.append(line);
    log.scrollTop = log.scrollHeight;
    return line;
  }

  logSighting(id: string, message: string): void {
    this.sightings.get(id)?.remove();
    this.sightings.set(id, this.log(message));
  }

  private check(name: string): HTMLInputElement {
    return this.find<HTMLInputElement>(name);
  }

  private find<T extends HTMLElement>(name: string): T {
    return this.element.querySelector<T>(`.jp-LineOfSight-${name}`)!;
  }
}
