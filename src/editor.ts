import { Dialog, showDialog } from '@jupyterlab/apputils';
import { Widget } from '@lumino/widgets';

import type { Stop } from './highlights';

const MAX_TEXT = 600;
const TEMPLATE = `
  <label>Name <input class="jp-LineOfSight-editName jp-mod-styled" maxlength="80" /></label>
  <label>What should visitors know? <textarea class="jp-LineOfSight-editText jp-mod-styled" rows="4" maxlength="${MAX_TEXT}"></textarea></label>
  <label>Stop number <select class="jp-LineOfSight-editPosition jp-mod-styled"></select></label>
`;

interface Edit {
  name: string;
  text?: string;
  position: number;
}

class Editor extends Widget implements Dialog.IBodyWidget<Edit> {
  constructor({ name, text = '' }: Pick<Stop, 'name' | 'text'>, position: number, count: number) {
    super();
    this.addClass('jp-LineOfSight-editor');
    this.node.innerHTML = TEMPLATE;
    this.find<HTMLInputElement>('editName').value = name;
    this.find<HTMLTextAreaElement>('editText').value = text;
    const positions = this.find<HTMLSelectElement>('editPosition');
    positions.append(...Array.from({ length: count }, (_, i) => new Option(`${i + 1}`)));
    positions.selectedIndex = position;
  }

  getValue(): Edit {
    return {
      name: this.find<HTMLInputElement>('editName').value.trim(),
      text: this.find<HTMLTextAreaElement>('editText').value.trim() || undefined,
      position: this.find<HTMLSelectElement>('editPosition').selectedIndex
    };
  }

  private find<T extends HTMLElement>(name: string): T {
    return this.node.querySelector<T>(`.jp-LineOfSight-${name}`)!;
  }
}

export async function edit(title: string, stop: Stop, position: number, count: number): Promise<Edit | undefined> {
  const { button, value } = await showDialog({
    title,
    body: new Editor(stop, position, count),
    buttons: [Dialog.cancelButton(), Dialog.okButton({ label: 'Save' })],
    focusNodeSelector: '.jp-LineOfSight-editName'
  });
  return button.accept && value?.name ? value : undefined;
}
