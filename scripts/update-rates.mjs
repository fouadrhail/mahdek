// Daily: fetch the Bank of Israel representative rates, the interest rate and the CPI, and save data/rates.json.
// Each source is independent: if one fails, its previous value is kept.
import fs from 'fs';
const FILE = new URL('../data/rates.json', import.meta.url);
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const BOI = 'https://edge.boi.gov.il/FusionEdgeServer/sdmx/v2/data/dataflow/BOI.STATISTICS/';
const log = (...a) => console.log(...a);

export function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some(c => c !== '')) rows.push(row); row = []; }
    else cell += ch;
  }
  row.push(cell); if (row.some(c => c !== '')) rows.push(row);
  const head = (rows.shift() || []).map(h => h.replace(/^﻿/, '').trim());
  return rows.map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] || '').trim()])));
}
// newest observation per series: {seriesText, date, value}
export function latest(rows) {
  const out = {};
  for (const r of rows) {
    const date = r.TIME_PERIOD || r.time_period || '';
    const value = parseFloat(String(r.OBS_VALUE || r.obs_value || '').replace(',', '.'));
    if (!date || !isFinite(value)) continue;
    const key = r.SERIES_CODE || r.SERIES_KEY || Object.values(r).join('|');
    if (!out[key] || out[key].date < date) out[key] = { key, text: Object.values(r).join('|'), date, value };
  }
  return Object.values(out);
}
async function get(url, type = 'text') {
  const res = await fetch(url, { headers: { 'User-Agent': 'mahdek-rates (github.com/fouadrhail/mahdek)' } });
  if (!res.ok) throw new Error(res.status + ' ' + url);
  return type === 'json' ? res.json() : res.text();
}

async function fx() {
  const urls = [
    BOI + 'EXR/1.0/RER_USD_ILS,RER_EUR_ILS?format=csv&lastNObservations=1',
    BOI + 'EXR/1.0/?c%5BBASE_CURRENCY%5D=USD,EUR&c%5BCOUNTER_CURRENCY%5D=ILS&format=csv&lastNObservations=1'
  ];
  for (const u of urls) {
    try {
      const obs = latest(parseCsv(await get(u)));
      for (const cur of ['USD', 'EUR']) {
        const o = obs.filter(o => o.text.includes(cur) && (o.text.includes('RER_') || !obs.some(x => x.text.includes('RER_'))) && o.value > 0.5 && o.value < 20)
                     .sort((a, b) => b.date.localeCompare(a.date))[0];
        if (o) data.fx[cur] = { rate: +o.value.toFixed(3), date: o.date.slice(0, 10) };
      }
      if (data.fx.USD && data.fx.EUR) { log('fx ok', data.fx); return; }
    } catch (e) { log('fx failed:', e.message); }
  }
}

async function interest() {
  const urls = [
    BOI + 'BR/1.0/MNT_RIB_BOI_D?format=csv&lastNObservations=120',
    BOI + 'BR/1.0/?format=csv&lastNObservations=120'
  ];
  for (const u of urls) {
    try {
      const rows = parseCsv(await get(u));
      const obs = latest(rows).filter(o => o.value >= 0 && o.value < 20 && Math.abs(o.value * 4 - Math.round(o.value * 4)) < 1e-6);
      const o = obs.find(o => /RIB_BOI/.test(o.text)) || (obs.length === 1 ? obs[0] : null);
      if (o) {
        if (o.value !== data.boi.rate) {
          // the rate has changed: in effect since the first day of the current run of the new value
          const hist = rows.filter(r => (r.SERIES_CODE || r.SERIES_KEY || Object.values(r).join('|')) === o.key)
            .map(r => ({ d: (r.TIME_PERIOD || '').slice(0, 10), v: parseFloat(String(r.OBS_VALUE || '').replace(',', '.')) }))
            .filter(x => x.d && isFinite(x.v)).sort((a, b) => a.d.localeCompare(b.d));
          let since = o.date.slice(0, 10);
          for (let i = hist.length - 1; i >= 0 && hist[i].v === o.value; i--) since = hist[i].d;
          data.boi.rate = o.value; data.boi.since = since;
        }
        data.boi.auto = true; log('interest ok', data.boi); return;
      }
    } catch (e) { log('interest failed:', e.message); }
  }
  log('interest: kept', data.boi.rate);
}

// first object anywhere that has year, month and percent
function findObs(x) {
  if (!x || typeof x !== 'object') return null;
  if ('year' in x && 'month' in x && ('percent' in x || 'percentYear' in x)) return x;
  for (const v of Array.isArray(x) ? x : Object.values(x)) { const f = findObs(v); if (f) return f; }
  return null;
}
async function cpi() {
  try {
    const j = await get('https://api.cbs.gov.il/index/data/price?id=120010&format=json&download=false&last=1&lang=he', 'json');
    const o = findObs(j);
    if (o && isFinite(+o.percent)) {
      data.cpi = { month: `${o.year}-${String(o.month).padStart(2, '0')}`, change: +o.percent, yearly: isFinite(+o.percentYear) ? +o.percentYear : null };
      log('cpi ok', data.cpi);
    } else log('cpi: unexpected shape', JSON.stringify(j).slice(0, 300));
  } catch (e) { log('cpi failed:', e.message); }
}

