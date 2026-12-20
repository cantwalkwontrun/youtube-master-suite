import assert from 'node:assert/strict';
import test from 'node:test';
import { createSettingsWriteGuard } from '../sources/settings-write-guard.mjs';

for (const key of ['yt-master-suite.settings-write.v1', 'yt-master-suite.channel-filters-write.v1']) test(`the ${key} guard rejects a stale tab even when a receipt arrives ahead of its record`, async () => {
  const coordination = new Map(), backend = new Map([['settings', 'before']]);
  const storage = {
    getItem: name => coordination.get(name) ?? null,
    setItem: (name, value) => coordination.set(name, value),
    removeItem: name => coordination.delete(name),
  };
  let revision = 0;
  const locks = { request: async (name, options, callback) => callback() };
  function tab() {
    const cache = new Map(backend);
    const guard = createSettingsWriteGuard({ key, locks, getCoordinationStorage: () => storage,
      getValue: (name, fallback) => cache.get(name) ?? fallback,
      setValue: (name, value) => { cache.set(name, value); backend.set(name, value); },
      getMainRecord: () => cache.get('settings'), newRevision: () => 'revision-' + ++revision,
    });
    const write = value => guard(() => {
      cache.set('settings', value); backend.set('settings', value);
      return { ok: true };
    });
    return { cache, write };
  }
  const first = tab(), second = tab();
  assert.equal((await first.write('first edit')).ok, true);
  assert.equal((await second.write('stale second edit')).conflict, true);
  second.cache.set(key, backend.get(key));
  assert.equal((await second.write('stale second edit')).conflict, true);
  assert.equal(backend.get('settings'), 'first edit');
  assert.equal(coordination.get(key), 'revision-1');
  second.cache.set('settings', backend.get('settings'));
  assert.equal((await second.write('merged second edit')).ok, true);
  assert.equal(backend.get('settings'), 'merged second edit');
  coordination.clear();
  assert.equal((await first.write('stale after clearing site data')).conflict, true);
  const reopened = tab();
  assert.equal((await reopened.write('edit after reopening')).ok, true);
  assert.equal(backend.get('settings'), 'edit after reopening');
});

test('a full restore holds the settings lock while waiting for the channel lock before either record is inspected', async () => {
  const publicValues = new Map(), privateValues = new Map(), held = new Set(), read = [];
  let releaseChannels, revision = 0, main = 'main before', channels = 'channels before';
  const blocked = new Promise(resolve => { releaseChannels = resolve; });
  const locks = { request: async (key, options, callback) => {
    if (key === 'channels') await blocked;
    held.add(key);
    try { return await callback(); } finally { held.delete(key); }
  } };
  const coordination = { getItem: key => publicValues.get(key) ?? null,
    setItem: (key, value) => publicValues.set(key, value), removeItem: key => publicValues.delete(key) };
  const guard = (key, getMainRecord) => createSettingsWriteGuard({ key, locks, getMainRecord,
    getCoordinationStorage: () => coordination,
    getValue: (key, fallback) => privateValues.get(key) ?? fallback,
    setValue: (key, value) => privateValues.set(key, value), newRevision: () => `revision-${++revision}` });
  const writeMain = guard('main', () => { read.push('main'); return main; });
  const writeChannels = guard('channels', () => { read.push('channels'); return channels; });
  const pending = writeMain(() => {
    assert.deepEqual([...held].sort(), ['channels', 'main']);
    main = 'main after'; channels = 'channels after'; return { ok: true };
  }, writeChannels);
  await Promise.resolve();
  assert.deepEqual([...held], ['main']);
  assert.deepEqual(read, []);
  assert.equal(publicValues.size, 0);
  releaseChannels();
  assert.equal((await pending).ok, true);
  assert.equal(held.size, 0);
  assert.equal(JSON.parse(privateValues.get('main')).value, 'main after');
  assert.equal(JSON.parse(privateValues.get('channels')).value, 'channels after');
});

