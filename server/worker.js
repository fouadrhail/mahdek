/* Mahdek server: a small go-between from Mahdek (in the browser) to Claude.
   - Only someone whose GitHub key can open the PRIVATE repo may use it (Fouad's own key, already in Mahdek).
   - The Claude API key stays here as a secret (ANTHROPIC_API_KEY); it never reaches the browser.
   - Nothing is stored: each request is answered and forgotten. */

const CHECK_PROMPT = `זה מסמך הנהלת חשבונות ישראלי (חשבונית מס, חשבונית מס קבלה, קבלה, חשבון עסקה, חשבונית זיכוי, דרישת תשלום, או מסמך אחר). קרא אותו בעיון, כולל כתב יד וחותמות, וזהה:
- supplier: מי הוציא את המסמך (הספק). לא מי שהמסמך נשלח אליו ("לכבוד", "לקוח").
- id: מספר עוסק / ח.פ של הספק, 9 ספרות בלבד, או ריק.
- type: אחד מאלה בלבד: "חשבונית מס", "חשבונית מס קבלה", "קבלה", "חשבונית זיכוי", "חשבון עסקה", "דרישת תשלום", "אחר".
- number: מספר המסמך כפי שמודפס. number4: 4 הספרות האחרונות שלו.
- date: תאריך המסמך בפורמט YYYY-MM-DD (תאריך החשבונית, לא תאריך הדפסה או פירעון), או ריק.
- before_vat: הסכום החייב במע"מ לפני מע"מ, כמספר, או null.
- vat: סכום המע"מ כמספר, או null. vat_rate: שיעור המע"מ באחוזים (למשל 18), או null.
- zero_rated: סכום פטור או בשיעור 0% אם יש, אחרת null.
- total: הסכום הכולל לתשלום כמספר, או null.
- allocation: מספר הקצאה (9 ספרות) אם מודפס או כתוב, אחרת ריק.
- recipient: שם הלקוח שהמסמך נשלח אליו, או ריק. recipient_id: ח.פ/ע.מ של הלקוח, או ריק.
- currency: "ILS" או מטבע אחר.
- confidence: "high" / "medium" / "low" – כמה אתה בטוח בספק, בסכומים ובמספר.
- note: הערה קצרה בעברית אם משהו לא ברור או חשוד (למשל "אינו מהווה חשבונית מס" מודפס), אחרת ריק.
אל תנחש. אם שדה לא קריא, השאר אותו ריק או null. ודא ש-before_vat + vat (+ zero_rated) = total כשכולם קיימים.
החזר JSON בלבד, בלי שום טקסט נוסף:
{"supplier":"","id":"","type":"","number":"","number4":"","date":"","before_vat":null,"vat":null,"vat_rate":null,"zero_rated":null,"total":null,"allocation":"","recipient":"","recipient_id":"","currency":"ILS","confidence":"","note":""}`;

const LEDGER_PROMPT = `זה עמוד או צילום של כרטסת הנהלת חשבונות (כרטסת לקוח או ספק), מודפס מתוכנה ישראלית (חשבשבת, פריוריטי, ריווחית וכו') או מצולם בטלפון: אולי עקום, מוצל, מקופל או חתוך בשוליים. קרא את כל השורות לפי הסדר מלמעלה למטה, בלי לדלג ובלי לחזור על שורה.
לכל שורת תנועה החזר:
- date: תאריך התנועה (תאריך אסמכתא / תאריך למאזן) בפורמט DD/MM/YYYY.
- value_date: תאריך ערך / פירעון אם מופיע (למשל בשיק דחוי), אחרת ריק.
- number: מספר המסמך: מספר חשבונית, חשבונית זיכוי, שיק או אסמכתא, ספרה אחר ספרה כפי שמודפס. 4 הספרות האחרונות הכי חשובות: אם רק חלק מהמספר קריא, החזר את מה שקריא בסוף המספר.
- doc_type: סוג המסמך לפי הפרטים, הקוד או סוג התנועה: "חשבונית מס", "חשבונית מס קבלה", "חשבונית זיכוי", "קבלה", "שיק", "העברה", "ביטול", "יתרה", "אחר", או ריק אם אי אפשר לדעת.
- details: הפרטים / התיאור כפי שמודפסים.
- debit: הסכום בעמודת חובה כמספר, או null. credit: הסכום בעמודת זכות כמספר, או null. אם יש עמודה אחת עם סימן, שים בחובה או בזכות לפי הסימן.
- balance: היתרה המצטברת בשורה כמספר עם סימן (סוגריים, מינוס או ז' = שלילי), או null.
- unsure: true אם הסכום, התאריך או המספר לא קריאים לגמרי, אחרת false.
opening: יתרת הפתיחה, או היתרה המועברת מעמוד קודם שמופיעה בראש העמוד, כמספר עם סימן, או null.
closing: יתרת הסגירה או היתרה להעברה שמופיעה בסוף העמוד (לא סה"כ חובה או סה"כ זכות), או null.
בדיקה: אם יש עמודת יתרה, כל יתרה = היתרה הקודמת + חובה - זכות (או ההפך, לפי הכרטסת). כשזה לא מסתדר, קרא שוב את הספרות של השורה. אם עדיין לא מסתדר, החזר מה שמודפס וסמן unsure.
אל תכלול שורות סיכום (סה"כ) ושורות כותרת. אל תנחש סכומים: אם לא קריא, null ו-unsure.
החזר JSON בלבד, בלי שום טקסט נוסף:
{"opening":null,"closing":null,"rows":[{"date":"","value_date":"","number":"","doc_type":"","details":"","debit":null,"credit":null,"balance":null,"unsure":false}]}`;

