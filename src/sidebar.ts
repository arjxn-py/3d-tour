import type { IJupyterGISModel, IJupyterGISTracker } from '@jupytergis/schema';
import type { JupyterFrontEnd } from '@jupyterlab/application';
import { LabIcon } from '@jupyterlab/ui-components';
import { Widget } from '@lumino/widgets';

import type { Panel } from './panel';

export const icon = new LabIcon({
  name: 'jupytergis-line-of-sight:icon',
  svgstr: `<svg xmlns="http://www.w3.org/2000/svg" width="16" viewBox="0 0 24 24">
    <g class="jp-icon3" fill="#616161">
      <circle cx="18.5" cy="5.5" r="2.5" />
      <path d="M1 20 8.5 7l4.2 7.2L15 11l8 9z" />
    </g>
  </svg>`
});

export class Sidebar extends Widget {
  private readonly panels = new Map<IJupyterGISModel, Panel>();
  private readonly shell: JupyterFrontEnd.IShell;
  private readonly tracker: IJupyterGISTracker;

  constructor(shell: JupyterFrontEnd.IShell, tracker: IJupyterGISTracker) {
    super();
    this.shell = shell;
    this.tracker = tracker;
    this.id = 'jp-line-of-sight';
    this.addClass('jp-LineOfSight-sidebar');
    this.title.icon = icon;
    this.title.caption = 'Line of sight';
    tracker.currentChanged.connect(this.showCurrent, this);
  }

  add(model: IJupyterGISModel, panel: Panel): void {
    this.panels.set(model, panel);
    this.node.append(panel.element);
    this.showCurrent();
    if (!this.isAttached) {
      this.shell.add(this, 'left', { rank: 900 });
    }
    this.shell.activateById(this.id);
  }

  remove(model: IJupyterGISModel): void {
    this.panels.get(model)?.element.remove();
    this.panels.delete(model);
    if (!this.panels.size) {
      this.parent = null;
    }
  }

  private showCurrent(): void {
    const current = this.tracker.currentWidget?.model;
    if (current && this.panels.has(current)) {
      this.panels.forEach((panel, model) => (panel.element.hidden = model !== current));
    }
  }
}
