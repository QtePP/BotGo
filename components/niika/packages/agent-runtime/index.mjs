/** Optional Cordis provider for the same workbench used by Niika's standalone clients. */
import { createWorkbench } from '../core/index.mjs';

export const name = 'niika-logs';

/**
 * Provide one query-only service per activation. Cordis releases effects in reverse order.
 * @param {{effect: Function, provide: Function}} ctx Host plugin context.
 */
export function apply(ctx) {
  ctx.effect(function* () {
    const workbench = createWorkbench();
    yield () => workbench.dispose();
    yield ctx.provide('niikaLogs', Object.freeze({ query: workbench.query.bind(workbench) }));
  });
}