/* ---- interest decision dates ----
   The Bank of Israel publishes the year's decision dates in advance. Known dates are kept in boi.schedule
   (a seed list here, plus whatever its schedule pages list), and boi.next is always the first one from today on. */
const SEED_DECISIONS = ['2027-01-04']; // from the Nov 23 2026 press release ("the next decision ... Monday, January 4, 2027")
const HE_MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const EN_MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const valid = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d; };
// every date written on a page: 4.1.2027, 04/01/2027, 4 בינואר 2027, 4 ינואר 2027, January 4, 2027, 4 January 2027
export const decodeEntities = h => String(h).replace(/&#x([0-9a-f]+);/gi, (_, x) => String.fromCodePoint(parseInt(x, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&quot;/g, '"').replace(/&amp;/g, '&');
export function parseDecisionDates(html) {
  const text = decodeEntities(html).replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ');
  const out = new Set();
  const add = (y, m, d) => { y = +y; m = +m; d = +d; if (y < 100) y += 2000; if (y >= 2020 && y <= 2100 && valid(y, m, d)) out.add(iso(y, m, d)); };
  for (const m of text.matchAll(/(?<!\d)(\d{1,2})[./](\d{1,2})[./](\d{4}|\d{2})(?!\d)/g)) add(m[3], m[2], m[1]);
  for (const m of text.matchAll(/(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/g)) add(m[1], m[2], m[3]);
  const he = HE_MONTHS.join('|');
  for (const m of text.matchAll(new RegExp(`(?<!\\d)(\\d{1,2})\\s+(?:ב|ל)?(${he})\\s*,?\\s*(\\d{4})`, 'g'))) add(m[3], HE_MONTHS.indexOf(m[2]) + 1, m[1]);
  const en = EN_MONTHS.join('|');
  for (const m of text.matchAll(new RegExp(`(${en})\\s+(\\d{1,2}),?\\s+(\\d{4})`, 'gi'))) add(m[3], EN_MONTHS.indexOf(m[1].toLowerCase()) + 1, m[2]);
  for (const m of text.matchAll(new RegExp(`(?<!\\d)(\\d{1,2})\\s+(${en}),?\\s+(\\d{4})`, 'gi'))) add(m[3], EN_MONTHS.indexOf(m[2].toLowerCase()) + 1, m[1]);
  return [...out].sort();
}
// the schedule page is a table: rate announcement | effective date | liquidity period | forecast | press conference.
// The decision is the first date in each row; the other columns are not decisions.
export function parseSchedule(html) {
  const out = new Set();
  for (const row of decodeEntities(html).split(/<tr[\s>]/i).slice(1)) {
    const cells = row.split(/<\/tr>/i)[0];
    const first = /(?<!\d)(\d{1,2})[./](\d{1,2})[./](\d{4})(?!\d)/.exec(cells.replace(/<[^>]+>/g, ' '));
    if (first) parseDecisionDates(first[0]).forEach(d => out.add(d));
  }
  return [...out].sort();
}
// the first decision on or after today (Israel date)
export function nextDecision(schedule, today) {
  return [...new Set(schedule)].sort().find(d => d >= today) || null;
}
const israelToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date());
async function decisions() {
  const today = israelToday(), y = +today.slice(0, 4);
  const found = new Set();
  for (const yy of [y - 1, y, y + 1]) {
    const u = `https://www.boi.org.il/bank-of-israel/${yy}-${yy + 1}-interest-rate-dates/`;
    try {
      const dates = parseSchedule(await get(u));
      if (dates.length >= 4) { dates.forEach(d => found.add(d)); log('decisions from', u, dates.join(' ')); }
      else log('decisions: no table in', u);
    } catch (e) { log('decisions page failed:', e.message); }
  }
  // the pages are the source; without them, keep what is known
  const known = found.size ? new Set([...found, ...SEED_DECISIONS]) : new Set([...(data.boi.schedule || []), ...SEED_DECISIONS]);
  data.boi.schedule = [...known].filter(d => d >= iso(y - 1, 1, 1)).sort();
  data.boi.next = nextDecision(data.boi.schedule, today);
  log('next decision', data.boi.next);
}

/* ---- CPI index history (for the indexation calculator) ----
   The CBS gives each month's index in the base in force at the time ("2024 ממוצע" from January 2025, "2022 ממוצע" before).
   A base "average of year Y = 100" is linked to the base before it by the average of year Y's twelve months in that older base,
   which is how the CBS defines the new base. All months are chained into the newest base, so any two months can be compared.
   (If the CBS ever gives a month in both bases, that month links them directly.) */
function collectObs(x, out = []) {
  if (!x || typeof x !== 'object') return out;
  if ('year' in x && 'month' in x && !Array.isArray(x)) { out.push(x); return out; }
  for (const v of Array.isArray(x) ? x : Object.values(x)) collectObs(v, out);
  return out;
}
function basesOf(o) { // every {baseDesc, value} inside one observation
  const out = {};
  const walk = v => { if (!v || typeof v !== 'object') return; if ('baseDesc' in v && isFinite(+v.value) && +v.value > 0) out[v.baseDesc] = +v.value; else Object.values(v).forEach(walk); };
  walk(o); return out;
}
export function chainIndex(json) {
  const obs = collectObs(json).map(o => ({ month: `${o.year}-${String(o.month).padStart(2, '0')}`, bases: basesOf(o) }))
    .filter(o => Object.keys(o.bases).length);
  if (!obs.length) return null;
  const months = new Map(); obs.forEach(o => months.set(o.month, { ...(months.get(o.month) || {}), ...o.bases }));
  const list = [...months].sort((a, b) => a[0].localeCompare(b[0]));
  const count = {}; list.forEach(([, b]) => Object.keys(b).forEach(k => { count[k] = (count[k] || 0) + 1; }));
  const base = Object.keys(list[list.length - 1][1]).sort((a, b) => count[a] - count[b])[0];
  const yearOf = k => { const m = /(\d{4})/.exec(k); return m ? +m[1] : null; };
  // the average of year y's months in base k, when all twelve are there
  const avgYear = (k, y) => { const v = list.filter(([m, b]) => +m.slice(0, 4) === y && b[k] != null).map(([, b]) => b[k]); return v.length === 12 ? v.reduce((t, x) => t + x, 0) / 12 : null; };
  const factor = { [base]: 1 }; // a value in base k times factor[k] = the value in the newest base
  const learn = b => {
    Object.keys(b).forEach(k => { // a month given in two bases links them
      if (factor[k] != null) return; const kn = Object.keys(b).find(x => factor[x] != null); if (kn) factor[k] = factor[kn] * b[kn] / b[k]; });
    Object.keys(b).forEach(k => { // the base year's average
      if (factor[k] != null) return;
      for (const n of Object.keys(factor)) { const y = yearOf(n); const avg = y && avgYear(k, y); if (avg) { factor[k] = factor[n] * 100 / avg; return; } } });
  };
  const out = [];
  for (let i = list.length - 1; i >= 0; i--) {
    const [month, b] = list[i];
    learn(b);
    const k = Object.keys(b).find(x => factor[x] != null);
    if (k == null) break; // a gap in the chain: stop at what is reliable
    out.push({ month, value: Math.round(b[k] * factor[k] * 1000) / 1000 });
  }
  return { base, months: out.reverse() };
}
async function cpiHistory() {
  // the CBS answers in pages of 100 months: follow paging.next_url
  try {
    const pages = []; let url = 'https://api.cbs.gov.il/index/data/price?id=120010&format=json&download=false&last=300&lang=he';
    for (let i = 0; url && i < 5; i++) {
      const j = await get(url, 'json'); pages.push(j);
      const next = j && j.paging && j.paging.next_url;
      url = next && /^https:\/\/api\.cbs\.gov\.il\//.test(next) ? next : null;
    }
    const c = chainIndex(pages);
    if (c && c.months.length >= 12) { data.cpiIndex = c; log('cpi index ok', c.base, c.months.length, 'months from', c.months[0].month); }
    else log('cpi index: no chain');
  } catch (e) { log('cpi index failed:', e.message); }
}

/* the Bank of Israel rate since 2000, as the days it changed: [{from:'YYYY-MM-DD', rate}] (for interest over long periods) */
export function changePoints(rows) {
  const obs = rows.map(r => ({ d: (r.TIME_PERIOD || r.time_period || '').slice(0, 10), v: parseFloat(String(r.OBS_VALUE || r.obs_value || '').replace(',', '.')) }))
    .filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x.d) && isFinite(x.v) && x.v >= 0 && x.v < 30).sort((a, b) => a.d.localeCompare(b.d));
  const out = [];
  for (const o of obs) if (!out.length || out[out.length - 1].rate !== o.v) out.push({ from: o.d, rate: o.v });
  return out;
}
async function boiHistory() {
  try {
    const rows = parseCsv(await get(BOI + 'BR/1.0/MNT_RIB_BOI_D?format=csv&startPeriod=2000-01-01'));
    const h = changePoints(rows.filter(r => /RIB_BOI/.test(Object.values(r).join('|')) || !rows.some(x => /RIB_BOI/.test(Object.values(x).join('|')))));
    if (h.length >= 10 && h[0].from <= '2001-01-31') { data.boiHistory = h; log('interest history ok', h.length, 'changes from', h[0].from); }
    else log('interest history: too short', h.length);
  } catch (e) { log('interest history failed:', e.message); }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  await Promise.all([fx(), interest(), cpi(), decisions(), cpiHistory(), boiHistory()]);
  data.updated = new Date().toISOString();
  fs.writeFileSync(FILE, JSON.stringify(data, null, 2) + '\n');
}
