import { VIEWPOINTS, type Viewpoint } from './places';
import { EYE, MAX_LIFT } from './terrain';

export interface PanelEvents {
  look(): void;
  lookAt(id: string): void;
  goTo(viewpoint: Viewpoint): void;
  raise(lift: number, moving: boolean): void;
  send(type: 'say' | 'leave', text: string): boolean;
}

const TEMPLATE = `
  <header>
    <h2 class="jp-LineOfSight-place">Loading…</h2>
    <p class="jp-LineOfSight-height"></p>
    <div class="jp-LineOfSight-actions">
      <button type="button" class="jp-LineOfSight-look">Look around</button>
      <select class="jp-LineOfSight-goto" aria-label="Go to a famous view">
        <option value="">Go to…</option>
      </select>
    </div>
    <label class="jp-LineOfSight-raise">
      Height above where you stand <output class="jp-LineOfSight-lift"></output>
      <input class="jp-LineOfSight-slider" type="range" min="${EYE}" max="${MAX_LIFT}" step="10" value="${EYE}" />
    </label>
    <p class="jp-LineOfSight-hint"></p>
  </header>
  <section aria-label="People in sight">
    <ul class="jp-LineOfSight-people"></ul>
    <p class="jp-LineOfSight-hidden"></p>
  </section>
  <ol class="jp-LineOfSight-log" aria-live="polite"></ol>
  <form>
    <input class="jp-LineOfSight-text" maxlength="280" autocomplete="off" aria-label="Message" />
    <button type="submit" value="say">Say</button>
    <button type="submit" value="leave">Leave as a note</button>
  </form>
`;

export class Panel {
  readonly element = document.createElement('div');
  private readonly events: PanelEvents;
  private readonly sightings = new Map<string, HTMLElement>();
  private shown = '';

  constructor(events: PanelEvents) {
    this.events = events;
    this.element.className = 'jp-LineOfSight-panel';
    this.element.innerHTML = TEMPLATE;
    this.looking = false;

    this.find('look').onclick = () => events.look();

    const goTo = this.find<HTMLSelectElement>('goto');
    for (const [region, viewpoints] of Object.entries(VIEWPOINTS)) {
      const group = document.createElement('optgroup');
      group.label = region;
      group.append(...viewpoints.map(viewpoint => new Option(viewpoint.name)));
      goTo.append(group);
    }
    goTo.onchange = () => {
      const viewpoints = Object.values(VIEWPOINTS).flat();
      const viewpoint = viewpoints.find(candidate => candidate.name === goTo.value);
      goTo.value = '';
      if (viewpoint) {
        events.goTo(viewpoint);
      }
    };

    const slider = this.find<HTMLInputElement>('slider');
    const raise = (moving: boolean) => {
      this.find('lift').textContent = `${slider.valueAsNumber.toLocaleString('en')} m`;
      events.raise(slider.valueAsNumber, moving);
    };
    this.find('lift').textContent = `${EYE} m`;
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
  }

  set looking(looking: boolean) {
    this.find('look').textContent = looking ? 'Back to the map' : 'Look around';
    this.find('hint').textContent = looking
      ? 'Drag to turn. Walk with the arrow keys or WASD.'
      : 'Click the map, a peak or a building to stand there, or drag your light. Drag its cone to turn.';
  }

  set loading(loading: boolean) {
    this.element.classList.toggle('jp-mod-loading', loading);
  }

  set online(online: boolean) {
    this.element.classList.toggle('jp-mod-offline', !online);
  }

  showPlace(name: string | null, height: number, roof: number): void {
    this.find('place').textContent = name ?? (roof ? 'Rooftop' : 'Open ground');
    this.find('height').textContent = `${Math.round(height + roof).toLocaleString('en')} m`;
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
  }

  showHidden(people: number, notes: number): void {
    const parts = [];
    if (people) {
      parts.push(people === 1 ? '1 person' : `${people} people`);
    }
    if (notes) {
      parts.push(notes === 1 ? '1 note' : `${notes} notes`);
    }
    this.find('hidden').textContent = parts.length
      ? `Hidden behind terrain or buildings within 30 km: ${parts.join(' and ')}.`
      : '';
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

  private find<T extends HTMLElement>(name: string): T {
    return this.element.querySelector<T>(`.jp-LineOfSight-${name}`)!;
  }
}