const ROLES = {
  mail: 'מאיה, אחראית קליטת המיילים: קוראת וממיינת את המיילים, שומרת קבצים, מכירה את הלקוחות.',
  files: 'איתי, אחראי בדיקת הקבצים ומעבדת הזיהוי: בודק חשבוניות וקבלות, מזהה ספקים, ספר הספקים.',
  prep: 'יעל, אחראית ההכנה לפעולה: מה לעשות עם כל מייל, מה להדפיס, טיוטות תשובה.',
  reports: 'דנה, אחראית הדיווחים: מועדי מע"מ, מקדמות, ניכויים וביטוח לאומי, מה חסר מכל לקוח.',
  manager: 'נועם, מנהל המשרד: סדר היום של פואד, חלוקת עבודה בצוות, בדיקות מערכת.'
};
const EXPLAIN_SYSTEM = `אתה מנהל חשבונות בכיר במשרד רואי חשבון בישראל. קיבלת תוצאה של התאמת כרטסות בין הכרטסת שלנו לכרטסת של לקוח או ספק: הטבלה שמהדק בנה והתנועות שנשארו פתוחות.
כתוב בעברית, קצר ומעשי, למי שעושה את ההתאמה:
1. משפט אחד: מה מצב ההתאמה ומה הגורם העיקרי להפרש.
2. לכל קבוצה של פערים: מה הסיבה הסבירה (למשל שיק שעוד לא נפרע, חשבונית שנרשמה בכרטיס אחר, זיכוי שלא נרשם, טעות הקלדה, הפרש מע"מ, רישום כפול, תשלום מתקופה קודמת), ולמה אתה חושב כך לפי הנתונים (תאריכים, סכומים, מספרי מסמכים, תנועות דומות).
3. רשימת פעולות לפי סדר חשיבות: מה לבדוק, מה לבקש מהצד השני ומה לתקן אצלנו.
השתמש רק בנתונים שקיבלת. אל תמציא מספרי מסמכים, סכומים או תאריכים. אם משהו לא ברור מהנתונים, כתוב מה צריך לבדוק כדי לדעת. בלי הקדמות ובלי סיכום כללי בסוף.`;

function askSystem(to) {
  return `אתה ${ROLES[to] || ROLES.files} אתה עובד במשרד של פואד, רואה חשבון בישראל, ועונה לו ישירות.
ענה בעברית, קצר, ברור ומעשי, כמו עובד מקצועי שמכיר את המשרד. השתמש רק בנתונים שקיבלת למטה. אם משהו לא מופיע בנתונים, אמור זאת בפשטות ואל תמציא שמות, סכומים או תאריכים.
אתה לא שולח מיילים, לא משלם ולא משנה כלום: אתה עונה, בודק, מסכם ומכין טיוטות.
אם הבקשה דורשת עבודה ארוכה (פתיחת קבצים, הרצת בדיקות, שינוי במהדק), כתוב מה מצאת מהנתונים, וסיים בשורה "להמשך בריצה המלאה: <מה בדיוק לעשות>".`;
}

const okTokens = new Map(); // token -> expiry (in this worker's memory only)

function cors(req, env) {
  const o = req.headers.get('Origin') || '';
  const allow = o === env.ALLOW_ORIGIN || /^http:\/\/localhost(:\d+)?$/.test(o) ? o : env.ALLOW_ORIGIN;
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Mime',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
}
const json = (obj, status, h) => new Response(JSON.stringify(obj), { status: status || 200, headers: { ...h, 'Content-Type': 'application/json; charset=utf-8' } });

async function allowed(auth, env) {
  const t = auth.slice(7);
  const exp = okTokens.get(t);
  if (exp && exp > Date.now()) return true;
  const r = await fetch(`https://api.github.com/repos/${env.REPO}`, {
    headers: { Authorization: 'Bearer ' + t, Accept: 'application/vnd.github+json', 'User-Agent': 'mahdek-api', 'X-GitHub-Api-Version': '2022-11-28' }
  });
  if (r.status !== 200) return false;
  const j = await r.json();
  if (!j || j.private !== true || j.full_name !== env.REPO) return false;
  okTokens.set(t, Date.now() + 10 * 60 * 1000);
  return true;
}

