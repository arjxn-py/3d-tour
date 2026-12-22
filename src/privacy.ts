import type { IJupyterGISModel } from '@jupytergis/schema';
import { JSONExt, type ReadonlyPartialJSONValue } from '@lumino/coreutils';

const VIEW = ['latitude', 'longitude', 'zoom', 'bearing', 'pitch', 'extent'];

// JupyterGIS shares the pointer and the view with everyone, which would give away people out of sight.
export function hidePosition(model: IJupyterGISModel): () => void {
  const setOptions = model.setOptions.bind(model);
  model.setUserToFollow(undefined);
  model.syncPointer(undefined);
  model.syncViewport(undefined);
  const hidden: Partial<IJupyterGISModel> = {
    syncPointer: () => undefined,
    syncViewport: () => undefined,
    setOptions: options => {
      const current: Record<string, unknown> = { ...model.getOptions() };
      const changes = Object.entries(options).filter(
        ([key, value]) =>
          !VIEW.includes(key) &&
          !JSONExt.deepEqual(
            value as ReadonlyPartialJSONValue,
            current[key] as ReadonlyPartialJSONValue
          )
      );
      if (changes.length) {
        setOptions(Object.fromEntries(changes));
      }
    }
  };
  Object.assign(model, hidden);
  return () => Object.keys(hidden).forEach(key => Reflect.deleteProperty(model, key));
}
