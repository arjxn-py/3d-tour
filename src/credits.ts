import { Sanitizer } from '@jupyterlab/apputils';
import type { Map as MapLibre } from 'maplibre-gl';

import { element } from './pin';

const sanitizer = new Sanitizer();

export function showCredits(container: HTMLElement, map: MapLibre): () => void {
  const node = element('credits');
  container.append(node);
  const write = () => {
    const { layers, terrain } = map.getStyle();
    const shown = layers.flatMap(layer =>
      'source' in layer && layer.layout?.visibility !== 'none' ? [layer.source] : []
    );
    const credits = [...shown, terrain?.source].flatMap(id => {
      const { attribution } = (id && map.getSource(id)) || {};
      return attribution ? [sanitizer.sanitize(attribution)] : [];
    });
    node.innerHTML = [...new Set(credits)].join(' | ');
  };
  const listeners = [
    map.on('styledata', write),
    map.on('sourcedata', event => {
      if (event.sourceDataType === 'metadata') {
        write();
      }
    })
  ];
  write();
  return () => {
    listeners.forEach(listener => listener.unsubscribe());
    node.remove();
  };
}
