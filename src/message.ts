import { element } from './pin';

const SHOWN = 8000;

export class Message {
  private readonly node = element('message');
  private timer = 0;

  constructor(container: HTMLElement) {
    this.node.role = 'status';
    container.append(this.node);
  }

  show(text: string, undo?: () => void): void {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.hide(), SHOWN);
    this.node.textContent = text;
    if (undo) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Undo';
      button.onclick = () => {
        this.hide();
        undo();
      };
      this.node.append(button);
    }
  }

  private hide(): void {
    this.node.replaceChildren();
  }
}
