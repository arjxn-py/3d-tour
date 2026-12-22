import { Card } from './card';
import type { Stop } from './highlights';

const PAUSE = 12_000;

export interface TourEvents {
  opened(): void;
  visit(stop: Stop): void;
  look(stop: Stop): void;
  closed(): void;
}

export class Tour {
  private readonly card: Card;
  private readonly events: TourEvents;
  private stops: Stop[] = [];
  private index = 0;
  private timer = 0;

  constructor(container: HTMLElement, events: TourEvents) {
    this.events = events;
    this.card = new Card(container, {
      previous: () => this.step(-1),
      next: () => this.step(1),
      play: () => this.play(!this.timer),
      look: () => {
        this.play(false);
        events.look(this.stops[this.index]);
      },
      close: () => this.close()
    });
  }

  get isOpen(): boolean {
    return this.stops.length > 0;
  }

  set looking(looking: boolean) {
    this.card.looking = looking;
  }

  open(stops: Stop[], index = 0): void {
    this.play(false);
    this.stops = stops;
    this.index = index;
    this.events.opened();
    this.visit();
    this.card.focus();
  }

  close(): void {
    if (!this.isOpen) {
      return;
    }
    this.play(false);
    this.stops = [];
    this.card.hide();
    this.events.closed();
  }

  dispose(): void {
    clearInterval(this.timer);
    this.card.dispose();
  }

  private step(by: number): void {
    const playing = !!this.timer;
    this.index = (this.index + by + this.stops.length) % this.stops.length;
    this.play(playing);
    this.visit();
  }

  private visit(): void {
    const stop = this.stops[this.index];
    this.card.show(stop, this.index, this.stops.length);
    this.events.visit(stop);
  }

  private play(playing: boolean): void {
    clearInterval(this.timer);
    this.timer = playing ? window.setInterval(() => this.step(1), PAUSE) : 0;
    this.card.playing = playing;
  }
}
