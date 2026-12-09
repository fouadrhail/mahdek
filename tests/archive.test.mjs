import test from 'node:test';
import assert from 'node:assert/strict';
import { load, plain } from './load.mjs';

const A = load('archive-engine.js', 'MhArc');

test('safe file names keep Hebrew, drop characters that break files', () => {
  assert.equal(A.safeName('ספק / חשבונית: 12*34 "בדיקה"'), 'ספק חשבונית 12 34 בדיקה');
  assert.equal(A.safeName('  ‏שם‎  '), 'שם');
  assert.ok(A.safeName('א'.repeat(200)).length <= 90);
});

test('a document is named by date, what it is and the amount', () => {
  assert.equal(A.docName({ date: '2026-03-12', label: 'חברת חשמל - חשבונית 4417', total: 8240, orig: 'scan001.jpg' }), '2026-03-12 - חברת חשמל - חשבונית 4417 - 8240.00');
  assert.equal(A.docName({ date: '', label: '', total: '', orig: 'IMG_2231.jpg' }), 'IMG_2231');
  assert.equal(A.docName({ date: 'bad', label: 'קבלה', total: 0 }), 'קבלה');
});

test('names never collide in the same month', () => {
  assert.equal(A.uniqueName('קבלה', ['קבלה', 'קבלה 2']), 'קבלה 3');
  assert.equal(A.uniqueName('חדש', ['קבלה']), 'חדש');
});

test('path by company, year and month', () => {
  assert.equal(A.pathFor('c1', '2026-03', 'קבלה', 'pdf'), 'archive/c1/2026/2026-03/קבלה.pdf');
  assert.equal(A.pathFor('c1', '', 'x', 'jpg'), 'archive/c1/ללא תאריך/ללא חודש/x.jpg');
});

test('categories', () => {
  assert.equal(A.category('חשבונית מס'), 'חשבוניות וקבלות');
  assert.equal(A.category('', 'payroll'), 'שכר');
  assert.equal(A.category('תלוש שכר'), 'שכר');
  assert.equal(A.category('משהו אחר'), 'אחר');
});

test('archive index from two devices: union, newer wins, deletion wins over older', () => {
  const phone = { items: [{ id: 'a', name: 'old', upd: '2026-01-01' }, { id: 'b', name: 'B', upd: '2026-01-02', date: '2026-01-02' }] };
  const pc = { items: [{ id: 'a', name: 'new', upd: '2026-01-03' }, { id: 'c', name: 'C', upd: '2026-01-01', date: '2026-02-01' }], deleted: { b: '2026-01-05' } };
  const m = plain(A.mergeIndex(phone, pc));
  assert.deepEqual(m.items.map(x => x.id + ':' + x.name), ['c:C', 'a:new']);
  /* an item re-added after the deletion stays */
  const m2 = plain(A.mergeIndex(m, { items: [{ id: 'b', name: 'B2', upd: '2026-01-09' }] }));
  assert.ok(m2.items.some(x => x.id === 'b'));
});

test('payroll companies from two devices keep both months and both approvals', () => {
  const phone = { companies: [{ id: 'x', name: 'א', updated: '2026-02-01', months: { '2026-01': { emp: { 'דני': { who: 'דני', at: '2026-02-01' } } } } }] };
  const pc = { companies: [{ id: 'x', name: 'א בע"מ', updated: '2026-02-02', months: { '2026-01': { emp: { 'רותי': { who: 'רותי', at: '2026-02-02' } } }, '2026-02': { emp: { 'דני': { who: 'דני', at: '2026-03-01' } } } } }] };
  const m = plain(A.mergeCompanies(phone, pc));
  const c = m.companies[0];
  assert.equal(c.name, 'א בע"מ');
  assert.deepEqual(Object.keys(c.months['2026-01'].emp).sort(), ['דני', 'רותי']);
  assert.ok(c.months['2026-02'].emp['דני']);
});

