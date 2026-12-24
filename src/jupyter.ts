import type { IJupyterGISWidget } from '@jupytergis/schema';
import type { ILabShell, JupyterFrontEnd } from '@jupyterlab/application';
import type { IStateDB } from '@jupyterlab/statedb';
import type { Widget } from '@lumino/widgets';

type Side = { command: string; args?: { side: string } };

const SIDES: Side[] = [
  { command: 'application:toggle-side-tabbar', args: { side: 'left' } },
  { command: 'application:toggle-side-tabbar', args: { side: 'right' } },
  { command: 'application:toggle-left-area' },
  { command: 'application:toggle-right-area' },
  { command: 'application:toggle-down-area' }
];
const BARS = ['top', 'menu', 'bottom'] as const;
const OPEN_SIDES = 'jupytour:open-sides';

export class Jupyter {
  private readonly commands: JupyterFrontEnd['commands'];
  private readonly shell: ILabShell;
  private readonly state: IStateDB;
  private readonly toggled: (isHidden: boolean) => void;
  readonly ready: Promise<void>;
  private widget: IJupyterGISWidget | null = null;
  private mode: ILabShell['mode'];
  private bars: Widget[] = [];
  private sides: Side[] = [];

  constructor(
    commands: JupyterFrontEnd['commands'],
    shell: ILabShell,
    state: IStateDB,
    toggled: (isHidden: boolean) => void
  ) {
    this.commands = commands;
    this.shell = shell;
    this.state = state;
    this.toggled = toggled;
    this.mode = shell.mode;
    const leave = () => {
      if (this.widget && this.widget !== shell.currentWidget) {
        this.show();
      }
    };
    shell.currentChanged.connect(() => requestAnimationFrame(leave));
    this.ready = this.repair();
  }

  get isHidden(): boolean {
    return !!this.widget;
  }

  hide(widget: IJupyterGISWidget): void {
    this.show();
    const { commands, shell } = this;
    // The mode also goes into the address, where a reload or a shared link would keep it.
    const address = window.location.href;
    this.mode = shell.mode;
    shell.mode = 'single-document';
    window.history.replaceState(null, '', address);

    widget.toolbar.hide();
    this.bars = BARS.flatMap(area => [...shell.widgets(area)].map(({ parent }) => parent!)).filter(
      ({ isVisible }) => isVisible
    );
    this.bars.forEach(bar => bar.hide());
    this.sides = SIDES.filter(({ command, args }) => commands.isToggled(command, args));
    this.sides.forEach(({ command, args }) => void commands.execute(command, args));
    void this.state.save(OPEN_SIDES, this.sides);
    this.widget = widget;
    this.toggled(true);
  }

  show(): void {
    const { widget } = this;
    if (!widget) {
      return;
    }
    this.widget = null;
    if (!widget.content.isDisposed) {
      widget.toolbar.show();
    }
    this.bars.forEach(bar => bar.show());
    this.shell.mode = this.mode;
    this.open(this.sides);
    this.toggled(false);
  }

  // JupyterLab saves the hidden sides too, so a page that was closed like that would open like that.
  private async repair(): Promise<void> {
    const [sides] = await Promise.all([this.state.fetch(OPEN_SIDES), this.shell.restored]);
    if (sides) {
      this.open(sides as Side[]);
    }
  }

  private open(sides: Side[]): void {
    const { commands } = this;
    sides
      .filter(({ command, args }) => !commands.isToggled(command, args))
      .forEach(({ command, args }) => void commands.execute(command, args));
    void this.state.remove(OPEN_SIDES);
  }
}
