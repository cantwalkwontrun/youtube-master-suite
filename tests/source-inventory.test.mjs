import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { validateCanonicalInventory } from '../sources/source-inventory.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const lock = () => JSON.parse(readFileSync(new URL('../sources.lock.json', import.meta.url), 'utf8'));
test('both build tools require the registered module identities, not just matching paths', () => {
  const swapped = lock();
  swapped.modules.unknown = swapped.modules.commentCleaner;
  delete swapped.modules.commentCleaner;
  assert.throws(() => validateCanonicalInventory(swapped, root), /IDs differ/);
  const duplicate = lock();
  duplicate.modules.commentCleaner.path = duplicate.modules.feedUiCleaner.path;
  assert.throws(() => validateCanonicalInventory(duplicate, root), /duplicate canonical/);
  assert.doesNotThrow(() => validateCanonicalInventory(lock(), root));
});

test('swapping two valid locked files cannot change module ownership', () => {
  const { modules } = lock();
  [modules.commentCleaner, modules.feedUiCleaner] = [modules.feedUiCleaner, modules.commentCleaner];
  assert.throws(() => validateCanonicalInventory({ modules }, root), /path for commentCleaner/);
});
