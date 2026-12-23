import { parseLog, filterLogs } from './engine.mjs';

/** A text-only provider. The host owns all I/O, lifetime and UI. */
export const hilog = Object.freeze({
  id: 'hilog',
  sdk: '1.0.0',
  version: '0.1.0',
  service: 'logs.read',
  open() {
    return Object.freeze({ parse: parseLog, select: filterLogs });
  }
});
