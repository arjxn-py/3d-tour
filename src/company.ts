import { usersIcon } from '@jupyterlab/ui-components';

export interface CompanyEvents {
  lookAt(id: string): void;
  send(type: 'say' | 'leave', text: string): boolean;
}

const FRESH = 7000;

export const COMPANY = `
  <button type="button" class="jp-Jupytour-together" title="People here" hidden>${usersIcon.svgstr}<span></span></button>
  <section class="jp-Jupytour-menu jp-Jupytour-company" popover autofocus tabindex="-1" data-lm-suppress-shortcuts aria-label="People here">
    <h3>People here</h3>
    <ul class="jp-Jupytour-people"></ul>
    <p class="jp-Jupytour-hidden">Nobody else is on this map. Share it to explore together.</p>
    <ol class="jp-Jupytour-log" aria-live="polite"></ol>
    <form>
      <input class="jp-Jupytour-text" maxlength="280" autocomplete="off" aria-label="Message" />
      <button type="submit" value="say">Say</button>
      <button type="submit" value="leave">Leave a note</button>
    </form>
  </section>
  <div class="jp-Jupytour-news" role="status"><button type="button" hidden></button></div>
`;

export class Company {
  private readonly node: HTMLElement;
  private readonly events: CompanyEvents;
  private readonly news: HTMLButtonElement;
  private readonly sightings = new Map<string, HTMLElement>();
  private shown = '';
  private fading = 0;

  constructor(node: HTMLElement, events: CompanyEvents) {
    this.node = node;
    this.events = events;
    this.news = node.querySelector('.jp-Jupytour-news > button')!;
    this.news.onclick = () => this.find('together').click();
    this.find('company').ontoggle = () => (this.news.hidden = true);
    this.find('company').querySelector('form')!.onsubmit = event => {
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

  show(): void {
    this.find('together').hidden = false;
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
        button.onclick = () => {
          this.find('company').hidePopover();
          this.events.lookAt(id);
        };
        item.append(button);
        return item;
      })
    );
    this.find<HTMLInputElement>('text').placeholder = people.length
      ? 'Anyone in sight will hear'
      : 'Nobody in sight yet';
  }

  showHidden(people: number, notes: number, inSight: number): void {
    const parts = [];
    if (people) {
      parts.push(people === 1 ? '1 person' : `${people} people`);
    }
    if (notes) {
      parts.push(notes === 1 ? '1 note' : `${notes} notes`);
    }
    this.find('together').querySelector('span')!.textContent = `${people + inSight || ''}`;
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
      line.className = 'jp-Jupytour-event';
    }
    line.append(message);
    log.append(line);
    log.scrollTop = log.scrollHeight;
    this.news.replaceChildren(...line.cloneNode(true).childNodes);
    this.news.hidden = this.find('company').matches(':popover-open');
    clearTimeout(this.fading);
    this.fading = window.setTimeout(() => (this.news.hidden = true), FRESH);
    return line;
  }

  logSighting(id: string, message: string): void {
    this.sightings.get(id)?.remove();
    this.sightings.set(id, this.log(message));
  }

  private find<T extends HTMLElement>(name: string): T {
    return this.node.querySelector<T>(`.jp-Jupytour-${name}`)!;
  }
}
