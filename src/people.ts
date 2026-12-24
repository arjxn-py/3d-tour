import { Pin, element, sync } from './pin';
import type { Person } from './protocol';
import type { Place } from './terrain';
import type { View } from './view';

const FLATTEST = 75;

function light(className: string): HTMLElement {
  const node = element(className);
  const ground = element('ground');
  ground.append(element('cone'));
  node.append(ground, element('stem'));
  return node;
}

function point(pin: Pin, bearing: number): void {
  const cone = pin.element.querySelector<HTMLElement>('.jp-Jupytour-cone')!;
  const turned = parseFloat(cone.style.rotate) || 0;
  cone.style.rotate = `${turned + ((((bearing - turned) % 360) + 540) % 360) - 180}deg`;
}

export class People {
  readonly me: Pin;
  private readonly view: View;
  private readonly behind: (place: Place) => boolean;
  private readonly others = new Map<string, Pin>();
  private readonly rendering: { unsubscribe(): void };

  constructor(view: View, place: Place, bearing: number, behind: (place: Place) => boolean) {
    this.view = view;
    this.behind = behind;
    this.me = new Pin(view, light('light me'), place, behind);
    this.face(bearing);
    this.rendering = view.map.on('render', this.layCones);
    this.layCones();
  }

  dispose(): void {
    this.rendering.unsubscribe();
    [this.me, ...this.others.values()].forEach(pin => pin.remove());
  }

  get tilt(): number {
    return Math.min(FLATTEST, this.view.map.getPitch());
  }

  get boxes(): DOMRect[] {
    return [...this.others.values()]
      .flatMap(({ element }) => [element, ...element.querySelectorAll('.jp-Jupytour-tag, .jp-Jupytour-bubble')])
      .map(node => node.getBoundingClientRect());
  }

  find(id: string): Pin | undefined {
    return this.others.get(id);
  }

  face(bearing: number): void {
    point(this.me, bearing);
  }

  show(people: Person[]): void {
    sync(this.others, people, person => {
      const node = light('light');
      node.append(element('tag'));
      return new Pin(this.view, node, person, this.behind);
    });
    for (const person of people) {
      const pin = this.others.get(person.id)!;
      pin.element.querySelector('.jp-Jupytour-tag')!.textContent = person.name;
      point(pin, person.bearing);
    }
  }

  private readonly layCones = (): void => {
    const { style } = this.view.map.getCanvasContainer();
    style.setProperty('--jp-Jupytour-tilt', `${this.tilt}deg`);
    for (const { element, place } of [this.me, ...this.others.values()]) {
      const north = this.view.north(place, this.tilt);
      element.style.setProperty('--jp-Jupytour-north', `${north}deg`);
    }
  };
}
