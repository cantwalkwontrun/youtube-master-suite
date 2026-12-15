
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createPerformanceMonitor} from '../sources/performance-monitor.mjs';

test('performance samples are opt-in, aggregated, bounded and private', () => {
  let now=0, ends=0;
  const callbacks=[];
  const monitor=createPerformanceMonitor(()=>now,{
    setTimeout(fn,ms){assert.equal(ms,60000);return callbacks.push(fn);},
    clearTimeout(){}
  });
  assert.equal(monitor.batch(3),null);
  monitor.start();
  const sample=monitor.batch(5);
  monitor.record(sample,'feedUiCleaner',2,2);
  monitor.record(sample,'feedUiCleaner',1,4);
  monitor.record(sample,'private-name',1,1);
  now=2200;
  monitor.stop();
  assert.equal(monitor.batch(1),null);
  assert.deepEqual(monitor.snapshot(),{active:false,seconds:2,batches:1,records:5,rows:[
    {label:'Feed filters',calls:2,records:3,total:6,peak:4},
    {label:'Shared controls',calls:1,records:1,total:1,peak:1}
  ]});
  monitor.start(()=>ends++);
  callbacks[0]();
  monitor.record(sample,'suiteSettings',2,5);
  assert.deepEqual(monitor.snapshot().rows,[]);
  now+=61000;
  assert.equal(monitor.batch(2),null);
  callbacks[1]();
  assert.equal(ends,1);
  assert.equal(monitor.snapshot().seconds,60);
  monitor.clear();
  assert.equal(monitor.snapshot(),null);
});
