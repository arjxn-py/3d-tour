import type { Place } from './terrain';
import type { Spot, View } from './view';

export function element(className: string, text = ''): HTMLElement {
  const node = document.createElement('div');
  node.className = className
    .split(' ')
    .map(name => `jp-LineOfSight-${name}`)
    .join(' ');
  node.textContent = text;
  return node;
}

export function sync<T extends Place & { id: string }>(
  pins: Map<string, Pin>,
  items: T[],
  build: (item: T) => Pin
): void {
  const ids = new Set(items.map(item => item.id));
  for (const [id, pin] of pins) {
    if (!ids.has(id)) {
      pin.remove();
      pins.delete(id);
    }
  }
  for (const item of items) {
    const pin = pins.get(item.id);
    if (pin) {
      pin.moveTo(item);
    } else {
      pins.set(item.id, build(item));
    }
  }
}

export class Pin {
  readonly element: HTMLElement;
  place: Spot;
  private readonly view: View;
  private readonly behind: (place: Place) => boolean;

  constructor(view: View, element: HTMLElement, place: Spot, behind: (place: Place) => boolean) {
    this.view = view;
    this.element = element;
    this.place = place;
    this.behind = behind;
    element.classList.add('jp-LineOfSight-pin');
    element.addEventListener('mousedown', event => event.stopPropagation());
    element.addEventListener('touchstart', event => event.stopPropagation());
    element.addEventListener('click', event => event.stopPropagation());
    view.map.getCanvasContainer().append(element);
    view.map.on('render', this.update);
    this.update();
  }

  moveTo(place: Spot): void {
    this.place = place;
    this.update();
  }

  remove(): void {
    this.view.map.off('render', this.update);
    this.element.remove();
  }

  onDrag(events: { start(): void; move(place: Place): void; end(place: Place): void }): void {
    const { element, view: { map } } = this;
    element.addEventListener('pointerdown', down => {
      const grabbed = map.project(this.place);
      element.setPointerCapture(down.pointerId);
      events.start();
      const move = (event: PointerEvent) => {
        const { lng, lat } = map
          .unproject([
            grabbed.x + event.clientX - down.clientX,
            grabbed.y + event.clientY - down.clientY
          ])
          .wrap();
        this.moveTo({ ...this.place, lng, lat });
        events.move({ lng, lat });
      };
      element.addEventListener('pointermove', move);
      element.addEventListener(
        'lostpointercapture',
        () => {
          element.removeEventListener('pointermove', move);
          const { lng, lat } = this.place;
          events.end({ lng, lat });
        },
        { once: true }
      );
    });
  }

  private readonly update = (): void => {
    const { x, y, shown } = this.view.onScreen(this.place);
    this.element.style.translate = `${x}px ${y}px`;
    this.element.hidden = !shown || this.behind(this.place);
    const stem = this.element.querySelector<HTMLElement>('.jp-LineOfSight-stem');
    if (stem) {
      const foot = this.view.onScreen({ ...this.place, lift: 0 });
      stem.style.height = `${Math.hypot(foot.x - x, foot.y - y)}px`;
      stem.style.rotate = `${Math.atan2(x - foot.x, foot.y - y)}rad`;
    }
  };
}
