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

/* ---- the reconciliation overhaul: last 4 digits, VAT on missing documents, duplicates, several-to-one, postdated checks, balance checks, pages ---- */
test('refMatch: the last 4 digits of a document number decide', () => {
  const r = refs => ({ refs });
  assert.equal(R.refMatch(r(['12345']), r(['2345'])), true);    // 00012345 printed as 2345
  assert.equal(R.refMatch(r(['912345']), r(['812345'])), true); // a prefix the other program adds
  assert.equal(R.refMatch(r(['12345']), r(['12346'])), false);
  assert.equal(R.refMatch(r(['345']), r(['12345'])), true);     // 3 digits: the end of the other
  assert.equal(R.refMatch(r(['1345']), r(['2345'])), false);
});

test('kind: a tax invoice-receipt is an invoice (it carries VAT)', () => {
  const L = R.fromSheet([H, ['01/11/2026', '4321', 'חשבונית מס קבלה', '', '590.00', '']]);
  assert.equal(L.rows[0].kind, 'inv');
});

test('reconcile: invoices and credit notes missing on our side, with the VAT in them', () => {
  const A = R.fromSheet([H, ['05/11/2026', '20011', 'חשבונית', '', '1,180.00', '']]);
  const B = R.fromSheet([H,
    ['05/11/2026', '9020011', 'חשבונית מס', '1,180.00', '', ''],  // same document, longer number: last 4 digits
    ['10/11/2026', '20012', 'חשבונית מס', '2,360.00', '', ''],
    ['12/11/2026', '20013', 'חשבונית מס', '590.00', '', ''],
    ['15/11/2026', '30001', 'חשבונית זיכוי', '', '118.00', '']]);
  const x = R.reconcile(A, B, 20261130);
  assert.equal(x.pairs, 1);
  assert.deepEqual(plain(x.missing.inv.map(r => r.no)), ['20012', '20013']);
  assert.equal(x.missing.invSum, 2950);
  assert.equal(x.missing.invVat, 450);          // 2,950 × 18/118
  assert.deepEqual(plain(x.missing.credit.map(r => r.no)), ['30001']);
  assert.equal(x.missing.creditVat, 18);
  assert.equal(x.check, 0);
  assert.equal(R.vatIn({ delta: 117, date: 20241231 }), 17); // 17% before 2025
});

test('reconcile: a document entered twice is flagged even when one copy is matched', () => {
  const A = R.fromSheet([H, ['01/11/2026', '5555', 'חשבונית', '', '400.00', ''], ['03/11/2026', '5555', 'חשבונית', '', '400.00', '']]);
  const B = R.fromSheet([H, ['01/11/2026', '5555', 'חשבונית', '400.00', '', '']]);
  const x = R.reconcile(A, B, 20261130);
  assert.equal(x.dups.a.length, 1);
  assert.equal(x.dups.a[0].length, 2);
  assert.equal(x.onlyA.length, 1);
  assert.equal(x.onlyA[0].dup, true);
  assert.equal(x.dups.b.length, 0);
});

test('reconcile: one payment on their side = two checks on ours', () => {
  const A = R.fromSheet([H,
    ['01/11/2026', '7001', 'חשבונית', '', '3,000.00', ''],
    ['10/11/2026', '80001', 'שיק', '1,200.00', '', ''],
    ['10/11/2026', '80002', 'שיק', '1,800.00', '', '']]);
  const B = R.fromSheet([H,
    ['01/11/2026', '7001', 'חשבונית', '3,000.00', '', ''],
    ['12/11/2026', '444', 'קבלה', '', '3,000.00', '']]);
  const x = R.reconcile(A, B, 20261130);
  assert.equal(x.multi.length, 1);
  assert.equal(x.multi[0].a.length, 2);
  assert.equal(x.onlyA.length + x.onlyB.length, 0);
  assert.equal(x.check, 0);
});

