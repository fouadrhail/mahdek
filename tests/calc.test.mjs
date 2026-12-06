// Calculator engine (js/calc-engine.js): CPI linkage by the known index, simple interest
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, plain } from './load.mjs';

const C = load('calc-engine.js', 'MhCalc');
const cpi = { base: 'ממוצע 2024', months: [
  { month: '2026-07', value: 105.0 }, { month: '2026-08', value: 105.4 }, { month: '2026-09', value: 105.9 },
  { month: '2026-10', value: 105.8 }
] };

test('knownMonth: published on the 15th of the next month', () => {
  assert.equal(C.knownMonth('2026-11-14'), '2026-09');
  assert.equal(C.knownMonth('2026-11-15'), '2026-10');
  assert.equal(C.knownMonth('2027-01-03'), '2026-11');
  assert.equal(C.knownMonth('2027-02-20'), '2027-01');
});

test('linkage: from the known index on one day to the known index on another', () => {
  const r = C.linkage(cpi, 10000, '2026-09-01', '2026-11-20'); // July (105.0) -> October (105.8)
  assert.equal(r.fromMonth, '2026-07');
  assert.equal(r.toMonth, '2026-10');
  assert.equal(r.result, 10076.19);
  assert.equal(r.diff, 76.19);
  assert.equal(r.pct, 0.76);
  assert.equal(r.capped, false);
});

test('linkage: a later end day uses the latest index published so far', () => {
  const r = C.linkage(cpi, 100, '2026-09-20', '2027-06-01');
  assert.equal(r.toMonth, '2026-10');
  assert.equal(r.capped, true);
});

test('linkage: explains what is missing', () => {
  assert.equal(C.linkage(null, 1, '2026-01-01', '2026-02-01').error, 'nodata');
  assert.deepEqual(plain(C.linkage(cpi, 1, '2020-01-01', '2026-11-20')), { error: 'early', first: '2026-07' });
  assert.equal(C.linkage(cpi, 1, '2027-03-01', '2027-04-01').error, 'late');
});

test('interest: simple, by days / 365', () => {
  assert.deepEqual(plain(C.interest(10000, 4.75, '2026-01-01', '2027-01-01')), { result: 10475, diff: 475, days: 365 });
  assert.deepEqual(plain(C.interest(10000, 6.25, '2026-12-01', '2026-12-31')), { result: 10051.37, diff: 51.37, days: 30 });
  assert.equal(C.interest(1, 1, '2026-12-31', '2026-12-01').error, 'order');
});

test('linkedInterest: link first, then simple interest on the linked amount', () => {
  const r = C.linkedInterest(cpi, 10000, 5, '2026-09-01', '2026-11-20'); // linked 10076.19, 80 days at 5%
  assert.equal(r.linked, 10076.19);
  assert.equal(r.linkDiff, 76.19);
  assert.equal(r.days, 80);
  assert.equal(r.interest, 110.42);
  assert.equal(r.result, 10186.61);
  assert.equal(r.diff, 186.61);
  assert.equal(C.linkedInterest(null, 1, 5, '2026-01-01', '2026-02-01').error, 'nodata');
});

test('interestHistory: the rate in effect on each day', () => {
  const H = [{ from: '2026-01-01', rate: 4 }, { from: '2026-07-01', rate: 3 }];
  const r = C.interestHistory(10000, H, 0, '2026-01-01', '2027-01-01'); // 181 days at 4%, 184 at 3%
  assert.equal(r.days, 365);
  assert.equal(r.changes, 2);
  assert.equal(r.diff, Math.round((10000 * 0.04 * 181 / 365 + 10000 * 0.03 * 184 / 365) * 100) / 100);
  const p = C.interestHistory(10000, H, 1.5, '2026-08-01', '2026-08-31'); // prime = 4.5% in August
  assert.equal(p.diff, 36.99);
  assert.equal(C.interestHistory(1, H, 0, '2025-01-01', '2026-02-01').error, 'early');
});

test('linkedInterestHistory: linkage, then historical interest on the linked amount', () => {
  const H = [{ from: '2026-01-01', rate: 5 }];
  const r = C.linkedInterestHistory(cpi, 10000, H, 0, '2026-09-01', '2026-11-20');
  assert.equal(r.linked, 10076.19);
  assert.equal(r.interest, 110.42);
  assert.equal(r.result, 10186.61);
});
