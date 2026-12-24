import { caretDownEmptyIcon, closeIcon } from '@jupyterlab/ui-components';

import type { Stop } from './highlights';
import { element } from './pin';
import { DESTINATIONS, destinationAt, type Destination } from './places';
import { POSTCARDS } from './postcards';
import { read, type Article } from './wikipedia';

export interface CardEvents {
  previous(): void;
  next(): void;
  play(): void;
  look(): void;
  goTo(destination: Destination): void;
  close(): void;
}

const TEMPLATE = `
  <a class="jp-Jupytour-cardPhoto" target="_blank" rel="noopener" title="Who took this photo?" aria-label="Who took this photo?"></a>
  <div class="jp-Jupytour-cardBody">
    <div class="jp-Jupytour-story">
      <h2></h2>
      <button type="button" class="jp-Jupytour-unfold"></button>
      <small></small>
      <p class="jp-Jupytour-cardText"></p>
      <a class="jp-Jupytour-article" target="_blank" rel="noopener">Read more on Wikipedia</a>
    </div>
    <div class="jp-Jupytour-cardActions">
      <button type="button" class="jp-Jupytour-cardLook jp-mod-main">Stand here</button>
      <span class="jp-Jupytour-steps">
        <button type="button" class="jp-Jupytour-previous" title="Previous stop" aria-label="Previous stop">${caretDownEmptyIcon.svgstr}</button>
        <output class="jp-Jupytour-step"></output>
        <button type="button" class="jp-Jupytour-next" title="Next stop" aria-label="Next stop"></button>
        <button type="button" class="jp-Jupytour-play">Play</button>
      </span>
    </div>
  </div>
  <button type="button" class="jp-Jupytour-close" title="Close" aria-label="Close">${closeIcon.svgstr}</button>
  <section class="jp-Jupytour-ending" tabindex="-1">
    <h2></h2>
    <ul class="jp-Jupytour-destinations"></ul>
    <button type="button" class="jp-Jupytour-again">Start again</button>
    <button type="button" class="jp-Jupytour-stay">Stay and explore</button>
  </section>
`;

export class Card {
  private readonly node = element('visitCard');
  private readonly events: CardEvents;
  private stop?: Stop;

  constructor(container: HTMLElement, events: CardEvents) {
    this.events = events;
    this.node.innerHTML = TEMPLATE;
    this.node.hidden = true;
    for (const name of ['previous', 'next', 'play', 'close'] as const) {
      this.find(name).onclick = () => events[name]();
    }
    this.find('again').onclick = () => {
      events.next();
      this.focus();
    };
    this.find('stay').onclick = () => events.close();
    this.find('cardLook').onclick = () => events.look();
    this.find('unfold').onclick = () => (this.unfolded = !this.unfolded);
    container.append(this.node);
  }

  show(stop: Stop, index: number, count: number): void {
    this.stop = stop;
    this.unfolded = false;
    this.node.hidden = false;
    this.node.classList.remove('jp-mod-ending');
    this.node.querySelector('h2')!.textContent = stop.name;
    this.node.querySelector('small')!.textContent = stop.kind;
    this.find('step').textContent = `${index + 1} of ${count}`;
    this.find('steps').hidden = count < 2;
    (this.find('previous') as HTMLButtonElement).disabled = index === 0;
    const isLast = index === count - 1;
    const next = this.find('next');
    next.innerHTML = isLast ? 'Finish' : caretDownEmptyIcon.svgstr;
    next.title = next.ariaLabel = isLast ? 'Finish the tour' : 'Next stop';
    this.fill();
    this.find('cardText').textContent = stop.text ?? '';
    void read([stop.title])[0].then(article => {
      if (this.stop === stop && article) {
        this.fill({ ...article, text: stop.text ?? article.text });
      }
    });
  }

  end(last: Stop): void {
    const here = destinationAt(last);
    const first = here ? DESTINATIONS.indexOf(here) + 1 : 0;
    const next = [0, 1, 2].map(i => (first + i) % DESTINATIONS.length);
    const ending = this.find('ending');
    const isFocused = this.node.contains(document.activeElement);
    this.stop = undefined;
    this.node.classList.add('jp-mod-ending');
    ending.querySelector('h2')!.textContent = `That was ${here?.name ?? 'the tour'}. Where next?`;
    this.find('destinations').innerHTML = next.map(i => POSTCARDS[i]).join('');
    ending.querySelectorAll<HTMLElement>('.jp-Jupytour-visit').forEach((postcard, i) => {
      postcard.onclick = () => this.events.goTo(DESTINATIONS[next[i]]);
    });
    if (isFocused) {
      ending.focus({ preventScroll: true });
    }
  }

  focus(): void {
    this.find('cardLook').focus({ preventScroll: true });
  }

  hide(): void {
    this.stop = undefined;
    this.node.hidden = true;
  }

  dispose(): void {
    this.node.remove();
  }

  set playing(playing: boolean) {
    this.find('play').textContent = playing ? 'Pause' : 'Play';
  }

  private get unfolded(): boolean {
    return this.node.classList.contains('jp-mod-unfolded');
  }

  private set unfolded(unfolded: boolean) {
    this.node.classList.toggle('jp-mod-unfolded', unfolded);
    this.find('unfold').textContent = unfolded ? 'Less' : 'More';
  }

  set looking(looking: boolean) {
    this.find('cardLook').textContent = looking ? 'Back to the map' : 'Stand here';
  }

  private fill(article?: Article): void {
    const photo = this.find('cardPhoto') as HTMLAnchorElement;
    const link = this.find('article') as HTMLAnchorElement;
    this.find('cardText').textContent = article?.text ?? '';
    link.href = article?.url ?? '';
    link.hidden = !article;
    photo.href = article?.photo?.credit ?? '';
    photo.hidden = !article?.photo;
    photo.style.backgroundImage = article?.photo ? `url("${article.photo.url}")` : '';
  }

  private find(name: string): HTMLElement {
    return this.node.querySelector<HTMLElement>(`.jp-Jupytour-${name}`)!;
  }
}
