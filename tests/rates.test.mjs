// The daily rates job (scripts/update-rates.mjs): parsing only, no network
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, latest, parseDecisionDates, nextDecision, chainIndex } from '../scripts/update-rates.mjs';

test('parseCsv and latest: newest observation per series', () => {
  const rows = parseCsv('﻿SERIES_CODE,TIME_PERIOD,OBS_VALUE\r\nRER_USD_ILS,2026-12-03,3.27\r\nRER_USD_ILS,2026-12-04,3.291\r\n"RER_EUR_ILS",2026-12-04,"3,559"\r\n');
  const by = Object.fromEntries(latest(rows).map(o => [o.key, [o.date, o.value]]));
  assert.deepEqual(by, { RER_USD_ILS: ['2026-12-04', 3.291], RER_EUR_ILS: ['2026-12-04', 3.559] });
});

test('parseDecisionDates: the ways a schedule page writes dates', () => {
  const html = `<table><tr><td>יום שני</td><td>4 בינואר 2027</td></tr><tr><td>23.2.2027</td></tr>
    <tr><td>06/04/2027</td></tr><tr><td>24&nbsp;מאי&nbsp;2027</td></tr></table>
    <p>January 4, 2027</p><p>7 July 2027</p><p>not a date: 31.02.2027, 1,234.50, 12/2027</p>`;
  assert.deepEqual(parseDecisionDates(html), ['2027-01-04', '2027-02-23', '2027-04-06', '2027-05-24', '2027-07-07']);
});

test('nextDecision: the first date from today on', () => {
  const s = ['2026-11-23', '2027-01-04', '2027-02-23'];
  assert.equal(nextDecision(s, '2026-12-06'), '2027-01-04');
  assert.equal(nextDecision(s, '2027-01-04'), '2027-01-04'); // the decision day itself
  assert.equal(nextDecision(s, '2027-03-01'), null);         // nothing known: no date rather than a past one
});

test('chainIndex: months in an older base are chained into the newest one', () => {
  const obs = (y, m, bases) => ({ year: y, month: m, percent: 0, currBase: bases[0], ...(bases[1] ? { prevBase: bases[1] } : {}) });
  const json = { month: [{ code: 120010, date: [
    obs(2026, 3, [{ baseDesc: 'ממוצע 2026', value: 100.4 }, { baseDesc: 'ממוצע 2024', value: 106.0 }]),
    obs(2026, 2, [{ baseDesc: 'ממוצע 2024', value: 105.5 }]),
    obs(2026, 1, [{ baseDesc: 'ממוצע 2024', value: 105.0 }]),
    obs(2026, 4, [{ baseDesc: 'ממוצע 2026', value: 100.9 }])
  ] }] };
  const c = chainIndex(json);
  assert.equal(c.base, 'ממוצע 2026');
  assert.deepEqual(c.months.map(m => m.month), ['2026-01', '2026-02', '2026-03', '2026-04']);
  const v = Object.fromEntries(c.months.map(m => [m.month, m.value]));
  assert.equal(v['2026-04'], 100.9);
  assert.equal(v['2026-03'], 100.4);
  // February: 105.5 in the 2024 base, times 100.4 / 106.0
  assert.equal(v['2026-02'], Math.round(105.5 * 100.4 / 106.0 * 1000) / 1000);
  // the change between two months is the same in either base
  assert.ok(Math.abs(v['2026-02'] / v['2026-01'] - 105.5 / 105.0) < 1e-4);
});

test('chainIndex: nothing usable gives null', () => {
  assert.equal(chainIndex({ error: 'x' }), null);
});
