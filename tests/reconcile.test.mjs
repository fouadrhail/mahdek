// Ledger reconciliation engine (js/reconcile-engine.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, plain } from './load.mjs';

const R = load('reconcile-engine.js', 'MhRec');

test('money: amounts as ledgers print them', () => {
  assert.equal(R.money('1,234.50'), 1234.5);
  assert.equal(R.money('₪1,234.50'), 1234.5);        // ₪ attached to the amount
  assert.equal(R.money('1,234.50 ₪'), 1234.5);
  assert.equal(R.money('‏1,234.50‎'), 1234.5); // direction marks around it
  assert.equal(R.money('(100.00)'), -100);           // brackets = negative
  assert.equal(R.money('100.00-'), -100);            // trailing minus
  assert.equal(R.money('-100.00'), -100);
  assert.equal(R.money('12.5'), 12.5);               // one decimal
  assert.equal(R.money('100'), null);                // no decimals: a number, not an amount
  assert.equal(R.money('12/10/2026'), null);
  assert.equal(R.money('abc'), null);
});

test('date: day first, two- or four-digit years', () => {
  assert.equal(R.date('05/11/2026'), 20261105);
  assert.equal(R.date('5.11.26'), 20261105);
  assert.equal(R.date('31/13/2026'), null);
  assert.equal(R.date('1,234.50'), null);
  assert.equal(R.dstr(20261105), '05/11/2026');
});

const H = ['תאריך', 'אסמכתא', 'פרטים', 'חובה', 'זכות', 'יתרה'];

test('fromSheet: debit/credit columns, opening balance, totals skipped', () => {
  const L = R.fromSheet([
    ['כרטסת ספק', null], H,
    ['', '', 'יתרת פתיחה', '', '', 300],
    ['05/10/2026', '1001', 'חשבונית', '', '1,180.00', -880],
    ['20/10/2026', '5001', 'העברה בנקאית', 1180, '', 300],
    ['', '', 'סה"כ', 1180, 1180, 300]
  ]);
  assert.equal(L.opening, 300);
  assert.deepEqual(plain(L.rows.map(r => [r.date, r.delta, r.no, r.kind])), [
    [20261005, -1180, '1001', 'inv'],
    [20261020, 1180, '5001', 'pay']
  ]);
});

test('fromSheet: other opening wording and Excel serial dates', () => {
  const L = R.fromSheet([H, ['', '', 'יתרה קודמת', '', '', 50], [46361, 'IN12345', 'חשבונית', 100, '', 150]]);
  assert.equal(L.opening, 50);
  assert.equal(L.rows[0].date, 20261205); // Excel serial 46361 = 5 Dec 2026
  assert.equal(L.rows[0].delta, 100);
});

test('fromSheet: a file without a header is not a ledger', () => {
  assert.equal(R.fromSheet([['a', 'b'], [1, 2]]), null);
});

test('fromJson: Claude reading of a ledger', () => {
  const L = R.fromJson({ opening: 10, rows: [{ date: '01/11/2026', number: '777', details: 'חשבונית', debit: 5, credit: null, balance: 15 }] });
  assert.equal(L.mode, 'claude');
  assert.equal(L.opening, 10);
  assert.equal(L.rows[0].delta, 5);
});

// ours (the supplier's card in our books) and theirs (our card in the supplier's books)
const ours = () => R.fromSheet([H,
  ['05/10/2026', '1001', 'חשבונית', '', '1180.00', ''],
  ['12/10/2026', '1002', 'חשבונית', '', '2000.00', ''],
  ['20/10/2026', '5001', 'העברה', '1180.00', '', ''],
  ['25/10/2026', '1003', 'חשבונית', '', '1000.00', ''],
  ['28/10/2026', '1004', 'חשבונית', '', '1234.00', ''],
  ['30/10/2026', '1005', 'חשבונית', '', '500.00', '']
]);
const theirs = () => R.fromSheet([H,
  ['05/10/2026', '1001', 'חשבונית', '1180.00', '', ''],
  ['12/10/2026', '1002', 'חשבונית', '2000.00', '', ''],
  ['21/10/2026', '5001', 'קבלה העברה', '', '1180.00', ''],
  ['25/10/2026', '1003', 'חשבונית', '1180.00', '', ''],   // VAT: 1000 + 18%
  ['28/10/2026', '1004', 'חשבונית', '1243.00', '', ''],   // typo: 1234 -> 1243
  ['30/10/2026', '1005', 'זיכוי', '', '500.00', ''],      // a credit note where we have an invoice
  ['31/10/2026', '1006', 'חשבונית', '750.00', '', ''],    // only in their books
  ['31/10/2026', '1002', 'חשבונית', '2000.00', '', '']    // entered twice by them
]);