test('a rejected secondary coordinator cannot reserve or write the outer record', async () => {
  let reads = 0, writes = 0;
  const guard = createSettingsWriteGuard({ locks: { request: async (key, options, callback) => callback() },
    getCoordinationStorage: () => ({ getItem: () => null, setItem: () => { writes++; }, removeItem: () => {} }),
    getValue: () => null, setValue: () => { writes++; }, getMainRecord: () => { reads++; return 'before'; },
    newRevision: () => 'unused' });
  const result = await guard(() => { writes++; return { ok: true }; }, () => ({ ok: false, conflict: true }));
  assert.equal(result.conflict, true);
  assert.equal(reads, 0); assert.equal(writes, 0);
});

test('a writer that throws before changing its record does not poison later saves', async () => {
  let record = 'before', privateReceipt = null, publicRevision = null, sequence = 0;
  const guard = createSettingsWriteGuard({ locks: { request: async (key, options, callback) => callback() },
    getCoordinationStorage: () => ({ getItem: () => publicRevision, setItem: (key, value) => { publicRevision = value; }, removeItem: () => { publicRevision = null; } }),
    getValue: (key, fallback) => privateReceipt ?? fallback,
    setValue: (key, value) => { privateReceipt = value; },
    getMainRecord: () => record, newRevision: () => 'revision-' + ++sequence,
  });
  assert.equal((await guard(() => { throw new Error('synthetic failure'); })).ok, false);
  assert.equal(publicRevision, null);
  assert.equal((await guard(() => { record = 'after'; return { ok: true }; })).ok, true);
});

for (const failure of ['before', 'after']) test(`a transient receipt failure ${failure} persistence settles the same save once`, async () => {
  const key = 'settings', locks = { request: async (name, options, callback) => callback() };
  let record = 'before', receipt = JSON.stringify({ revision: 'old', value: record });
  let revision = 'old', sequence = 0, attempts = 0, writes = 0;
  const storage = {
    getItem: () => revision, setItem: (key, value) => { revision = value; }, removeItem: () => { revision = null; },
  };
  const open = () => createSettingsWriteGuard({ key, locks, getCoordinationStorage: () => storage,
    getMainRecord: () => record, getValue: () => receipt, newRevision: () => 'revision-' + ++sequence,
    setValue: (key, value) => {
      if (++attempts === 1) {
        if (failure === 'after') receipt = value;
        throw new Error('synthetic receipt delay');
      }
      receipt = value;
    },
  });
  const write = value => () => { writes++; record = value; return { ok: true }; };
  assert.deepEqual(await open()(write('first edit')), { ok: true });
  assert.equal(writes, 1);
  assert.equal(attempts, failure === 'before' ? 2 : 1);
  assert.deepEqual(JSON.parse(receipt), { revision, value: 'first edit' });
  assert.deepEqual(await open()(write('second edit')), { ok: true });
  assert.deepEqual(JSON.parse(receipt), { revision, value: 'second edit' });
});

for (const changed of ['record', 'revision']) test(`failed writes preserve an intervening ${changed} change`, async () => {
  let record = 'before', receipt = null, revision = null;
  const guard = createSettingsWriteGuard({ locks: { request: async (key, options, callback) => callback() },
    getCoordinationStorage: () => ({ getItem: () => revision, setItem: (key, value) => { revision = value; }, removeItem: () => { revision = null; } }),
    getValue: (key, fallback) => receipt ?? fallback, setValue: (key, value) => { receipt = value; },
    getMainRecord: () => record, newRevision: () => 'own reservation',
  });
  const result = await guard(() => {
    if (changed === 'record') record = 'partial write'; else revision = 'newer reservation';
    throw new Error('synthetic interruption');
  });
  assert.equal(result.ok, false);
  assert.equal(record, changed === 'record' ? 'partial write' : 'before');
  assert.equal(revision, changed === 'revision' ? 'newer reservation' : 'own reservation');
});

