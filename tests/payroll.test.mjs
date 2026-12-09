// Payroll engine (js/payroll-engine.js): CSV reading, attendance sheets, splitting shifts into pay rates
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, plain } from './load.mjs';

const P = load('payroll-engine.js', 'MhPay');
const enc = s => new TextEncoder().encode(s);
const buf = u8 => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
const day = (y, m, d) => new Date(y, m - 1, d);
const R = o => ({ ...P.PAY_DEFAULT, ...o });

/* ---- CSV ---- */
test('csvRows: UTF-8 with BOM, dates stay text', () => {
  const rows = P.csvRows(buf(enc('﻿תאריך,כניסה,יציאה\r\n02/11/2026,08:00,17:00\r\n')));
  assert.deepEqual(plain(rows), [['תאריך', 'כניסה', 'יציאה'], ['02/11/2026', '08:00', '17:00']]);
});

test('csvRows: Windows-1255 (Hebrew Excel on Windows)', () => {
  // א = 0xE0 ... ת = 0xFA in Windows-1255
  const heb = s => [...s].map(c => c.charCodeAt(0) >= 0x5D0 ? 0xE0 + c.charCodeAt(0) - 0x5D0 : c.charCodeAt(0));
  const bytes = Uint8Array.from([...heb('תאריך;כניסה;יציאה\n'), ...heb('03/11/2026;07:30;16:00\n')]);
  const rows = P.csvRows(buf(bytes));
  assert.deepEqual(plain(rows), [['תאריך', 'כניסה', 'יציאה'], ['03/11/2026', '07:30', '16:00']]);
});

test('csvRows: UTF-16 with BOM, tab separated', () => {
  const s = 'תאריך\tכניסה\tיציאה\n04/11/2026\t09:00\t18:00';
  const u = new Uint8Array(2 + s.length * 2); u[0] = 0xFF; u[1] = 0xFE;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); u[2 + i * 2] = c & 255; u[3 + i * 2] = c >> 8; }
  assert.deepEqual(plain(P.csvRows(buf(u))), [['תאריך', 'כניסה', 'יציאה'], ['04/11/2026', '09:00', '18:00']]);
});

test('csvRows: quotes, empty cells and direction marks', () => {
  const rows = P.csvRows(buf(enc('שם,הערה,סכום\n"כהן, דנה","אמרה ""שלום""",‏₪50‎\n')));
  assert.deepEqual(plain(rows[1]), ['כהן, דנה', 'אמרה "שלום"', '₪50']);
  const empty = P.csvRows(buf(enc('a,,b\n')));
  assert.deepEqual(plain(empty[0]), ['a', null, 'b']);
});

test('csvRows: repairs Hebrew whose top bit was stripped by the exporter', () => {
  const good = 'תאריך,כניסה,יציאה,תוספת\n05/11/2026,08:00,17:00,₪20\n';
  const broken = enc(good).map(b => b & 0x7F);
  assert.deepEqual(plain(P.csvRows(buf(broken))), plain(P.csvRows(buf(enc(good)))));
});

/* ---- cells ---- */
test('cellDate and cellTime', () => {
  assert.equal(P.cellDate('02/11/2026').getTime(), day(2026, 11, 2).getTime()); // 2 November, never February 11
  assert.equal(P.cellDate('2026-11-02').getTime(), day(2026, 11, 2).getTime());
  assert.equal(P.cellDate('2.11.26').getTime(), day(2026, 11, 2).getTime());
  assert.equal(P.cellDate(46328).getTime(), day(2026, 11, 2).getTime());          // Excel serial
  assert.equal(P.cellDate('שלום'), null);
  assert.equal(P.cellTime('7:05'), 425);
  assert.equal(P.cellTime(0.5), 720);                                             // Excel time = fraction of a day
  assert.equal(P.cellTime(46328.75), 1080);                                       // date + time
  assert.equal(P.cellTime(''), null);
});

/* ---- sheets ---- */
test('readSheet: employee name from the title, overnight shifts', () => {
  const r = P.readSheet('גיליון1', [
    ['דוח נוכחות'], ['שם העובד: דנה כהן'], [],
    ['תאריך', 'יום', 'כניסה', 'יציאה'],
    ['01/11/2026', 'א', '08:00', '17:00'],
    ['02/11/2026', 'ב', '22:00', '06:00'],
    ['03/11/2026', 'ג', '', ''],
    ['סה"כ', '', '', '']
  ]);
  assert.equal(r.error, undefined);
  assert.equal(r.people.length, 1);
  assert.equal(r.people[0].who, 'דנה כהן');
  assert.deepEqual(plain(r.people[0].rows.map(s => [s.inM, s.outM])), [[480, 1020], [1320, 1800]]);
});

test('readSheet: a name column with several employees, two shifts a day', () => {
  const r = P.readSheet('x', [
    ['שם עובד', 'תאריך', 'כניסה 1', 'יציאה 1', 'כניסה 2', 'יציאה 2'],
    ['אבי', '01/11/2026', '08:00', '12:00', '13:00', '17:00'],
    ['רותי', '01/11/2026', '09:00', '15:00', '', '']
  ]);
  const by = Object.fromEntries(r.people.map(p => [p.who, p.rows.length]));
  assert.deepEqual(by, { 'אבי': 2, 'רותי': 1 });
});

