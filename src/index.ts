import type {} from '@jupytergis/base';
import {
  IJupyterGISDocTracker,
  type IJupyterGISModel,
  type IJupyterGISTracker,
  type IJupyterGISWidget
} from '@jupytergis/schema';
import type { JupyterFrontEnd, JupyterFrontEndPlugin } from '@jupyterlab/application';
import { Notification } from '@jupyterlab/apputils';
import { CommandToolbarButton } from '@jupyterlab/ui-components';
import type { Map as MapLibre } from 'maplibre-gl';

import type { LineOfSight } from './lineOfSight';
import { Sidebar, icon } from './sidebar';

const TOGGLE = 'jupytergis-line-of-sight:toggle';
const PANELS = 'jupytergis:togglePanel';

function mapOf(widget: IJupyterGISWidget): MapLibre | undefined {
  const key = widget.node.querySelector('[data-jgis-map]')?.getAttribute('data-jgis-map');
  return key ? (window.jupytergisMaps[key] as MapLibre) : undefined;
}

const plugin: JupyterFrontEndPlugin<void> = {
  id: 'jupytergis-line-of-sight:plugin',
  description: 'Meet the people you can see across the terrain.',
  autoStart: true,
  requires: [IJupyterGISDocTracker],
  activate: (app: JupyterFrontEnd, tracker: IJupyterGISTracker): void => {
    // JupyterGIS only lists its maps here when this object exists.
    window.jupytergisMaps ??= {};

    const { commands, serviceManager, shell } = app;
    const sidebar = new Sidebar(shell, tracker);
    const running = new Map<IJupyterGISModel, LineOfSight>();
    const refresh = () => commands.notifyCommandChanged(TOGGLE);
    const current = () => tracker.currentWidget?.model;
    const isMapLibre = () => current()?.getOptions().mapAdapter === 'maplibre';

    commands.addCommand(TOGGLE, {
      label: 'Line of Sight',
      icon,
      caption: () =>
        isMapLibre() ? 'Line of Sight' : 'Line of Sight needs the MapLibre renderer',
      isEnabled: isMapLibre,
      isToggleable: true,
      isToggled: () => !!current() && running.has(current()!),
      execute: async () => {
        const { LineOfSight } = await import('./lineOfSight');
        const widget = tracker.currentWidget;
        if (!widget) {
          return;
        }
        const { model } = widget;
        const lineOfSight = running.get(model);
        if (lineOfSight) {
          lineOfSight.stop();
          return;
        }
        const map = mapOf(widget);
        if (!map) {
          Notification.info('The map is still loading. Try again in a moment.');
          return;
        }
        const started = new LineOfSight({
          map,
          model,
          path: serviceManager.contents.localPath(model.filePath),
          serverSettings: serviceManager.serverSettings,
          stopped: () => {
            running.delete(model);
            sidebar.remove(model);
            refresh();
            commands.notifyCommandChanged(PANELS);
          }
        });
        running.set(model, started);
        sidebar.add(model, started.panel);
        refresh();
        commands.notifyCommandChanged(PANELS);
      }
    });

    tracker.currentChanged.connect(refresh);
    tracker.widgetAdded.connect((_, widget) => {
      widget.model.sharedOptionsChanged.connect(refresh);
      const button = new CommandToolbarButton({ commands, id: TOGGLE, label: '' });
      widget.toolbar.insertBefore('separator2', 'lineOfSight', button);
    });
  }
};

export default plugin;
