import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

import { mutationMatchesRegistrations as matches, mergeMutationOptions, buildMutationCoverage } from '../sources/runtime/mutation-coverage.mjs';
const source = readFileSync(new URL('../youtube-master-suite.user.js', import.meta.url), 'utf8');

function tree() {
  let containsCalls = 0;
  const root = { contains(node) { containsCalls++; return node === child; } };
  const child = { contains() { containsCalls++; return false; } };
  const unrelated = {};
  return { root, child, unrelated, calls: () => containsCalls };
}

for (const [name, options, mutation] of [
  ['unrequested child-list records', { attributes: true, subtree: true }, { type: 'childList' }],
  ['unrequested character-data records', { childList: true, subtree: true }, { type: 'characterData' }],
  ['unrequested attribute records', { childList: true, subtree: true }, { type: 'attributes', attributeName: 'class' }],
  ['filtered attribute names', { attributes: true, attributeFilter: ['selected'], subtree: true }, { type: 'attributes', attributeName: 'class' }],
  ['empty attribute filters', { attributes: true, attributeFilter: [], subtree: true }, { type: 'attributes', attributeName: 'class' }],
]) test(`shared mutation routing rejects ${name} before DOM containment checks`, () => {
  const t = tree();
  const registrations = new Map([[t.root, options]]);
  for (let i = 0; i < 1000; i++) {
    assert.equal(matches(registrations, { ...mutation, target: t.child }, 'runtime-errors'), false);
  }
  assert.equal(t.calls(), 0);
});

test('unrelated player activity does not visit every row of a long queue', () => {
  let inspected = 0;
  class CountedRegistrations extends Map {
    *[Symbol.iterator]() {
      for (const entry of super[Symbol.iterator]()) { inspected++; yield entry; }
    }
    get(target) { inspected++; return super.get(target); }
  }
  const registrations = new CountedRegistrations();
  for (let i = 0; i < 500; i++) registrations.set({}, { attributes: true });
  const controls = { parentNode: {} };
  const child = { parentNode: controls };
  assert.equal(matches(registrations, { type: 'attributes', attributeName: 'class', target: child }), false);
  assert.ok(inspected <= 4, 'lookups must be bounded by the target ancestry');
});

test('large observation sets respect the live tree, exact targets, attribute filters and shadow boundaries', () => {
  const root = { contains(node) { for (; node; node = node.parentNode) if (node === this) return true; return false; } };
  const row = { parentNode: root }, label = { parentNode: row };
  const registrations = new Map(Array.from({ length: 32 }, () => [{}, { childList: true }]));
  registrations.set(root, { attributes: true, subtree: true, attributeFilter: ['selected'] });
  registrations.set(row, { childList: true });
  const attributes = (target, attributeName) => matches(registrations, { type: 'attributes', target, attributeName }, 'runtime-errors');
  assert.equal(attributes(label, 'selected'), true);
  assert.equal(attributes(label, 'class'), false);
  assert.equal(matches(registrations, { type: 'childList', target: row }), true);
  assert.equal(matches(registrations, { type: 'childList', target: label }), false);
  const shadowRoot = { host: root, contains: root.contains };
  row.parentNode = shadowRoot;
  assert.equal(attributes(label, 'selected'), false);
  registrations.set(shadowRoot, { characterData: true, subtree: true });
  assert.equal(matches(registrations, { type: 'characterData', target: label }), true);
  row.parentNode = null;
  assert.equal(matches(registrations, { type: 'characterData', target: label }), false);
});

test('eligible subtree records still check their live DOM containment', () => {
  const t = tree();
  const registrations = new Map([[t.root, { childList: true, subtree: true }]]);
  assert.equal(matches(registrations, { type: 'childList', target: t.child }, 'runtime-errors'), true);
  assert.equal(matches(registrations, { type: 'childList', target: t.unrelated }, 'runtime-errors'), false);
  assert.equal(t.calls(), 2);
});

test('exact-target and non-subtree registrations do not need containment calls', () => {
  const t = tree();
  const registrations = new Map([[t.root, { childList: true, subtree: false }]]);
  assert.equal(matches(registrations, { type: 'childList', target: t.root }, 'runtime-errors'), true);
  assert.equal(matches(registrations, { type: 'childList', target: t.child }, 'runtime-errors'), false);
  assert.equal(t.calls(), 0);
});

test('ignored runtime-error attributes remain invisible to all logical observers', () => {
  const t = tree();
  const registrations = new Map([[t.root, { attributes: true, subtree: true }]]);
  assert.equal(matches(registrations, { type: 'attributes', attributeName: 'runtime-errors', target: t.child }, 'runtime-errors'), false);
  assert.equal(t.calls(), 0);
});

test('registration and mutation combinations retain the existing matching semantics', () => {
  const t = tree();
  for (let flags = 0; flags < 16; flags++) {
    for (const filter of [undefined, [], ['class'], ['class', 'style']]) {
      const options = { childList: Boolean(flags & 1), characterData: Boolean(flags & 2),
        attributes: Boolean(flags & 4), subtree: Boolean(flags & 8), attributeFilter: filter };
      const registrations = new Map([[t.root, options]]);
      for (const target of [t.root, t.child, t.unrelated]) {
        for (const type of ['childList', 'characterData', 'attributes', 'unknown']) {
          for (const attributeName of ['class', 'style', 'runtime-errors']) {
            const inScope = target === t.root || (options.subtree && target === t.child);
            const expected = attributeName !== 'runtime-errors' || type !== 'attributes'
              ? Boolean(inScope && ((type === 'childList' && options.childList) ||
                (type === 'characterData' && options.characterData) ||
                (type === 'attributes' && options.attributes && (!filter || filter.includes(attributeName)))))
              : false;
            assert.equal(matches(registrations, { type, target, attributeName }, 'runtime-errors'), expected);
          }
        }
      }
    }
  }
});