for (const change of ['none', 'revision', 'record', 'receipt']) test('partial settings receipt recovery checks ' + change, async () => {
  let record = 'one', revision = 'old', receipt = JSON.stringify({ revision, value: record });
  let failures = 2, writes = 0, sequence = 0;
  const make = () => createSettingsWriteGuard({
    locks: { request: async (_key, _options, callback) => callback() },
    getCoordinationStorage: () => ({ getItem: () => revision, setItem: (_key, value) => { revision = value; } }),
    getValue: () => receipt, getMainRecord: () => record, newRevision: () => 'rev-' + ++sequence,
    setValue: (_key, value) => { if (failures-- > 0) throw Error('unavailable'); receipt = value; },
  });
  const guard = make();
  const initial = await guard(() => { record = 'two'; return { ok: true }; });
  assert.equal(initial.unconfirmed, true);
  const save = () => { writes++; record = 'three'; return { ok: true }; };
  assert.equal((await make()(save)).conflict, true, 'another tab cannot claim the reservation');
  if (change === 'revision') revision = 'another';
  if (change === 'record') record = 'another';
  if (change === 'receipt') receipt = JSON.stringify({ revision: 'another', value: 'another' });
  const prior = receipt;
  const result = await guard(save);
  assert.equal(result.ok, change === 'none');
  assert.equal(writes, change === 'none' ? 1 : 0);
  if (result.ok) assert.deepEqual(JSON.parse(receipt), { revision, value: 'three' });
  else assert.equal(receipt, prior);
});

for (const change of ['none','revision','value','receipt','proof']) test('interrupted protected confirmation after reload, change ' + change, async () => {
  const key = 'main', gm = new Map(), coordination = new Map();
  let record = 'original', fail = true, serial = 0, writes = 0;
  const open = () => createSettingsWriteGuard({
    key, recoverInterrupted: true, locks: { request: async (_, options, cb) => cb() },
    getCoordinationStorage: () => ({ getItem: k => coordination.get(k) ?? null,
      setItem: (k,v) => coordination.set(k,v), removeItem: k => coordination.delete(k) }),
    getValue: k => gm.get(k) ?? null, getMainRecord: () => record,
    setValue: (k, v) => { if (k === key && fail) throw Error('failure'); gm.set(k,v); },
    newRevision: () => 'revision-' + ++serial,
  });
  const edit = value => () => { record = value; writes++; return { ok:true }; };
  assert.equal((await open()(edit('first'))).unconfirmed, true);
  assert.deepEqual([...coordination.values()], ['revision-1']);
  fail = false;
  if (change === 'revision') coordination.set(key, 'external');
  if (change === 'value') record = 'external';
  if (change === 'receipt') gm.set(key, JSON.stringify({ revision:'external', value:record }));
  if (change === 'proof') gm.delete(key + '.interrupted');
  const outcome = await open()(edit('second'));
  assert.equal(outcome.ok, change === 'none');
  assert.equal(writes, change === 'none' ? 2 : 1);
  if (outcome.ok) {
    assert.equal(gm.get(key + '.interrupted'), null);
    assert.equal(JSON.parse(gm.get(key)).value, 'second');
  }
});

for (const race of [false,true]) test('guard validates prepared values and tolerates damaged journal, race '+race, async ()=>{
  const key='test', initial=JSON.stringify({revision:'r0',value:'original'});
  const backend=new Map([[key,initial],[key+'.interrupted','{']]);
  let main='original', revision='r0', stage;
  const guard=createSettingsWriteGuard({key,recoverInterrupted:true,
    locks:{request:async(name,options,callback)=>callback()},
    getCoordinationStorage:()=>({getItem:()=>revision,setItem:(k,v)=>{revision=v;}}),
    getValue:k=>backend.get(k)??null,
    setValue:(k,v)=>{backend.set(k,v);if(race && k===key+'.interrupted')main='intervening';},
    getMainRecord:()=>main,newRevision:()=>'r1',
    protectWrite:(prepare,write)=>{stage=prepare;return write();}
  });
  const result=await guard(()=>{
    try { stage('proposed'); main='proposed'; return {ok:true}; }
    catch { return {ok:false}; }
  });
  assert.equal(result.ok,!race);
  assert.equal(main,race?'intervening':'proposed');
  assert.equal(backend.get(key),race?initial:JSON.stringify({revision:'r1',value:'proposed'}));
});