test('removing an employee on one device is not undone by the other', () => {
  const phone = { companies: [{ id: 'x', updated: '2026-02-05', gone: { '2026-01|דני': '2026-02-05' }, months: { '2026-01': { emp: {} } } }] };
  const pc = { companies: [{ id: 'x', updated: '2026-02-01', months: { '2026-01': { emp: { 'דני': { who: 'דני', at: '2026-02-01' } } } } }] };
  const c = plain(A.mergeCompanies(pc, phone)).companies[0];
  assert.equal(c.months['2026-01'].emp['דני'], undefined);
});

test('a deleted company stays deleted', () => {
  const m = plain(A.mergeCompanies({ companies: [{ id: 'x', updated: '2026-01-01' }] }, { companies: [], deleted: { x: '2026-01-02' } }));
  assert.equal(m.companies.length, 0);
});

test('attendance from OCR lines', () => {
  const cellDate = s => { const m = /(\d{1,2})[./](\d{1,2})[./](\d{4})/.exec(s); return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null; };
  const lines = ['שם עובד: משה כהן', '01/03/2026 08:00 17:30', '02/03/2026 22:00 06:00', 'סה"כ 18:30', '03/03/2026 09.15 16.45'];
  const p = A.attendanceFromLines(lines, 'קובץ', cellDate);
  assert.equal(p.length, 1); assert.equal(p[0].who, 'משה כהן'); assert.equal(p[0].rows.length, 3);
  assert.equal(p[0].rows[1].outM, 6 * 60 + 1440);
  assert.equal(A.majorityMonth(p[0].rows.map(r => r.date)), '2026-03');
});

test('a payslip finds its employee', () => {
  const list = ['המסה חמזה', 'כיוף דאנה', 'לורין פרו', 'מסי דאהר'];
  assert.equal(A.matchEmp('חמזה המסה', list), 'המסה חמזה');
  assert.equal(A.matchEmp('דאנה כיוף', list), 'כיוף דאנה');
  assert.equal(A.matchEmp('לורין', list), 'לורין פרו');
  assert.equal(A.matchEmp('משה כהן', list), '');
  assert.equal(A.matchEmp('', list), '');
});

test('the month printed on a payslip', () => {
  assert.equal(A.slipMonth('11-2026'), '2026-11');
  assert.equal(A.slipMonth('3-26'), '2026-03');
  assert.equal(A.slipMonth('נובמבר 2026'), '2026-11');
  assert.equal(A.slipMonth('מרס 2026'), '2026-03');
  assert.equal(A.slipMonth(''), '');
});

test('net pay from payslip lines', () => {
  assert.equal(A.slipNet(['שכר ברוטו 9,500.00', 'נטו לתשלום 7,234.56']), 7234.56);
  assert.equal(A.slipNet(['סה"כ ניכויים 1,200.00', 'שכר נטו', '6,100.00']), 6100);
  assert.equal(A.slipNet(['7,234.56 נטו לתשלום']), 7234.56);
  assert.equal(A.slipNet(['ברוטו 5000.00']), '');
  assert.equal(A.slipNet(['נטו: 4,450.10 ש"ח']), 4450.1);
});

test('payslip names spelled differently from the attendance file (Roses, November 2026)', () => {
  const list = ['המסה חמזה', 'כיוף דאנה', 'לורין פרו', 'מסי דאהר', 'מריה מרון', 'רים רוחאנא'];
  assert.equal(A.matchEmp('חמזי המסה', list), 'המסה חמזה');
  assert.equal(A.matchEmp('דאהר מיס', list), 'מסי דאהר');
  assert.equal(A.matchEmp('מארון מריה', list), 'מריה מרון');
  assert.equal(A.matchEmp('פרו לורין', list), 'לורין פרו');
  assert.equal(A.matchEmp('רוחאנא רים', list), 'רים רוחאנא');
  assert.equal(A.matchEmp('כיוף דאנה', list), 'כיוף דאנה');
  /* different people stay apart */
  assert.equal(A.matchEmp('חלאוי דיאנה', list), '');
  assert.equal(A.matchEmp('כיוף ניבל', list), '');
  assert.equal(A.matchEmp('חלאוי פאדי', list), '');
});