test('reconcile: matches, explains and balances', () => {
  const x = R.reconcile(ours(), theirs(), 20261031);
  assert.equal(x.s, -1, 'their books are the mirror image of ours');
  assert.equal(x.pairs, 3);
  const why = Object.fromEntries(x.mism.map(m => [m.a.no, [m.type, m.why]]));
  assert.equal(why['1005'][0], 'flip');
  assert.match(why['1005'][1], /אצלם רשום כזיכוי/);
  assert.equal(why['1003'][0], 'amt');
  assert.match(why['1003'][1], /מע"מ \(18%\)/);
  assert.equal(why['1004'][0], 'amt');
  assert.match(why['1004'][1], /טעות הקלדה/);
  const onlyB = plain(x.onlyB.map(r => [r.no, r.kind, !!r.dup]));
  assert.deepEqual(onlyB.sort(), [['1002', 'inv', true], ['1006', 'inv', false]]);
  assert.equal(x.onlyA.length, 0);
  assert.equal(x.check, 0, 'the explanation adds up to the difference between the balances');
});

test('reconcile: a payment that clears after the end date is a timing difference', () => {
  const A = R.fromSheet([H, ['05/10/2026', '1001', 'חשבונית', '', '500.00', '']]);
  const B = R.fromSheet(['תאריך,תאריך ערך,אסמכתא,פרטים,חובה,זכות'.split(','),
    ['05/10/2026', '', '1001', 'חשבונית', '500.00', ''],
    ['29/10/2026', '05/11/2026', '9001', 'שיק', '', '500.00']]);
  const x = R.reconcile(A, B, 20261031);
  const late = x.lines.find(l => l.k === 'bLate');
  assert.ok(late, 'the late check is listed apart');
  assert.equal(late.items[0].no, '9001');
  assert.equal(x.check, 0);
});

test('reconcile: an entry and its reversal on one side cancel out', () => {
  const A = R.fromSheet([H, ['05/10/2026', '1001', 'חשבונית', '', '300.00', ''], ['06/10/2026', '1001', 'ביטול חשבונית', '300.00', '', '']]);
  const B = R.fromSheet([H, ['01/10/2026', '1', 'חשבונית', '10.00', '', '']]);
  const x = R.reconcile(A, B, 20261031);
  const c = x.lines.find(l => l.k === 'xCancel');
  assert.ok(c);
  assert.equal(c.items.length, 2);
  assert.equal(c.sum, 0);
});

/* PDF: text items as pdf.js gives them (x from the left, y from the bottom), Hebrew right to left */
function pdfLine(y, cells) { // cells: [x, text]
  return cells.map(([x, s]) => ({ p: 1, x, y, w: 30, s }));
}
test('fromItems: a PDF ledger with a running balance column', () => {
  const items = [
    ...pdfLine(800, [[500, 'כרטסת'], [450, 'הנהלת'], [400, 'חשבונות']]),
    ...pdfLine(780, [[400, 'פרטים'], [200, 'חובה'], [150, 'זכות'], [50, 'יתרה']]),
    ...pdfLine(760, [[400, 'יתרת'], [370, 'פתיחה'], [50, '₪1,000.00']]),
    ...pdfLine(740, [[500, '01/11/2026'], [400, 'חשבונית'], [300, '2001'], [200, '₪250.00'], [50, '₪1,250.00']]),
    ...pdfLine(720, [[500, '10/11/2026'], [400, 'קבלה'], [300, '7001'], [150, '1,000.00'], [50, '250.00']]),
    ...pdfLine(700, [[500, '15/11/2026'], [400, 'חשבונית'], [300, '2002'], [200, '99.5'], [50, '349.50']]),
    ...pdfLine(680, [[400, 'סה"כ'], [200, '349.50'], [150, '1,000.00']])
  ];
  const L = R.fromItems(items);
  assert.equal(L.mode, 'balance');
  assert.equal(L.opening, 1000);
  assert.deepEqual(plain(L.rows.map(r => [r.date, r.delta, r.no, r.kind])), [
    [20261101, 250, '2001', 'inv'],
    [20261110, -1000, '7001', 'pay'],
    [20261115, 99.5, '2002', 'inv']
  ]);
  assert.equal(L.quality, 1);
});

test('balAt: balance on a given day', () => {
  const L = ours();
  assert.equal(R.balAt(L, 20261012), -3180);
  assert.equal(R.balAt(L, 20261031), -4734);
});

test('reconcile: the matched entries come back too', () => {
  const x = R.reconcile(ours(), theirs(), 20261031);
  assert.equal(x.matched.length, x.pairs);
  assert.deepEqual(plain(x.matched.map(([a, b]) => [a.no, b.no])).sort(), [['1001', '1001'], ['1002', '1002'], ['5001', '5001']]);
});

test('summaryText: what Claude is given to explain the gaps', () => {
  const x = R.reconcile(ours(), theirs(), 20261031);
  const t = R.summaryText(x, { bInv: ['חשבוניות שרשומות אצלם וחסרות אצלנו'], mAmt: ['אותה תנועה בסכום שונה'] }, 1);
  assert.match(t, /^התאמת כרטסות ליום 31\/10\/2026/);
  assert.match(t, /## חשבוניות שרשומות אצלם וחסרות אצלנו \(2 תנועות/);
  assert.match(t, /- ועוד 1 תנועות/);            // the cap per group
  assert.match(R.summaryText(x, {}), /אולי רישום כפול/);
  assert.match(t, /ההתאמה סגורה/);
  assert.match(t, /## mFlip/);                    // a group without a label keeps its key
});

test('a Hebrew CSV ledger (UTF-8, no BOM) is read with the payroll CSV reader', () => {
  const P = load('payroll-engine.js', 'MhPay');
  const bytes = new TextEncoder().encode('תאריך,אסמכתא,פרטים,חובה,זכות\n05/10/2026,1001,חשבונית,,"1,180.00"\n20/10/2026,5001,העברה,1180.00,\n');
  const L = R.fromSheet(P.csvRows(bytes.buffer));
  assert.ok(L, 'the header is found');
  assert.deepEqual(plain(L.rows.map(r => [r.date, r.delta, r.no])), [[20261005, -1180, '1001'], [20261020, 1180, '5001']]);
});
