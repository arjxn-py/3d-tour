import { element } from './pin';

export interface TrayEvents {
  look(): void;
  tour(): void;
}

const TEMPLATE = `
  <div class="jp-3DTour-where">
    <h2 class="jp-3DTour-place">Loading…</h2>
    <p class="jp-3DTour-height"></p>
    <p class="jp-3DTour-hint"></p>
  </div>
  <div class="jp-3DTour-choices">
    <button type="button" class="jp-3DTour-look jp-mod-main"></button>
    <button type="button" class="jp-3DTour-tour"></button>
  </div>
`;

export class Tray {
  private readonly node = element('tray');

  constructor(container: HTMLElement, events: TrayEvents) {
    this.node.innerHTML = TEMPLATE;
    this.find('look').onclick = () => events.look();
    this.find('tour').onclick = () => events.tour();
    this.looking = false;
    container.append(this.node);
  }

  set hidden(hidden: boolean) {
    this.node.hidden = hidden;
  }

  set looking(looking: boolean) {
    this.find('look').textContent = looking ? 'Back to the map' : 'Stand here';
    this.find('hint').textContent = looking
      ? 'Drag to turn, scroll to zoom in, walk with the arrow keys or WASD. Esc goes back.'
      : 'Click the map, a peak or a building to stand there.';
  }

  set loading(loading: boolean) {
    this.node.classList.toggle('jp-mod-loading', loading);
  }

  set online(online: boolean) {
    this.node.classList.toggle('jp-mod-offline', !online);
  }

  showPlace(name: string): void {
    this.find('place').textContent = name;
  }

  showHeight(height: number): void {
    const metres = Math.round(height);
    this.find('height').textContent =
      `${Math.abs(metres).toLocaleString('en')} m ${metres < 0 ? 'below' : 'above'} the sea`;
  }

  showTour(stops: number, isPaused: boolean): void {
    this.find('tour').textContent = isPaused ? 'Back to the tour' : 'Take the tour';
    this.find('tour').hidden = !isPaused && stops < 2;
  }

  private find(name: string): HTMLElement {
    return this.node.querySelector<HTMLElement>(`.jp-3DTour-${name}`)!;
  }
}