test('readSheet: hours already split by the attendance system', () => {
  const r = P.readSheet('x', [
    ['תאריך', 'כניסה', 'יציאה', 'רגילות', '125%', '150%', '175%'],
    ['01/11/2026', '08:00', '19:00', '8:00', '2:00', '1:00', '0:30']
  ]);
  assert.equal(r.hasSplit, true);
  assert.deepEqual(plain(r.people[0].rows[0].split), { reg: 480, ot125: 120, ot150: 60, more: 30 });
});

test('readSheet: tells what it saw when there are no date / in / out columns', () => {
  const r = P.readSheet('x', [['שם', 'סכום'], ['דנה', 5]]);
  assert.match(r.error, /לא מצאתי עמודות תאריך, כניסה ויציאה/);
  assert.match(r.error, /דנה/);
});

/* ---- pay rates ---- */
test('payShift: regular, then 2 hours at 125%, then 150%', () => {
  const r = P.payShift(day(2026, 12, 6), 8 * 60, 19 * 60, R({ daily: 8, ot125: 2 })); // Sunday 08:00-19:00
  assert.deepEqual(plain(r), { reg: 480, ot125: 120, ot150: 60, rest: 0, total: 660 });
});

test('payShift: Friday overtime starts at the company hour', () => {
  const r = P.payShift(day(2026, 12, 11), 8 * 60, 15 * 60, R({ daily: 9, ot125: 2, fri: '13:00' }));
  assert.deepEqual(plain(r), { reg: 300, ot125: 120, ot150: 0, rest: 0, total: 420 });
});

test('payShift: weekly rest hours', () => {
  const rules = R({ daily: 8, ot125: 2, restOn: true, restFrom: { d: 5, t: '16:00' }, restTo: { d: 6, t: '23:59' } });
  assert.deepEqual(plain(P.payShift(day(2026, 12, 11), 14 * 60, 18 * 60, rules)), { reg: 120, ot125: 0, ot150: 0, rest: 120, total: 240 });
  const sat = P.payShift(day(2026, 12, 12), 22 * 60, 26 * 60, rules); // Saturday 22:00 to Sunday 02:00: rest ends at midnight
  assert.equal(sat.rest, 120);
  assert.equal(sat.reg, 120);
});

test('payShift: a break is taken off only from long enough shifts', () => {
  const rules = R({ daily: 8, ot125: 2, breakMin: 30, breakAfter: 6 });
  assert.deepEqual(plain(P.payShift(day(2026, 12, 6), 8 * 60, 16 * 60, rules)), { reg: 450, ot125: 0, ot150: 0, rest: 0, total: 450 });
  assert.equal(P.payShift(day(2026, 12, 6), 8 * 60, 13 * 60, rules).total, 300);
});

test('payPerson: two shifts on one day count toward the same daily hours', () => {
  const rows = [
    { date: day(2026, 12, 6), inM: 13 * 60, outM: 19 * 60 },
    { date: day(2026, 12, 6), inM: 8 * 60, outM: 12 * 60 },
    { date: day(2026, 12, 7), inM: 8 * 60, outM: 16 * 60 }
  ];
  const r = P.payPerson(rows, R({ daily: 8, ot125: 2 }));
  assert.equal(r.days.length, 2);
  assert.deepEqual(plain(r.sum), { reg: 960, ot125: 120, ot150: 0, rest: 0, total: 1080 });
});

test('payPerson: "as in the file" mode keeps the attendance system split', () => {
  const rows = [{ date: day(2026, 12, 6), inM: 480, outM: 1140, split: { reg: 480, ot125: 120, ot150: 30, more: 30 } }];
  assert.deepEqual(plain(P.payPerson(rows, R({ mode: 'file' })).sum), { reg: 480, ot125: 120, ot150: 60, rest: 0, total: 660 });
});

test('hm and dec', () => {
  assert.equal(P.hm(125), '2:05');
  assert.equal(P.hm(-30), '-0:30');
  assert.equal(P.dec(90), 1.5);
});

test('overtime by law: first two overtime hours of a day at 125%, from the third one 150% (ג.כ., נור בים 25/11)', () => {
  const R = { daily: 8.5, ot125: 2, restOn: false };
  const r = P.payShift(new Date(2026, 10, 25), 6 * 60 + 30, 18 * 60 + 20, R);
  assert.equal(r.reg, 510); assert.equal(r.ot125, 120); assert.equal(r.ot150, 80); assert.equal(r.total, 710);
  const m = P.payShift(new Date(2026, 10, 25), 6 * 60 + 30, 18 * 60 + 20, { ...R, daily: 7 });
  assert.equal(m.reg, 420); assert.equal(m.ot125, 120); assert.equal(m.ot150, 170);
});