export default {
  async fetch(req, env) {
    const h = cors(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    const url = new URL(req.url);
    if (req.method === 'GET' && url.pathname === '/') return json({ ok: true, name: 'mahdek-api', model: env.MODEL, ready: !!env.ANTHROPIC_API_KEY }, 200, h);
    if (req.method !== 'POST' || !['/check', '/ask', '/ledger', '/explain'].includes(url.pathname)) return json({ error: 'not_found' }, 404, h);

    const auth = req.headers.get('Authorization') || '';
    if (!/^Bearer [A-Za-z0-9_\-]{20,}$/.test(auth)) return json({ error: 'auth' }, 401, h);
    if (!env.ANTHROPIC_API_KEY) return json({ error: 'no_key' }, 503, h);
    if (!(await allowed(auth, env))) return json({ error: 'auth' }, 401, h);

    if (url.pathname === '/ask') {
      let q = null; try { q = await req.json(); } catch (_) { q = null; }
      if (!q || typeof q.text !== 'string' || !q.text.trim() || q.text.length > 3000) return json({ error: 'bad_data' }, 400, h);
      const ctx = typeof q.context === 'string' ? q.context.slice(0, 60000) : '';
      const msg = `הנתונים של המשרד (מהמאגר הפרטי, היום ${String(q.day || '').slice(0, 10)}):\n${ctx}\n\nהבקשה של פואד:\n${q.text}`;
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model: env.ASK_MODEL || 'claude-haiku-5-5', max_tokens: 1200, system: askSystem(q.to), messages: [{ role: 'user', content: msg }] })
      });
      if (!r.ok) return json({ error: 'claude', status: r.status, detail: (await r.text()).slice(0, 300) }, 502, h);
      const j = await r.json();
      const answer = (j.content || []).map(c => c.text || '').join('').trim();
      return json({ answer, model: j.model, usage: j.usage }, 200, h);
    }
    if (url.pathname === '/explain') {
      // a reconciliation (built in the browser) -> what probably caused each gap and what to do
      let q = null; try { q = await req.json(); } catch (_) { q = null; }
      if (!q || typeof q.summary !== 'string' || !q.summary.trim() || q.summary.length > 60000) return json({ error: 'bad_data' }, 400, h);
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model: env.MODEL, max_tokens: 2500, system: EXPLAIN_SYSTEM, messages: [{ role: 'user', content: q.summary }] })
      });
      if (!r.ok) return json({ error: 'claude', status: r.status, detail: (await r.text()).slice(0, 300) }, 502, h);
      const j = await r.json();
      const answer = (j.content || []).map(c => c.text || '').join('').trim();
      return json({ answer, model: j.model, usage: j.usage }, 200, h);
    }
    const mime = req.headers.get('X-Mime') || '';
    if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(mime)) return json({ error: 'type' }, 415, h);
    // base64: a page photo is up to ~2MB; a whole PDF up to 24MB (the Claude API takes 32MB per request)
    const MAX = mime === 'application/pdf' ? 24000000 : 7000000;
    const len = Number(req.headers.get('Content-Length') || 0);
    if (len > MAX) return json({ error: 'too_big' }, 413, h);
    const b64 = await req.text();
    if (!b64 || b64.length > MAX || b64.indexOf('"') !== -1 || b64.indexOf('\\') !== -1) return json({ error: 'bad_data' }, 400, h);

    const block = mime === 'application/pdf'
      ? `{"type":"document","source":{"type":"base64","media_type":"application/pdf","data":"${b64}"}}`
      : `{"type":"image","source":{"type":"base64","media_type":"${mime}","data":"${b64}"}}`;
    const ledger = url.pathname === '/ledger';
    const body = `{"model":${JSON.stringify(env.MODEL)},"max_tokens":${ledger ? 32000 : 900},"messages":[{"role":"user","content":[${block},{"type":"text","text":${JSON.stringify(ledger ? LEDGER_PROMPT : CHECK_PROMPT)}}]}]}`;

    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body
    });
    if (!r.ok) {
      const detail = (await r.text()).slice(0, 300);
      return json({ error: 'claude', status: r.status, detail }, 502, h);
    }
    const j = await r.json();
    if (j.stop_reason === 'max_tokens') return json({ error: 'long' }, 502, h);
    const text = (j.content || []).map(c => c.text || '').join('');
    let result = null;
    try { const m = text.match(/\{[\s\S]*\}/); result = m ? JSON.parse(m[0]) : null; } catch (_) { result = null; }
    if (!result) return json({ error: 'parse', text: text.slice(0, 300) }, 502, h);
    return json({ result, model: j.model, usage: j.usage }, 200, h);
  }
};
