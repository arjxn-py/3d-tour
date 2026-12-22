import type { Stop } from './highlights';
import { element } from './pin';
import { read, type Article } from './wikipedia';

export interface CardEvents {
  previous(): void;
  next(): void;
  play(): void;
  look(): void;
  close(): void;
}

const TEMPLATE = `
  <a class="jp-LineOfSight-cardPhoto" target="_blank" rel="noopener" title="Who took this photo?" aria-label="Who took this photo?"></a>
  <div class="jp-LineOfSight-cardBody">
    <h2></h2>
    <small></small>
    <p class="jp-LineOfSight-cardText"></p>
    <a class="jp-LineOfSight-article" target="_blank" rel="noopener">Read more on Wikipedia</a>
    <div class="jp-LineOfSight-cardActions">
      <button type="button" class="jp-LineOfSight-cardLook jp-mod-main">See the view from here</button>
      <span class="jp-LineOfSight-steps">
        <button type="button" class="jp-LineOfSight-previous" title="Previous stop" aria-label="Previous stop">‹</button>
        <output class="jp-LineOfSight-step"></output>
        <button type="button" class="jp-LineOfSight-next" title="Next stop" aria-label="Next stop">›</button>
        <button type="button" class="jp-LineOfSight-play">Play</button>
      </span>
    </div>
  </div>
  <button type="button" class="jp-LineOfSight-close" title="Close" aria-label="Close">×</button>
`;

export class Card {
  private readonly node = element('visitCard');
  private stop?: Stop;

  constructor(container: HTMLElement, events: CardEvents) {
    this.node.innerHTML = TEMPLATE;
    this.node.hidden = true;
    for (const name of ['previous', 'next', 'play', 'close'] as const) {
      this.find(name).onclick = () => events[name]();
    }
    this.find('cardLook').onclick = () => events.look();
    container.append(this.node);
  }

  show(stop: Stop, index: number, count: number): void {
    this.stop = stop;
    this.node.hidden = false;
    this.node.querySelector('h2')!.textContent = stop.name;
    this.node.querySelector('small')!.textContent = stop.kind;
    this.find('step').textContent = `${index + 1} of ${count}`;
    this.find('steps').hidden = count < 2;
    this.fill();
    this.find('cardText').textContent = stop.text ?? '';
    void read([stop.title])[0].then(article => {
      if (this.stop === stop && article) {
        this.fill({ ...article, text: stop.text ?? article.text });
      }
    });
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

  set looking(looking: boolean) {
    this.find('cardLook').textContent = looking ? 'Back to the map' : 'See the view from here';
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
    return this.node.querySelector<HTMLElement>(`.jp-LineOfSight-${name}`)!;
  }
}
