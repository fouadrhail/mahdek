// The site holds together: versions agree, every file the page loads exists, is cached for offline use and parses
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import vm from 'vm';

const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const html = read('index.html');
const sw = read('sw.js');
const local = [...html.matchAll(/<script src="([^"]+)"|<link rel="stylesheet" href="([^"]+)"/g)]
  .map(m => m[1] || m[2]).filter(u => !/^https?:/.test(u));

test('the footer version and the offline cache version are the same', () => {
  const footer = /גרסה (\d+\.\d+)/.exec(html);
  const cache = /const VERSION='([^']+)'/.exec(sw);
  assert.ok(footer && cache);
  assert.equal(cache[1], footer[1], 'change VERSION in sw.js together with the version in the footer');
});

test('every local file the page loads exists and is in the offline list', () => {
  assert.ok(local.length > 5);
  const shell = /const SHELL=\[([^\]]+)\]/.exec(sw)[1];
  for (const f of local) {
    assert.ok(fs.existsSync(new URL('../' + f, import.meta.url)), f + ' is missing');
    assert.ok(shell.includes(`'./${f}'`), f + ' is not in SHELL in sw.js');
  }
});

test('every script parses', () => {
  for (const f of [...local.filter(f => f.endsWith('.js')), 'sw.js']) {
    assert.doesNotThrow(() => new vm.Script(read(f), { filename: f }), f);
  }
  for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) new vm.Script(m[1]);
});

test('rates.json is valid and its next decision is not in the past', () => {
  const d = JSON.parse(read('data/rates.json'));
  assert.ok(d.boi && typeof d.boi.rate === 'number');
  if (d.boi.next) assert.ok(d.boi.next >= d.updated.slice(0, 10), 'boi.next (' + d.boi.next + ') is before the last update');
});
