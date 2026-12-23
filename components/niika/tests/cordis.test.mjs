import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as plugin from '../packages/agent-runtime/index.mjs';
import { createWorkbench } from '../packages/core/index.mjs';

const sample = [
  '09-03 10:15:00.000 42 51 I A0001/Demo: started',
  '09-03 10:15:00.001 42 51 E A0001/Demo: retry',
].join('\n');

// Only the two synchronous registration APIs used by this provider are simulated.
function mount(services = new Map()) {
  const cleanup = [];
  function unload() {
    while (cleanup.length) cleanup.pop()();
  }
  plugin.apply(Object.freeze({
    effect(register) {
      try {
        for (const dispose of register()) cleanup.push(dispose);
      } catch (error) {
        unload();
        throw error;
      }
    },
    provide(key, service) {
      if (services.has(key)) throw new Error('Duplicate service');
      services.set(key, service);
      return () => services.delete(key);
    },
  }));
  return { services, unload };
}

test('the only service delegates read-only synthetic queries to the workbench', t => {
  const { services, unload } = mount();
  t.after(unload);
  assert.deepEqual([...services.keys()], ['niikaLogs']);
  const logs = services.get('niikaLogs');
  assert.deepEqual(Object.keys(logs), ['query']);
  assert.ok(Object.isFrozen(logs));
  const filters = Object.freeze({ levels: Object.freeze(['E']), text: 'retry' });
  const direct = createWorkbench();
  t.after(() => direct.dispose());
  const result = logs.query(sample, filters);
  assert.deepEqual(result, direct.query(sample, filters));
  assert.deepEqual([result.total, result.matched, result.records[0].line], [2, 1, 2]);
  assert.throws(() => { result.records[0].message = 'changed'; }, TypeError);
  assert.equal(logs.query(sample).matched, 2);
  assert.throws(() => logs.query(sample, { invalid: true }), TypeError);
  assert.throws(() => logs.query(null), TypeError);
});

test('unload revokes old handles and only affects the owning activation', t => {
  const first = mount();
  const other = mount();
  t.after(other.unload);
  const stale = first.services.get('niikaLogs');
  assert.throws(() => mount(first.services), /Duplicate service/);
  assert.equal(first.services.get('niikaLogs'), stale);
  assert.equal(stale.query(sample).total, 2);
  first.unload();
  assert.equal(first.services.size, 0);
  assert.throws(() => stale.query(sample), /已关闭/);
  assert.equal(other.services.get('niikaLogs').query(sample).total, 2);
  const fresh = mount(first.services);
  t.after(fresh.unload);
  assert.equal(fresh.services.get('niikaLogs').query(sample).total, 2);
  assert.throws(() => stale.query(sample), /已关闭/);
});
