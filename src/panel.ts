import { DESTINATIONS, type Destination } from './places';
import { EYE, MAX_LIFT } from './terrain';

export interface PanelEvents {
  lookAt(id: string): void;
  goTo(destination: Destination): void;
  search(): void;
  raise(lift: number, moving: boolean): void;
  showSatellite(shown: boolean): void;
  showSight(shown: boolean): void;
  send(type: 'say' | 'leave', text: string): boolean;
}

const TEMPLATE = `
  <div class="jp-3DTour-scroll">
    <section aria-label="Where next?">
      <h3>Where next?</h3>
      <div class="jp-3DTour-actions">
        <select class="jp-3DTour-goto" aria-label="Go to a famous area">
          <option value="">Pick an area…</option>
        </select>
        <button type="button" class="jp-3DTour-search">Search</button>
      </div>
    </section>
    <section aria-label="Map style">
      <h3>Map style</h3>
      <label><input type="checkbox" class="jp-3DTour-satellite" /> Satellite photos</label>
      <label><input type="checkbox" class="jp-3DTour-sight" /> Show only what I can see</label>
      <label class="jp-3DTour-raise">
        Height above the ground <output class="jp-3DTour-lift">${EYE} m</output>
        <input class="jp-3DTour-slider" type="range" min="${EYE}" max="${MAX_LIFT}" step="10" value="${EYE}" />
      </label>
    </section>
    <details class="jp-3DTour-company" hidden>
      <summary>People here</summary>
      <ul class="jp-3DTour-people"></ul>
      <p class="jp-3DTour-hidden">Nobody else is on this map. Share it to explore together.</p>
      <ol class="jp-3DTour-log" aria-live="polite"></ol>
      <form>
        <input class="jp-3DTour-text" maxlength="280" autocomplete="off" aria-label="Message" />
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
  private shown = '';

  constructor(events: PanelEvents) {
    this.events = events;
    this.element.className = 'jp-3DTour-panel';
    this.element.innerHTML = TEMPLATE;

    this.find('search').onclick = () => events.search();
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
    this.showPeople([]);
  }

  showCompany(): void {
    this.find('company').hidden = false;
  }

  set satellite(shown: boolean) {
    this.check('satellite').checked = shown;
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
      line.className = 'jp-3DTour-event';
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
    return this.element.querySelector<T>(`.jp-3DTour-${name}`)!;
  }
}
