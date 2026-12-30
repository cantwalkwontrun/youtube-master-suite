import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { coverageHelpers } from '../sources/runtime/mutation-coverage.mjs';

function harness() {
  const tasks = [], counts = { installed: 0, drains: 0 }, records = [];
  const context = {
    NativeMutationObserver: class {
      constructor() { counts.installed++; }
      observe() {}
      takeRecords() { counts.drains++; return records.splice(0); }
      disconnect() {}
    },
    activeModuleId: 'fixture', performanceMonitor: { batch() {} }, DIAGNOSTICS: { enabled: false },
    batchDepth: 0, mutationRefreshPending: false, nativeMutationObserver: null,
    nativeMutationCoverage: null, nativeLogicalObserverStates: new Map(), sharedMutationObservers: new Set(),
    preservedMutationBatches: [], preservedMutationFlushPending: false, RUNTIME_ERRORS_ATTRIBUTE: 'data-errors',
    queueMicrotask: task => tasks.push(task),
  };
  const source = readFileSync(new URL('../sources/runtime/mutation-broker.js', import.meta.url), 'utf8');
  const Observer = vm.runInNewContext([...coverageHelpers, source, 'SharedMutationObserver'].join('\n'), context);
  return { Observer, counts, records, flush() { while (tasks.length) tasks.shift()(); } };
}

test('equivalent observation keeps queued records and avoids rebuilding the observer snapshot', () => {
  const {Observer, counts, records, flush} = harness();
  const node = {}, received = [];
  const observer = new Observer(list => received.push(...list));
  observer.observe(node, {attributeFilter:['style','hidden']});
  records.push({type:'attributes', attributeName:'hidden', target:node});
  observer.observe(node, {attributes:true, attributeFilter:['hidden','style']});
  assert.equal(counts.drains, 0);
  assert.throws(() => observer.observe(node, {attributes:false, attributeFilter:[]}), /attribute/i);
  observer.observe(node, {childList:true});
  flush();
  assert.equal(received.length, 1);
});

test('disconnect drops recipients immediately and batches shrinking native coverage', () => {
  const {Observer, counts, records, flush} = harness();
  const nodes = [{},{},{}], received = [];
  const observers = nodes.map((node, i) => {
    const o = new Observer(() => received.push(i));
    o.observe(node, {childList:true});
    return o;
  });
  const initial = counts.installed;
  records.push(...nodes.map(target => ({type:'childList', target})));
  observers[0].disconnect();
  observers[1].disconnect();
  flush();
  assert.deepEqual(received, [2]);
  assert.equal(counts.installed - initial, 1);
  records.push({type:'childList',target:nodes[2]});
  observers[2].disconnect();
  observers[2].observe(nodes[2], {childList:true});
  flush();
  assert.deepEqual(received, [2]);
});
