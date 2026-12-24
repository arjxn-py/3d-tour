import type { Footing } from './light.worker';
import { element } from './pin';
import { EYE, MAX_LIFT } from './terrain';

export interface HeightEvents {
  climb(climb: 'street' | 'roof'): void;
  raise(lift: number, moving: boolean): void;
}

const LOWEST = 30;
const TEMPLATE = `
  <label class="jp-Jupytour-raise" title="Height above the ground">
    <input type="range" min="0" max="1" step="0.01" value="0.3" /><output></output>
  </label>
  <div class="jp-Jupytour-tabs">
    <button type="button" class="jp-Jupytour-street">
      <svg viewBox="0 0 24 24"><path class="jp-icon3" fill="#616161" d="M12 2a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM9.5 8h5a2 2 0 0 1 2 2v5H15v7h-2.4v-6h-1.2v6H9v-7H7.5v-5a2 2 0 0 1 2-2z" /></svg>
      <span></span>
    </button>
    <button type="button" class="jp-Jupytour-roof">
      <svg viewBox="0 0 24 24"><path class="jp-icon3" fill="#616161" d="M12 3 2 12h3v8h5v-6h4v6h5v-8h3z" /></svg>
      <span>Roof</span>
    </button>
    <button type="button" class="jp-Jupytour-drone">
      <svg viewBox="0 0 24 24"><g class="jp-icon3" fill="none" stroke="#616161" stroke-width="2">
        <circle cx="5" cy="6" r="3" /><circle cx="19" cy="6" r="3" /><circle cx="5" cy="18" r="3" /><circle cx="19" cy="18" r="3" />
        <path d="m7 8 3 2.5h4L17 8M7 16l3-2.5h4l3 2.5M10 10.5v3M14 10.5v3" />
      </g></svg>
      <span>Drone</span>
    </button>
  </div>
`;

export class Heights {
  private readonly node = element('heights');
  private readonly slider: HTMLInputElement;

  constructor(container: HTMLElement, events: HeightEvents) {
    this.node.innerHTML = TEMPLATE;
    this.node.hidden = true;
    this.slider = this.node.querySelector('input')!;
    const raise = (moving: boolean) => {
      const lift = Math.round((LOWEST * (MAX_LIFT / LOWEST) ** this.slider.valueAsNumber) / 10) * 10;
      this.node.querySelector('output')!.textContent = this.slider.ariaValueText = `${lift.toLocaleString('en')} m`;
      events.raise(lift, moving);
    };
    this.slider.oninput = () => raise(true);
    this.slider.onchange = () => raise(false);
    this.find('drone').onclick = () => {
      this.mark('drone');
      raise(false);
    };
    for (const climb of ['street', 'roof'] as const) {
      this.find(climb).onclick = () => {
        this.mark(climb);
        events.climb(climb);
      };
    }
    this.find('tabs').onmousedown = event => event.preventDefault();
    container.append(this.node);
  }

  show({ roof, hasRoof }: Footing, lift: number): void {
    this.node.hidden = false;
    this.mark(lift > EYE ? 'drone' : roof > 0 ? 'roof' : 'street');
    this.find('roof').hidden = !hasRoof;
    this.find('street').querySelector('span')!.textContent = hasRoof ? 'Street' : 'Ground';
  }

  private mark(current: string): void {
    for (const name of ['street', 'roof', 'drone']) {
      this.find(name).ariaPressed = `${name === current}`;
    }
    if (current !== 'drone' && this.slider === document.activeElement) {
      this.find(current).focus();
    }
    this.find('raise').hidden = current !== 'drone';
  }

  private find(name: string): HTMLElement {
    return this.node.querySelector<HTMLElement>(`.jp-Jupytour-${name}`)!;
  }
}