test('reconcile: our postdated check that clears after the day is a timing difference too', () => {
  const A = R.fromSheet(['תאריך,תאריך ערך,אסמכתא,פרטים,חובה,זכות'.split(','),
    ['05/10/2026', '', '1001', 'חשבונית', '', '500.00'],
    ['25/10/2026', '15/12/2026', '9001', 'שיק', '500.00', '']]);
  const B = R.fromSheet([H, ['05/10/2026', '1001', 'חשבונית', '500.00', '', '']]);
  const x = R.reconcile(A, B, 20261031);
  const l = x.lines.find(l => l.k === 'aLate');
  assert.ok(l);
  assert.equal(l.items[0].no, '9001');
  assert.equal(x.postdated.a.length, 1);
  assert.equal(x.check, 0);
});

test('audit: a printed balance that does not follow is a reading mistake or a missing line', () => {
  const L = R.fromSheet([H,
    ['', '', 'יתרת פתיחה', '', '', 100],
    ['01/11/2026', '1', 'חשבונית', 50, '', 150],
    ['02/11/2026', '2', 'חשבונית', 30, '', 190],   // should be 180: 10 missing
    ['03/11/2026', '3', 'חשבונית', 10, '', 200]]);
  assert.equal(L.breaks.length, 1);
  assert.equal(L.breaks[0].row.no, '2');
  assert.equal(L.breaks[0].diff, 10);
  assert.equal(L.closeStated, 200);
  assert.equal(L.closeCalc, 190);
});

test('fromSheet: a balance printed credit-positive is turned to our sign', () => {
  const L = R.fromSheet([H,
    ['', '', 'יתרת פתיחה', '', '', 100],              // 100 credit
    ['01/11/2026', '1', 'חשבונית', '', 50, 150],
    ['02/11/2026', '2', 'תשלום', 30, '', 120]]);
  assert.equal(L.opening, -100);
  assert.equal(L.breaks.length, 0);
  assert.equal(R.balAt(L, 99991231), -120);
});

test('merge: photos of one ledger, a repeated line dropped, a missing page found', () => {
  const p1 = R.fromJson({ opening: 0, rows: [
    { date: '01/11/2026', number: '1001', details: 'חשבונית', debit: 100, balance: 100 },
    { date: '02/11/2026', number: '1002', details: 'חשבונית', debit: 200, balance: 300 }] });
  const p2 = R.fromJson({ opening: 300, closing: 450, rows: [
    { date: '02/11/2026', number: '1002', details: 'חשבונית', debit: 200, balance: 300 }, // the photo repeats the last line
    { date: '05/11/2026', number: '1003', details: 'חשבונית', debit: 150, balance: 450 }] });
  const M = R.merge([p1, p2]);
  assert.equal(M.rows.length, 3);
  assert.deepEqual(plain(M.overlaps), [{ page: 2, n: 1 }]);
  assert.equal(M.breaks.length, 0);
  assert.equal(M.closeStated, 450);
  const p3 = R.fromJson({ opening: 900, rows: [{ date: '20/11/2026', number: '1009', details: 'חשבונית', debit: 50, balance: 950 }] });
  const G = R.merge([p1, p3]);            // a page between them is missing
  assert.equal(G.breaks.length, 1);
  assert.equal(G.breaks[0].row.first, true);
  assert.equal(G.breaks[0].diff, 600);
});

test('fromJson: document type, unsure lines and the printed closing balance', () => {
  const L = R.fromJson({ opening: 0, closing: 999, rows: [
    { date: '01/11/2026', number: '12', doc_type: 'חשבונית זיכוי', details: 'החזר', credit: 10, balance: -10, unsure: true }] });
  assert.equal(L.rows[0].kind, 'credit');
  assert.equal(L.rows[0].unsure, true);
  assert.equal(L.breaks.length, 1);
  assert.equal(L.breaks[0].close, true);
});

test('typeOf: what a bookkeeper would call each line', () => {
  const t = (text, delta = 100, kind = '') => R.typeOf({ text, delta, kind });
  assert.equal(t('חשבונית מס 1234').label, 'חשבונית מס');
  assert.equal(t('חש 3319969').sure, false);                       // a short code is a guess
  assert.equal(t('חשבונית זיכוי 55').t, 'credit');
  assert.equal(t('ביטול יתרה').t, 'close');
  assert.equal(t('ב.יתרה 172045').t, 'close');
  assert.equal(t('צק שחוזר- מזרחי').t, 'bounce');
  assert.equal(t('מיון תשלום 402486').t, 'move');
  assert.equal(t('RC259006786 פריסת חורף קופה ראשית').label, 'פריסת תשלומים');
  assert.equal(t('מכר 12.24').t, 'sell');
  assert.equal(t('כלום', 0).t, 'zero');
  assert.equal(t('', 50, 'pay').label, 'כנראה תשלום');
});

