import { EYE, MAX_LIFT } from './terrain';

export interface PanelEvents {
  raise(lift: number, moving: boolean): void;
}

const TEMPLATE = `
  <div class="jp-3DTour-scroll">
    <label class="jp-3DTour-raise">
      Height above the ground <output class="jp-3DTour-lift">${EYE} m</output>
      <input class="jp-3DTour-slider" type="range" min="${EYE}" max="${MAX_LIFT}" step="10" value="${EYE}" />
    </label>
  </div>
`;

export class Panel {
  readonly element = document.createElement('div');

  constructor(events: PanelEvents) {
    this.element.className = 'jp-3DTour-panel';
    this.element.innerHTML = TEMPLATE;

    const slider = this.element.querySelector('input')!;
    const raise = (moving: boolean) => {
      this.element.querySelector('output')!.textContent = `${slider.valueAsNumber.toLocaleString('en')} m`;
      events.raise(slider.valueAsNumber, moving);
    };
    slider.oninput = () => raise(true);
    slider.onchange = () => raise(false);
  }
}