/* the punch-clock receipt of מריה גמאל, November 2026, as the phone's text recognition gives it */
const RECEIPT = ['מריה גמאל', 'כניסה יציאה סה"כ', '00:00:16 01/11/26 18:14:08 01/11/26 18:13:52', '05:43:06 03/11/26 12:14:53 03/11/26 06:31:47', '06:17:25 04/11/26 18:23:51 04/11/26 12:06:26',
  'הודפס ביום שלישי 08 דצמבר 2026 בשעה 09:03', 'מיום ראשון 01 נובמבר 2026 00:00:00', '06:37:13 05/11/26 18:41:33 05/11/26 12:04:20', '07:21:48 06/11/26 16:21:55 06/11/26 09:00:07',
  '05:56:27 08/11/26 18:02:22 08/11/26 12:05:55', '06:44:40 10/11/26 16:00:28 10/11/26 09:15:48', '06:55:36 12/11/26 15:05:48 12/11/26 08:10:12', '06:40:40 13/11/26 14:45:08 13/11/26 08:04:28',
  '07:02:30 17/11/26 13:35:15 17/11/26 06:32:45', '07:27:51 18/11/26 14:03:25 18/11/26 06:35:34', '06:10:31 19/11/26 18:16:04 19/11/26 12:05:33', '06:16:45 20/11/26 16:26:47 20/11/26 10:10:02',
  '06:23:49 25/11/26 18:19:04 25/11/26 11:55:15', 'סה"כ שעות למריה גמאל 85:38:37 יום 14'];
test('punch-clock receipt: 13 shifts, the 16-second punch left out, total as printed', () => {
  const p = A.punches(RECEIPT);
  assert.equal(p.rows.length, 13);
  assert.equal(p.stray.length, 2);
  assert.equal(p.name, 'מריה גמאל');
  assert.equal(p.printed, 85 * 3600 + 38 * 60 + 37);
  assert.equal(p.rows.reduce((x, r) => x + r.sec, 0), 85 * 3600 + 38 * 60 + 21);   /* printed total minus the 16 seconds */
});
test('punches in any order (text copied column by column)', () => {
  const cells = RECEIPT.flatMap(l => l.match(/\d{2}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2}/g) || []);
  const shuffled = [...cells.filter((_, i) => i % 2), ...cells.filter((_, i) => !(i % 2))];
  assert.equal(A.punches(shuffled).rows.length, 13);
});
test('a shift past midnight and a missing exit', () => {
  const p = A.punches(['01/12/26 22:00 02/12/26 06:00', '03/12/26 08:00', '04/12/26 08:00 04/12/26 16:30']);
  assert.equal(p.rows.length, 2); assert.equal(p.rows[0].outM - p.rows[0].inM, 480); assert.equal(p.stray.length, 1);
});

test('payslip names from מיכפל (ג.כ.): surname first, apostrophes, one letter apart', () => {
  const L = ['מאיה אדולאי', 'מגד חתר', 'נור בים', "ג'יזל חאג", 'אלכסנדרה אושר'];
  assert.equal(A.matchEmp('אזולאי מאיה', L), 'מאיה אדולאי');
  assert.equal(A.matchEmp("חתר מג'ד", L), 'מגד חתר');
  assert.equal(A.matchEmp('ביים נור', L), 'נור בים');
  assert.equal(A.matchEmp("חאג' ג'יזיל", L), "ג'יזל חאג");
  assert.equal(A.matchEmp('לוי הילה ליז', L), '');
  assert.equal(A.safeName("אבו שקארה ג'וליאן"), 'אבו שקארה ג׳וליאן');
});
