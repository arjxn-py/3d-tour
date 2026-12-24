import { Card } from './card';
import type { Stop } from './highlights';
import { isSame, type Destination } from './places';

const PAUSE = 12_000;

type Stops = () => Stop[];

export interface TourEvents {
  opened(): void;
  visit(stop: Stop, stops: Stop[]): void;
  look(stop: Stop): void;
  goTo(destination: Destination): void;
  closed(): void;
}

export class Tour {
  private readonly card: Card;
  private readonly events: TourEvents;
  private stops: Stop[] = [];
  private index = 0;
  private source: Stops = () => [];
  private paused?: { source: Stops; index: number };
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
      goTo: events.goTo,
      close: () => this.pause()
    });
  }

  get isOpen(): boolean {
    return this.stops.length > 0;
  }

  private get isOver(): boolean {
    return this.isOpen && this.index === this.stops.length;
  }

  get isPaused(): boolean {
    return !!this.paused?.source().length;
  }

  set looking(looking: boolean) {
    this.card.looking = looking;
  }

  open(source: Stops, index = 0): void {
    this.play(false);
    this.keep();
    this.source = source;
    this.stops = source();
    this.index = Math.min(index, this.stops.length - 1);
    if (this.stops.length > 1) {
      this.paused = undefined;
    }
    this.events.opened();
    this.visit();
    this.card.focus();
  }

  goTo(stop: Stop): boolean {
    const index = this.stops.findIndex(other => isSame(other, stop));
    if (index >= 0) {
      this.step(index - this.index);
    }
    return index >= 0;
  }

  pause(): void {
    if (this.isOpen) {
      this.keep();
      this.close();
    }
  }

  resume(): void {
    if (this.paused) {
      this.open(this.paused.source, this.paused.index);
    }
  }

  end(): void {
    this.paused = undefined;
    this.close();
  }

  dispose(): void {
    clearInterval(this.timer);
    this.card.dispose();
  }

  private keep(): void {
    if (this.isOver) {
      this.paused = undefined;
    } else if (this.stops.length > 1) {
      this.paused = { source: this.source, index: this.index };
    }
  }

  private close(): void {
    this.play(false);
    this.stops = [];
    this.card.hide();
    this.events.closed();
  }

  private step(by: number): void {
    const playing = !!this.timer;
    this.index = (this.index + by) % (this.stops.length + 1);
    this.play(playing);
    this.visit();
  }

  private visit(): void {
    if (this.isOver) {
      this.play(false);
      this.card.end(this.stops.at(-1)!);
      return;
    }
    const stop = this.stops[this.index];
    this.card.show(stop, this.index, this.stops.length);
    this.events.visit(stop, this.stops);
  }

  private play(playing: boolean): void {
    clearInterval(this.timer);
    this.timer = playing ? window.setInterval(() => this.step(1), PAUSE) : 0;
    this.card.playing = playing;
  }
}
