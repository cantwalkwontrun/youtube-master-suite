import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createSuiteSettings } from '../sources/suite-settings.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const docs = read('docs/suite-internals.md');

test('every preference has exactly one entry in the dependency index', () => {
  const settings = createSuiteSettings(() => null, () => false);
  const table = docs.split('## Settings index')[1].split(/\n## /)[0];
  const rows = table.split('\n').filter(row => row.startsWith('| ') && row.includes('`'));
  const names = rows.flatMap(row => [...row.split('|')[2].matchAll(/`(\w+)`/g)].map(match => match[1]));
  assert.deepEqual(names.sort(), Object.keys(settings.defaults).sort());
});

test('persistence contract lists every versioned Suite storage key in the distribution', () => {
  const keys = text => [...new Set(text.match(/yt-master-suite\.[a-z0-9.-]+\.v\d+\b/g))].sort();
  assert.deepEqual(keys(docs.split('## Persistence contract')[1].split('## Settings index')[0]),
    keys(read('youtube-master-suite.user.js')));
});