for(const mode of ['record','revision']) test('receipt storage cannot confirm an intervening '+mode,async()=>{
  let main='original',revision=null;
  const values=new Map();
  const guard=createSettingsWriteGuard({key:'test',locks:{request:async(name,options,callback)=>callback()},
    getCoordinationStorage:()=>({getItem:()=>revision,setItem:(k,v)=>{revision=v;}}),
    getMainRecord:()=>main,newRevision:()=>'ours',getValue:k=>values.get(k)??null,
    setValue:(k,v)=>{
      values.set(k,v);
      if(mode==='record')main='another write';
      else revision='another tab';
    }
  });
  const result=await guard(()=>{main='ours';return {ok:true};});
  assert.equal(result.ok,false);
  assert.equal(result.unconfirmed,true);
});

for (const race of ['cleanup','corner']) test('nested protected save detects late main change during '+race, async () => {
  const receipts=new Map(), revisions=new Map(), data=new Map(), stages=new Map(), checks=[];
  const make=key=>createSettingsWriteGuard({
    key, recoverInterrupted:true, newRevision:()=>key+'-revision',
    locks:{request:async (name,options,callback)=>callback()},
    getCoordinationStorage:()=>({getItem:k=>revisions.get(k)??null,setItem:(k,v)=>revisions.set(k,v)}),
    getValue:k=>receipts.get(k)??null,getMainRecord:()=>data.get(key)??null,
    setValue:(k,v)=>{
      receipts.set(k,v);
      if ((race==='corner' && k==='corner') || (race==='cleanup' && k==='main.interrupted' && v===null)) data.set('main','concurrent');
    },
    protectWrite:(prepare,write)=>{stages.set(key,prepare);return write();}
  });
  const main=make('main'),corner=make('corner');
  const result=await main(()=>{
    for(const key of ['main','corner']){stages.get(key)('ours');data.set(key,'ours');}
    return {ok:true};
  },callback=>corner(callback,undefined,checks),checks);
  assert.equal(result.conflict,true);
  assert.equal(data.get('main'),'concurrent');
});

for (const fault of ['journal', 'record', 'receipt', 'staged']) {
  test('protected save after losing coordination or interrupting ' + fault, async () => {
    const key = 'record', storage = new Map(), site = new Map();
    let value = null, serial = 0, prepare, fail = false, snapshot;
    const open = () => createSettingsWriteGuard({
      key, recoverInterrupted: true, locks: { request: async (_, options, callback) => callback() },
      getCoordinationStorage: () => ({
        getItem: name => site.get(name) ?? null,
        setItem: (name, data) => site.set(name, data),
        removeItem: name => site.delete(name),
      }),
      getValue: name => storage.get(name) ?? null,
      getMainRecord: () => value,
      setValue(name, data) {
        if (fail && ((fault === 'journal' && name === key + '.interrupted') ||
                     (fault === 'receipt' && name === key))) throw Error('write interrupted');
        storage.set(name, data);
      },
      protectWrite: (stage, callback) => { prepare = stage; return callback(); },
      newRevision: () => 'revision-' + ++serial,
    });
    const edit = data => () => {
      prepare(data);
      if (fail && fault === 'record') throw Error('record interrupted');
      if (fail && fault === 'staged') snapshot = [new Map(storage), new Map(site), value];
      value = data;
      return { ok: true };
    };
    assert.equal((await open()(edit('original'))).ok, true);
    fail = true;
    if (fault === 'journal' || fault === 'record') {
      site.clear();
      const guard = open();
      assert.equal((await guard.writeReviewed(edit('disabled'), value)).ok, false);
      assert.equal(site.has(key), false);
      assert.equal(value, 'original');
      fail = false;
      assert.equal((await guard.writeReviewed(edit('disabled'), value)).ok, true);
    } else {
      await open()(edit('replacement'));
      fail = false;
      if (snapshot) {
        storage.clear(); site.clear();
        for (const [name, data] of snapshot[0]) storage.set(name, data);
        for (const [name, data] of snapshot[1]) site.set(name, data);
        value = snapshot[2];
      } else site.clear();
      assert.equal((await open()(edit('recovered'))).ok, true);
      assert.equal(value, 'recovered');
    }
    assert.equal((await open()(edit('later'))).ok, true);
    assert.equal(JSON.parse(storage.get(key)).revision, site.get(key));
  });
}