test('reconcile: lines of 0 are left out and reported', () => {
  const A = R.fromSheet([H, ['01/10/2026', '1001', 'חשבונית', 500, '', 500], ['02/10/2026', '1002', 'חשבונית', '0.00', '', 500]]);
  const B = R.fromSheet([H, ['01/10/2026', '1001', 'חשבונית', '', 500, -500]]);
  const x = R.reconcile(A, B, 20261031);
  assert.equal(x.zeros.a.length, 1);
  assert.equal(x.check, 0);
  assert.ok(!x.lines.some(l => l.items.some(r => Math.abs(r.delta) < 0.005)));
});

test('analyze: open invoices by age, balance write-offs, kinds of movement', () => {
  const L = R.fromSheet([H,
    ['01/01/2026', '1001', 'חשבונית', 1000, '', 1000],
    ['15/01/2026', '1002', 'חשבונית', 500, '', 1500],
    ['01/02/2026', '7001', 'העברה בנקאית', '', 1000, 500],
    ['20/04/2026', '1003', 'חשבונית', 300, '', 800],
    ['30/04/2026', '', 'ביטול יתרה', '', 0.4, 799.6],
    ['30/04/2026', '1004', 'חשבונית', '0.00', '', 799.6]
  ]);
  const A = R.analyze(L, 20260430);
  assert.equal(A.zeros.length, 1);
  assert.equal(A.openSum, 799.6);
  assert.equal(A.payDays, 31);                                       // invoice 1/1 paid 1/2
  assert.ok(A.types.some(g => g.t === 'close'));
  assert.ok(A.notes.some(n => /ביטולי יתרה/.test(n.text)));
  assert.equal(A.buckets[3].sum, 499.6);                             // 1/15 invoice, less the 0.40 written off, older than 90 days
});

test('analyze: a balance write-off above 100 is flagged; checks by number and due date', () => {
  const HV = ['תאריך', 'תאריך ערך', 'אסמכתא', 'פרטים', 'חובה', 'זכות'];
  const L = R.fromSheet([HV,
    ['01/01/2026', '', '1001', 'חשבונית', 20000, ''],
    ['05/01/2026', '05/02/2026', '50101', 'שיק', '', 1000],
    ['05/01/2026', '05/03/2026', '50102', 'שיק', '', 1000],
    ['05/01/2026', '05/04/2026', '50103', 'שיק', '', 1000],
    ['05/01/2026', '05/05/2026', '50105', 'שיק', '', 1000],   // 50104 missing
    ['10/01/2026', '', '', 'ביטול יתרה', '', 350]
  ]);
  const A = R.analyze(L, 20260331);
  assert.ok(A.notes.some(n => n.lvl === 'bad' && /ביטול יתרה/.test(n.text) && /100/.test(n.text)));
  const C = A.cheques;
  assert.equal(C.n, 4);
  assert.deepEqual(plain(C.missing), [50104]);
  assert.equal(C.post.n, 4);
  assert.equal(C.notYet.n, 2);                                       // due in April and May
  assert.equal(C.series.length, 1);
  assert.equal(C.series[0].n, 4);
});

test('reconcile: write-offs above 100 get their own line', () => {
  const A = R.fromSheet([H, ['01/10/2026', '1001', 'חשבונית', 500, '', 500]]);
  const B = R.fromSheet([H, ['01/10/2026', '1001', 'חשבונית', '', 500, -500], ['05/10/2026', '', 'ביטול יתרה', 250, '', -250]]);
  const x = R.reconcile(A, B, 20261031);
  assert.ok(x.lines.some(l => l.k === 'bWo' && l.items.length === 1));
  assert.ok(!x.lines.some(l => l.k === 'bAdj'));
  assert.equal(x.check, 0);
});