test('a filtered registration does not prevent another registration receiving its record', () => {
  const t = tree();
  const registrations = new Map([
    [t.root, { attributes: true, attributeFilter: ['class'], subtree: true }],
    [t.child, { characterData: true, subtree: true }],
  ]);
  assert.equal(matches(registrations, { type: 'characterData', target: t.child }, 'runtime-errors'), true);
  assert.equal(t.calls(), 0);
});

function broker(registrations, diagnostics=false) {
  const events=[], measurements=[], tasks=[];
  let tick=0;
  const states = new Map();
  const context={ mutationMatchesRegistrations:matches, nativeLogicalObserverStates:states,
    RUNTIME_ERRORS_ATTRIBUTE:'runtime-errors', DIAGNOSTICS:{enabled:diagnostics},
    preservedMutationBatches:[],preservedMutationFlushPending:false,
    queueMicrotask:fn=>tasks.push(fn), performanceMonitor:{batch:()=>null},
    now:()=>++tick, recordDiagnosticMeasurement:(_,name,count,time)=>measurements.push([name,time]) };
  const functions=source.slice(source.indexOf('  function dispatchMutations(mutations)'),source.indexOf('  function requestMutationRefresh()'));
  vm.runInNewContext(functions,context);
  registrations.forEach((entries,id)=>{
    const observer={active:true,generation:1,callback:()=>events.push(id)};
    states.set(id,{observer,generation:1,registrations:entries,types:context.mutationTypes(entries)});
  });
  return {events,measurements,states,tasks,...context};
}

test('drained records retain original recipients after moves and respect disconnects',()=>{
  const a={contains:n=>n.parentNode===a}, b={contains:n=>n.parentNode===b};
  const child={parentNode:a};
  const r=broker([a,b,a].map(root=>new Map([[root,{attributes:true,subtree:true}]])));
  r.preserveNativeMutationRecords([{type:'attributes',target:child}]);
  child.parentNode=b;
  r.states.get(2).observer.generation++;
  assert.deepEqual(r.events,[]);
  r.dispatchMutations([{type:'attributes',target:child}]);
  r.tasks.forEach(fn=>fn());
  assert.deepEqual(r.events,[0,1]);
});

test('mixed removal batches skip incompatible registrations and reuse ancestry',()=>{
  let lookups=0, walks=0;
  class Counted extends Map {get(node){lookups++;return super.get(node);}}
  const root={contains:()=>false};
  let parent=root;
  for(let i=0;i<25;i++) parent={parentNode:parent};
  const target={get parentNode(){walks++;return parent;}};
  const r=broker(Array.from({length:20},()=>new Counted([[root,{childList:true,subtree:true}]])));
  r.dispatchMutations([...Array.from({length:1000},()=>({type:'attributes',target})),
    {type:'childList',target:root,removedNodes:[target]}]);
  assert.equal(r.events.length,20);
  assert.equal(lookups,0);
  assert.equal(walks,0);
});

test('dispatch overhead excludes separately measured filters',()=>{
  const r=broker([new Map([[{}, {attributes:true}]])],true);
  r.dispatchMutations([{type:'childList',target:{}}]);
  assert.deepEqual(r.measurements,[['mutation:filter',1],['mutation:dispatch-overhead',2]]);
});

test('a directly observed detached child does not credit its later parent',()=>{
  const root={contains:()=>true},child={parentNode:root};
  const r=broker([child,root].map(node=>new Map([[node,{attributes:true,subtree:true}]])));
  r.dispatchMutations([{type:'attributes',target:child},{type:'childList',target:root,addedNodes:[child]}]);
  assert.deepEqual(r.events,[0]);
});

test('document root attributes stay local when merged with deep child and attribute requests', () => {
  const root = { ownerDocument:{} };
  const coverage = vm.runInNewContext([mergeMutationOptions, buildMutationCoverage, 'buildMutationCoverage'].join('\n'), {document:{documentElement:root}});
  const onRoot = options => ({registrations:new Map([[root, options]])});
  const direct = onRoot({attributes:true, attributeFilter:['style','hidden']});
  const children = onRoot({subtree:true, childList:true});
  const split = coverage([children, direct]);
  assert.equal(split.root, root);
  assert.equal(split.registrations.get(root).attributes, false);
  assert.deepEqual([...split.rootAttributes.attributeFilter], ['style','hidden']);
  const shared = coverage([children, direct, onRoot({subtree:true, attributes:true, attributeFilter:['hidden']})]);
  assert.deepEqual([...shared.rootAttributes.attributeFilter], ['style']);
  assert.deepEqual([...shared.registrations.get(root).attributeFilter], ['hidden']);
  const all = coverage([direct, onRoot({subtree:true, attributes:true})]);
  assert.equal(all.rootAttributes, undefined);
  assert.equal(all.registrations.get(root).attributeFilter, undefined);
});

test('one thousand sibling insertions reuse the parent path until its owner changes', () => {
  let walks = 0;
  const old = {contains: () => false}, current = {contains: () => true};
  const target = {get parentNode() { walks++; return current; }};
  const r = broker([old, current].map(root => new Map([[root, {childList:true, subtree:true}]])));
  const counts = [];
  for (const [id, state] of r.states) state.observer.callback = records => { counts[id] = records.length; };
  const append = () => ({type:'childList', target, addedNodes:[{}]});
  r.dispatchMutations([
    append(),
    {type:'childList', target:old, removedNodes:[target]},
    {type:'childList', target:current, addedNodes:[target]},
    ...Array.from({length:1000}, append),
  ]);
  assert.deepEqual(counts, [2, 1001]);
  assert.equal(walks, 1);
});
