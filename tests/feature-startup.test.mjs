import assert from 'node:assert/strict';
import test from 'node:test';
import { connectFeatureControls } from '../sources/runtime/feature-startup.mjs';

test('feature startup is ordered, reentrant-safe and isolates failing installers', () => {
  const calls = [];
  const suite = {
    settings: { initial: { compactNativeQueue: false } },
    SharedMutationObserver: class {},
    reportModuleError: (module, id) => calls.push([module, id]),
  };
  let owns;
  connectFeatureControls(suite, {}, {}, options => {
    calls.push(options.enabled);
    suite.startNativeQueueLayout();
    throw Error('fixture queue');
  }, {
    first(options) {
      calls.push('first');
      suite.startFeatureControls();
      owns = options.ownsVideoMenuAction;
      throw Error('fixture feature');
    },
    second(options) {
      calls.push('second', options.MutationObserver === suite.SharedMutationObserver,
        options.preferences === suite.settings.initial);
    },
  });
  assert.deepEqual(calls, []);
  for (let i = 0; i < 3; i++) {
    suite.startNativeQueueLayout();
    suite.startFeatureControls();
  }
  assert.deepEqual(calls, [false, ['suiteSettings', 'native queue layout'],
    'first', ['suiteSettings', 'first'], 'second', true, true]);
  assert.equal(owns(1, 2), undefined);
  suite.ownsVideoMenuAction = (popup, target) => popup + target;
  assert.equal(owns(1, 2), 3);
});
