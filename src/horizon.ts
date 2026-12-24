import type { Stop } from './highlights';
import type { People } from './people';
import { element } from './pin';
import { bearing, groundDistance, type Place } from './terrain';
import type { Spot, View } from './view';

const HERE = 50;
const POST = 20;
const LEVEL = 28;
const LEVELS = [1, 2, 3];
const HIGHEST = 30;
const BESIDE = 0.62;
const MARGIN = 6;
const ARROW = 12;
const CLICK = 5;

export type Seen = Stop & Spot;

interface Sign {
  stop: Seen;
  node: HTMLElement;
  width: number;
  bearing: number;
}

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

function away(metres: number): string {
  const isFar = metres >= 1000;
  const distance = Number((isFar ? metres / 1000 : metres).toPrecision(2));
  return `${distance.toLocaleString('en')} ${isFar ? 'km' : 'm'}`;
}

export class Horizon {
  private readonly view: View;
  private readonly inset: HTMLElement;
  private readonly people: People;
  private readonly look: (place: Place) => void;
  private readonly node = element('horizon');
  private readonly rendering: { unsubscribe(): void };
  private signs: Sign[] = [];

  constructor(view: View, inset: HTMLElement, people: People, look: (place: Place) => void) {
    this.view = view;
    this.inset = inset;
    this.people = people;
    this.look = look;
    view.map.getCanvas().after(this.node);
    this.rendering = view.map.on('render', this.lay);
  }

  dispose(): void {
    this.rendering.unsubscribe();
    this.node.remove();
  }

  show(from: Place, stops: Seen[]): void {
    this.signs = stops
      .filter(stop => groundDistance(from, stop) > HERE)
      .map(stop => {
        const node = this.sign(stop, groundDistance(from, stop));
        return { stop, node, width: 0, bearing: bearing(from, stop) };
      });
    this.node.replaceChildren(...this.signs.map(({ node }) => node));
    this.lay();
  }

  private sign({ name, lng, lat }: Seen, metres: number): HTMLElement {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = 'jp-Jupytour-sign';
    node.textContent = `${name}, ${away(metres)}`;
    node.onmousedown = event => event.preventDefault();
    let pressed = 0;
    node.onpointerdown = ({ clientX }) => (pressed = clientX);
    node.onclick = ({ clientX, detail }) => {
      if (!detail || Math.abs(clientX - pressed) < CLICK) {
        this.look({ lng, lat });
      }
    };
    return node;
  }

  private readonly lay = (): void => {
    const { map } = this.view;
    const { clientWidth, clientHeight } = map.getContainer();
    const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = this.inset;
    const under = offsetTop + offsetHeight;
    const frame = map.getContainer().getBoundingClientRect();
    const taken: Box[] = this.people.boxes.map(({ left, right, top, bottom }) => ({
      left: left - frame.left,
      right: right - frame.left,
      top: top - frame.top,
      bottom: bottom - frame.top
    }));

    const hang = (sign: Sign, x: number, y: number, side = 0): void => {
      const { node } = sign;
      sign.width ||= node.offsetWidth;
      const width = sign.width + Math.abs(side) * ARROW;
      node.style.visibility = 'hidden';
      node.classList.toggle('jp-mod-left', side < 0);
      node.classList.toggle('jp-mod-right', side > 0);
      const tops = LEVELS.map(level => y - POST - level * LEVEL);
      if (y > under) {
        tops.push(under);
      }
      for (const [i, top] of tops.entries()) {
        const bottom = top + LEVEL;
        const first = MARGIN + (bottom > offsetTop && top < under ? offsetLeft + offsetWidth : 0);
        const left = Math.max(first, Math.min(clientWidth - width - MARGIN, x - width / 2));
        const right = left + width + MARGIN;
        const isFree = taken.every(other =>
          other.right <= left || other.left >= right || other.bottom <= top || other.top >= bottom
        );
        if (isFree && top >= HIGHEST && (side || x > left)) {
          taken.push({ left, right, top, bottom });
          node.style.visibility = 'visible';
          node.style.zIndex = `${-i}`;
          node.style.translate = `${left}px ${top}px`;
          node.style.setProperty('--jp-Jupytour-foot', `${x - left}px`);
          node.style.setProperty('--jp-Jupytour-post', `${y - bottom}px`);
          return;
        }
      }
    };

    const beside: Sign[] = [];
    for (const sign of this.signs) {
      const { x, y, shown } = this.view.onScreen(sign.stop);
      if (shown && x > 0 && x < clientWidth) {
        hang(sign, x, Math.max(HIGHEST + LEVEL + POST, y));
      } else {
        sign.node.style.visibility = 'hidden';
        beside.push(sign);
      }
    }
    for (const side of [-1, 1]) {
      const first = beside.find(({ bearing }) => {
        const turn = ((bearing - map.getBearing() + 540) % 360) - 180;
        return turn * side > 0;
      });
      if (first) {
        hang(first, side < 0 ? 0 : clientWidth, clientHeight * BESIDE, side);
      }
    }
  };
}