// A tab may see a private snapshot from the gap between journal and record
// writes, while the shared site revision already reflects a completed save.
function stagedStore() {
  const site = new Map(), live = new Map(), key = 'preferences';
  let serial = 0, stage, snapshot;
  const open = (cache = live, publish = (k,v) => site.set(k,v)) => createSettingsWriteGuard({
    key, recoverInterrupted:true, newRevision:() => 'id-' + ++serial,
    locks:{request:async (_, options, run) => run()},
    getCoordinationStorage:() => ({
      getItem:k => site.get(k) ?? null, setItem:publish, removeItem:k => site.delete(k),
    }),
    getValue:k => cache.get(k) ?? null, getMainRecord:() => cache.get('data') ?? null,
    setValue:(k,v) => { cache.set(k,v); live.set(k,v); },
    protectWrite:(prepare, run) => { stage = prepare; return run(); },
  });
  const save = value => () => {
    stage(value);
    snapshot = { private:new Map(live), revision:site.get(key) };
    live.set('data',value);
    return {ok:true};
  };
  const interrupt = afterData => {
    const record = live.get('data');
    live.clear();
    for (const [k,v] of snapshot.private) live.set(k,v);
    if (afterData) live.set('data',record);
    site.set(key,snapshot.revision);
  };
  return {open,save,interrupt,live,site,stale:()=>open(snapshot.private)};
}

for (const noop of [false,true]) test('completed save resists stale staged snapshot, no-op '+noop, async () => {
  const {open,save,live,site,stale} = stagedStore();
  assert.ok((await open()(save('off'))).ok);
  assert.ok((await open()(save('on'))).ok);
  const committed = new Map(live), revision = new Map(site);
  const result = await stale()(noop ? () => ({ok:true}) : save('unrelated edit'));
  assert.equal(result.conflict,true);
  assert.deepEqual(live,committed);
  assert.deepEqual(site,revision);
  assert.ok((await open()(save('fresh'))).ok);
});

for (const afterData of [false,true]) test('first protected save interrupted, record landed '+afterData, async () => {
  const {open,save,interrupt,live,site} = stagedStore();
  await open()(save('first'));
  interrupt(afterData);
  const next = open();
  assert.ok((await next(() => ({ok:true}))).ok);
  assert.equal(live.get('data'), afterData ? 'first' : undefined);
  assert.ok((await next(save('second'))).ok);
  assert.deepEqual(JSON.parse(live.get('preferences')), { revision:site.get('preferences'), value:'second' });
});

for (const reviewed of [false,true]) for (const failure of ['throw','drop']) {
  test('same tab retries interrupted promotion '+failure+' reviewed='+reviewed, async () => {
    const {open,save,live,site} = stagedStore();
    let failed = false;
    const guard = open(live, (k,v) => {
      if (!failed && v === 'id-1') {
        failed = true;
        if (failure === 'throw') throw Error('quota');
        return;
      }
      site.set(k,v);
    });
    const result = await (reviewed ? guard.writeReviewed(save('draft'),null) : guard(save('draft')));
    assert.equal(result.unconfirmed,true);
    assert.equal(result.retryRevision,'id-1');
    assert.equal(site.get('preferences'),'pending:id-1');
    assert.equal(live.has('preferences'),false);
    const retry = await (reviewed ? guard.confirmReviewed('id-1','draft') : guard(()=>({ok:true})));
    assert.equal(retry.ok,true);
    assert.equal(guard.hasPendingConfirmation(),false);
    assert.equal(JSON.parse(live.get('preferences')).value,'draft');
  });
}
for (const afterData of [false,true]) test('reviewed first save recovery after data='+afterData,async()=>{
  const {open,save,interrupt,live,site} = stagedStore();
  await open().writeReviewed(save('first'),null);
  interrupt(afterData);
  const guard=open();
  assert.equal(site.get('preferences'),'pending:id-1');
  if (afterData) {
    assert.equal(guard.pendingRevision('first',true),'id-1');
    assert.equal((await guard.writeReviewed(save('replacement'),null)).conflict,true);
    assert.equal(live.has('preferences'),false);
    assert.equal((await guard.confirmReviewed('id-1','first')).ok,true);
  } else {
    assert.equal((await guard.writeReviewed(save('first'),null)).ok,true);
  }
  assert.equal(JSON.parse(live.get('preferences')).value,'first');
});
