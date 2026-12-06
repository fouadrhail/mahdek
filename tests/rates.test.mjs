// The daily rates job (scripts/update-rates.mjs): parsing only, no network
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, latest, parseDecisionDates, parseSchedule, nextDecision, chainIndex } from '../scripts/update-rates.mjs';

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

test('chainIndex: as the CBS sends it, one base per month, linked by the base year average', () => {
  const ob = (y, m, desc, v) => ({ year: y, month: m, currBase: { baseDesc: desc, value: v }, prevBase: null });
  const date = [];
  const old = [107.0, 107.2, 107.5, 107.9, 108.0, 108.3, 108.6, 108.9, 109.0, 109.2, 108.7, 108.4]; // 2024 in the 2022 base
  old.forEach((v, i) => date.push(ob(2024, i + 1, '2022 ממוצע', v)));
  date.push(ob(2023, 12, '2022 ממוצע', 106.5), ob(2025, 1, '2024 ממוצע', 101.5), ob(2025, 2, '2024 ממוצע', 101.5));
  const c = chainIndex({ month: [{ code: 120010, date: date.reverse() }], paging: {} });
  assert.equal(c.base, '2024 ממוצע');
  assert.equal(c.months.length, 15);
  assert.equal(c.months[0].month, '2023-12');
  const avg = old.reduce((a, b) => a + b, 0) / 12;
  const v = Object.fromEntries(c.months.map(m => [m.month, m.value]));
  assert.equal(v['2024-12'], Math.round(108.4 * 100 / avg * 1000) / 1000);
  assert.equal(v['2025-01'], 101.5);
  // the 2024 months average 100 in the new base, as the CBS defines it
  const a24 = c.months.filter(m => m.month.startsWith('2024')).reduce((t, m) => t + m.value, 0) / 12;
  assert.ok(Math.abs(a24 - 100) < 0.001);
});

test('chainIndex: stops where the base year is incomplete', () => {
  const ob = (y, m, desc, v) => ({ year: y, month: m, currBase: { baseDesc: desc, value: v } });
  const c = chainIndex({ month: [{ date: [ob(2024, 12, '2022 ממוצע', 108.4), ob(2025, 1, '2024 ממוצע', 101.5)] }] });
  assert.deepEqual(c.months.map(m => m.month), ['2025-01']);
});

test('parseDecisionDates: Hebrew written as HTML entities', () => {
  assert.deepEqual(parseDecisionDates('<td>4 &#x5D1;&#x5D9;&#x5E0;&#x5D5;&#x5D0;&#x5E8; 2027</td>'), ['2027-01-04']);
});

test('parseSchedule: only the first column (the announcement) of each row is a decision', () => {
  // as on the Bank of Israel page: announcement | effective | liquidity period | forecast | press conference; empty cells left out
  const td = d => `<td><span>${d}</span></td>`;
  const html = `<p>&#x5D3;&#x5E3; &#x5D6;&#x5D4; &#x5E2;&#x5D5;&#x5D3;&#x5DB;&#x5DF; 24/06/2026</p><table><thead><tr><th>&#x5EA;&#x5D0;&#x5E8;&#x5D9;&#x5DA; &#x5E4;&#x5E8;&#x5E1;&#x5D5;&#x5DD; &#x5D4;&#x5E8;&#x5D9;&#x5D1;&#x5D9;&#x5EA;</th><th>x</th></tr></thead><tbody>
    <tr>${td('04/01/2027')}${td('07/01/2027')}${td('07/01/2027')}${td('04/01/2027')}${td('04/01/2027')}</tr>
    <tr>${td('22/02/2027')}${td('25/02/2027')}${td('25/02/2027')}<td></td><td></td></tr>
    <tr class="x">${td('18/08/2027')}${td('22/08/2027')}${td('19/08/2027')}</tr></tbody></table>`;
  assert.deepEqual(parseSchedule(html), ['2027-01-04', '2027-02-22', '2027-08-18']);
});

test('chainIndex: several pages from the CBS together', () => {
  const ob = (y, m, v) => ({ year: y, month: m, currBase: { baseDesc: '2024 ממוצע', value: v } });
  const c = chainIndex([{ month: [{ date: [ob(2026, 2, 101), ob(2026, 1, 100)] }] }, { month: [{ date: [ob(2025, 12, 99.5)] }] }]);
  assert.deepEqual(c.months.map(m => m.month), ['2025-12', '2026-01', '2026-02']);
});
