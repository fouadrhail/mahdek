/* Archive and sync engine: pure functions (no DOM, no network), shared by the archive tab and payroll, and tested in Node. */
(function(){
  const MAXN=90;
  /* file names: letters of any language, digits, spaces and . _ - only, so they survive every phone, computer and zip */
  function safeName(s){
    return String(s||'').normalize('NFC').replace(/[\u0000-\u001f‎‏‪-‮]/g,'').replace(/(?<=[א-ת])['’`]/g,'׳')
      .replace(/[\\/:*?"<>|#%&{}$!'`@=+,;~^\[\]()]/g,' ').replace(/₪/g,'').replace(/\s+/g,' ').replace(/^[\s.\-_]+|[\s.\-_]+$/g,'').slice(0,MAXN).trim();
  }
  const extOf=n=>{ const m=/\.([A-Za-z0-9]{1,5})$/.exec(String(n||'')); return m?m[1].toLowerCase():''; };
  const stemOf=n=>String(n||'').replace(/\.[A-Za-z0-9]{1,5}$/,'');
  const isoOk=s=>/^\d{4}-\d{2}-\d{2}$/.test(String(s||''));
  const monthOf=(iso,fallback)=>isoOk(iso)?String(iso).slice(0,7):(fallback||'');
  function amountTxt(x){ const n=Number(String(x==null?'':x).replace(/[^\d.\-]/g,'')); return x!==''&&x!=null&&isFinite(n)&&n!==0?n.toFixed(2):''; }
  /* the name Mahdek gives a document after reading it: date, who and what, amount */
  function docName(o){
    o=o||{}; const parts=[];
    if(isoOk(o.date)) parts.push(o.date);
    const lab=safeName(o.label);
    if(lab) parts.push(lab); else parts.push(safeName(stemOf(o.orig))||'מסמך');
    const a=amountTxt(o.total); if(a&&lab) parts.push(a);
    return safeName(parts.join(' - '));
  }
  function uniqueName(name,taken){
    const t=new Set([...(taken||[])].map(x=>String(x).toLowerCase())); let n=name, i=2;
    while(t.has(n.toLowerCase())) n=name+' '+(i++);
    return n;
  }
  /* where a file lives in the private repo */
  function pathFor(coId,mk,name,ext){
    const y=/^\d{4}-\d{2}$/.test(mk||'')?mk.slice(0,4):'ללא תאריך';
    return ['archive',safeName(coId)||'general',y,mk||'ללא חודש',(safeName(name)||'מסמך')+(ext?'.'+ext:'')].join('/');
  }
  function category(type,src){
    const t=String(type||'');
    if(src==='payroll'||/תלוש|שכר|נוכחות|שעות/.test(t)) return 'שכר';
    if(/חשבונית|קבלה|זיכוי|הזמנ|הצעת מחיר|תעודת משלוח/.test(t)) return 'חשבוניות וקבלות';
    if(/בנק|דף חשבון|שיק|העבר/.test(t)) return 'בנק';
    if(/מע"?מ|מס הכנסה|ביטוח לאומי|ניכויים|שומה|רשות/.test(t)) return 'רשויות';
    if(/חוזה|הסכם|ייפוי/.test(t)) return 'חוזים';
    return 'אחר';
  }
  /* two copies of a company's archive index (this device and the repo): every item once, the newer copy of it wins, a deletion wins over anything older */
  function mergeIndex(a,b){
    a=a||{}; b=b||{}; const del={}; [a.deleted,b.deleted].forEach(d=>Object.entries(d||{}).forEach(([k,v])=>{ if(!del[k]||v>del[k]) del[k]=v; }));
    const by=new Map();
    [...(a.items||[]),...(b.items||[])].forEach(x=>{ if(!x||!x.id) return; const h=by.get(x.id); if(!h||String(x.upd||'')>String(h.upd||'')) by.set(x.id,x); });
    const items=[...by.values()].filter(x=>!(del[x.id]&&del[x.id]>=String(x.upd||''))).sort((x,y)=>String(y.date||y.at||'').localeCompare(String(x.date||x.at||''))||String(y.at||'').localeCompare(String(x.at||'')));
    return {v:1,items,deleted:del};
  }
  /* payroll companies from two devices: company settings by the newer edit, approved employees month by month by the newer approval, removals win over older approvals */
  function mergeCompanies(local,remote){
    const L=local||{}, R=remote||{}; const del={}; [L.deleted,R.deleted].forEach(d=>Object.entries(d||{}).forEach(([k,v])=>{ if(!del[k]||v>del[k]) del[k]=v; }));
    const by=new Map();
    [...(L.companies||[]),...(R.companies||[])].forEach(c=>{ if(!c||!c.id) return; const h=by.get(c.id);
      if(!h){ by.set(c.id,JSON.parse(JSON.stringify(c))); return; }
      const newer=String(c.updated||'')>String(h.updated||'')?c:h, older=newer===c?h:c;
      const out=JSON.parse(JSON.stringify(newer));
      const gone={}; [h.gone,c.gone].forEach(g=>Object.entries(g||{}).forEach(([k,v])=>{ if(!gone[k]||v>gone[k]) gone[k]=v; }));
      const months={};
      [older.months,newer.months].forEach(ms=>Object.entries(ms||{}).forEach(([mk,m])=>{ months[mk]=months[mk]||{emp:{}};
        Object.entries((m&&m.emp)||{}).forEach(([who,e])=>{ const cur=months[mk].emp[who]; if(!cur||String(e.at||'')>String(cur.at||'')) months[mk].emp[who]=e; }); }));
      Object.entries(gone).forEach(([k,ts])=>{ const i=k.indexOf('|'); const mk=k.slice(0,i), who=k.slice(i+1); const e=months[mk]&&months[mk].emp[who]; if(e&&ts>=String(e.at||'')) delete months[mk].emp[who]; });
      out.months=months; if(Object.keys(gone).length) out.gone=gone; else delete out.gone;
      by.set(c.id,out); });
    /* a single copy still loses employees removed on the other device */
    by.forEach(c=>{ Object.entries(c.gone||{}).forEach(([k,ts])=>{ const i=k.indexOf('|'); const mk=k.slice(0,i), who=k.slice(i+1); const e=c.months&&c.months[mk]&&c.months[mk].emp[who]; if(e&&ts>=String(e.at||'')) delete c.months[mk].emp[who]; }); });
    const companies=[...by.values()].filter(c=>!(del[c.id]&&del[c.id]>=String(c.updated||'')));
    return {companies,deleted:del};
  }
  /* attendance lines read from a photo, a scan or a PDF: a line with a date and at least two times is a shift (first = in, second = out) */
  function attendanceFromLines(lines,who0,cellDate){
    { const p=punches(lines); if(p.rows.length>=2) return [{who:p.name||who0||'עובד',rows:p.rows.map(r=>({date:r.date,inM:r.inM,outM:r.outM})),stray:p.stray.length,printed:p.printed,sec:p.rows.reduce((x,r)=>x+r.sec,0)}]; }
    const people=new Map(); let who=who0||'עובד';
    (lines||[]).forEach(raw=>{ const line=String(raw||'').replace(/[‎‏‪-‮]/g,' ');
      const nm=/(?:שם\s*(?:ה)?עובד|עובד|Employee)\s*[:：]\s*([^\d:|]{2,40})/.exec(line); if(nm){ who=nm[1].trim(); return; }
      const date=cellDate(line); if(!date) return;
      const times=[...line.replace(/\d{1,2}[./-]\d{1,2}[./-]\d{2,4}/g,' ').matchAll(/\b(\d{1,2})[:.](\d{2})\b/g)].map(m=>(+m[1])*60+(+m[2])).filter(m=>m<1440);
      if(times.length<2) return;
      const a=times[0], b=times[1]; if(!people.has(who)) people.set(who,[]); people.get(who).push({date,inM:a,outM:b<=a?b+1440:b}); });
    return [...people].map(([who,rows])=>({who,rows}));
  }
  /* punch-clock reports ("01/11/26 18:13:52" for every entry and exit), in any order the text came in:
     each date-and-time is a punch; punches are sorted and paired (entry, exit); a pair under 2 minutes is a stray punch */
  function punches(lines){
    const T=(lines||[]).map(x=>String(x||'').replace(/[‎‏‪-‮]/g,' ')).join('\n');
    const re=/(\d{1,2})[./](\d{1,2})[./](\d{2,4})[\s,|)\]}]{1,3}(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?/g;
    const pts=[]; let m;
    while((m=re.exec(T))){ let y=+m[3]; if(y<100) y+=2000; const d=+m[1], mo=+m[2], h=+m[4], mi=+m[5], se=+(m[6]||0);
      if(mo<1||mo>12||d<1||d>31||h>23||mi>59||se>59) continue;
      const day=new Date(y,mo-1,d); if(day.getDate()!==d) continue;
      pts.push({t:day.getTime()/60000+h*60+mi+se/60,day,min:h*60+mi+se/60}); }
    const seen=new Set(); const P=pts.filter(p=>{ const k=Math.round(p.t*60); if(seen.has(k)) return false; seen.add(k); return true; }).sort((a,b)=>a.t-b.t);
    const rows=[], stray=[]; let i=0, exact=0, whole=0;  /* minutes rounded so that the month's total stays within a minute of the exact one */
    while(i<P.length-1){ const a=P[i], b=P[i+1], len=b.t-a.t;
      if(len>16*60){ stray.push(a); i++; continue; }   /* no exit for this entry */
      if(len<2){ stray.push(a,b); i+=2; continue; }
      exact+=len; const mins=Math.round(exact)-whole; whole+=mins;
      rows.push({date:a.day,inM:Math.round(a.min),outM:Math.round(a.min)+mins,sec:Math.round(len*60)}); i+=2; }
    if(i===P.length-1) stray.push(P[i]);
    const nm=/סה"?״?כ\s*שעות\s*ל\s*([^\d:|]{2,40}?)\s*(?:\d|$)/m.exec(T.replace(/[״”“]/g,'"'));
    const tot=/סה"?כ\s*שעות[^\n\d]*(\d{1,3}):(\d{2})(?::(\d{2}))?/.exec(T.replace(/[״”“]/g,'"'));
    return {name:nm?nm[1].trim():'',rows,stray,printed:tot?(+tot[1])*3600+(+tot[2])*60+(+(tot[3]||0)):null};
  }
  /* a punch-clock receipt read by the browser's OCR (digits only): each row is "total  exit-date exit-time  entry-date entry-time".
     OCR drops separators and misreads digits, so each row is repaired from its own redundancy: exit - entry = total.
     The field whose read value is furthest from what the other two say is the misread one. Unsure rows are marked. */
  function receiptRows(lines){
    const sec=(h,m,s)=>(+h)*3600+(+m)*60+(+s), ok=t=>t&&t.length===6&&+t.slice(0,2)<24&&+t.slice(2,4)<60&&+t.slice(4)<60;
    const S=t=>ok(t)?sec(t.slice(0,2),t.slice(2,4),t.slice(4)):null;
    const L=(lines||[]).map(l=>String(l||''));
    /* the month and year of the report: the most common "MMYY" right after a day in dates like 05/11/26 */
    const c={}; L.forEach(l=>[...l.matchAll(/\d{1,2}\s?\/\s?(\d{1,2})\s?\/\s?(\d{2})(?!\d)/g)].forEach(m=>{ const k=String(+m[1]).padStart(2,'0')+m[2]; if(+m[1]>=1&&+m[1]<=12) c[k]=(c[k]||0)+1; }));
    const MY=Object.entries(c).sort((a,b)=>b[1]-a[1])[0]?.[0]; if(!MY) return {rows:[],printed:null,unsure:0};
    let printed=null; const out=[];
    const dig=(a,b)=>{ if(!a) return 9; let n=0; for(let k=0;k<6;k++) if(a[k]!==b[k]) n++; return n; };
    const six=x=>{ x=((x%86400)+86400)%86400; return [Math.floor(x/3600),Math.floor(x%3600/60),x%60].map(v=>String(v).padStart(2,'0')).join(''); };
    L.forEach(l=>{
      const d=l.replace(/\D/g,'');
      const an=[]; for(let k=d.indexOf(MY);k>=0;k=d.indexOf(MY,k+1)) if(k>=2) an.push(k);
      if(!an.length){ const m=/(\d{2,3})\s?[:.]\s?(\d{2})\s?[:.]\s?(\d{2})/.exec(l); if(m&&+m[1]>=24&&+m[2]<60&&+m[3]<60) printed=sec(m[1],m[2],m[3]); return; }
      /* the receipt's columns, left to right: total, exit date+time, entry date+time */
      const a1=an[0], a2=an.find(k=>k>=a1+10);
      const day=a2!=null?+d.substr(a2-2,2):+d.substr(a1-2,2), dayE=+d.substr(a1-2,2);
      const T=d.substr(Math.max(0,a1-8),6).length===6&&a1-8>=0?d.substr(a1-8,6):null;
      let E=d.substr(a1+4,6), I=a2!=null?d.substr(a2+4,6):null;
      if(a2!=null&&a2-a1!==12) E=a2-a1-6===6?d.substr(a1+4,6):null;
      if(a2==null){ const tail=d.slice(a1+10); I=tail.length>=6?tail.slice(-6):null; }
      let t=S(T), e=S(E), i=S(I), sure=true;
      /* sure only when all three were read and agree, or one digit away from agreeing */
      if(e!=null&&i!=null&&t!=null&&((e-i+86400)%86400)===t){}
      else if(e!=null&&i!=null&&t==null){ t=(e-i+86400)%86400; sure=false; }
      else if(t!=null&&i!=null&&e==null){ e=(i+t)%86400; sure=false; }
      else if(t!=null&&e!=null&&i==null){ i=(e-t+86400)%86400; sure=false; }
      else if(t!=null&&e!=null&&i!=null){
        const cand=[{f:'e',d:dig(E,six(i+t))},{f:'i',d:dig(I,six(e-t))},{f:'t',d:dig(T,six(e-i))}].sort((x,y)=>x.d-y.d);
        if(cand[0].d>1||cand[0].d===cand[1].d) sure=false;
        const f=cand[0].f; if(f==='e') e=(i+t)%86400; else if(f==='i') i=(e-t+86400)%86400; else t=(e-i+86400)%86400;
      } else return;
      const dd=day>=1&&day<=31?day:(dayE>=1&&dayE<=31?dayE:null);
      out.push({day:dd,inS:i,outS:e,sec:t,sure:sure&&dd!=null&&(a2==null||day===dayE||!(dayE>=1&&dayE<=31)),line:l.trim()});
    });
    /* days run forward through the month: a day out of order is taken from the rows around it */
    out.forEach((r,k)=>{ const p=out[k-1], n=out[k+1];
      const bad=r.day==null||(p&&p.day!=null&&r.day<p.day)||(n&&n.day!=null&&p&&p.day!=null&&n.day>=p.day&&r.day>n.day);
      if(bad){ r.day=p&&p.day!=null?p.day:(n?n.day:null); r.sure=false; } });
    const Y=2000+(+MY.slice(2)), M=+MY.slice(0,2);
    const rows=out.filter(r=>r.day&&r.sec>=120&&r.sec<16*3600).map(r=>({date:new Date(Y,M-1,r.day),inM:Math.round(r.inS/60),outM:Math.round(r.inS/60)+Math.round(r.sec/60),sec:r.sec,sure:r.sure,line:r.line}));
    return {rows,printed,unsure:rows.filter(r=>!r.sure).length};
  }
  /* the month a set of shifts belongs to: the month with most days */
  function majorityMonth(dates){
    const n=new Map(); (dates||[]).forEach(d=>{ if(!(d instanceof Date)||isNaN(d)) return; const k=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); n.set(k,(n.get(k)||0)+1); });
    return [...n].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0]?.[0]||'';
  }
  /* which employee a payslip belongs to: the same words in any order ("כהן משה" = "משה כהן"), or every word of the shorter name */
  const words=n=>String(n||'').replace(/['׳`’]/g,'').replace(/[‎‏"״.\-_,()]/g,' ').replace(/\s+/g,' ').trim().split(' ').filter(w=>w.length>1);
  /* spelling varies between the attendance system and the payslip (חמזה / חמזי, מרון / מארון, מסי / מיס): compare without א ו י, final letters as regular ones, one letter apart at most */
  const FIN={'ך':'כ','ם':'מ','ן':'נ','ף':'פ','ץ':'צ'};
  const core=w=>w.replace(/[ךםןףץ]/g,c=>FIN[c]).replace(/[אוי]/g,'');
  function near(a,b){ if(a===b) return true; const x=core(a), y=core(b); if(x===y) return x.length>=2; if(Math.min(x.length,y.length)<3&&!(x.length===2&&y.length===2&&a.length>=5&&b.length>=5)) return false;
    if(Math.abs(x.length-y.length)>1) return false; let i=0,j=0,d=0; while(i<x.length&&j<y.length){ if(x[i]===y[j]){ i++; j++; continue; } if(++d>1) return false; if(x.length>y.length) i++; else if(y.length>x.length) j++; else { i++; j++; } } return d+(x.length-i)+(y.length-j)<=1; }
  function matchEmp(name,list){
    const a=words(name); if(!a.length) return '';
    let best='', score=0;
    (list||[]).forEach(c=>{ const b=words(c); if(!b.length) return; const A=[...new Set(a)], B=[...new Set(b)];
      const exact=A.filter(w=>B.includes(w)).length;
      const used=new Set(); let fuzzy=0; A.forEach(w=>{ const k=B.findIndex((v,ix)=>!used.has(ix)&&near(w,v)); if(k>=0){ used.add(k); fuzzy++; } });
      const small=Math.min(A.length,B.length);
      const s=exact===A.length&&exact===B.length?4:exact>=small&&small>=2?3:fuzzy>=small&&small>=2?2:exact===1&&small===1?1:0;
      if(s>score){ score=s; best=c; } });
    return score>=2||(score===1&&words(name).length===1)?best:'';
  }
  /* the month printed on a payslip ("11-2026", "נובמבר 2026") as 2026-11 */
  const HMON=['ינואר','פברואר','מרץ','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'];
  function slipMonth(m){ m=String(m||'').replace('מרס','מרץ'); let x=/^(\d{1,2})-(\d{4}|\d{2})$/.exec(m);
    if(x){ const y=x[2].length===2?'20'+x[2]:x[2]; return y+'-'+String(+x[1]).padStart(2,'0'); }
    x=/^(\S+)\s+(\d{4})$/.exec(m); if(x){ const i=HMON.indexOf(x[1]); if(i>=0) return x[2]+'-'+String(i+1).padStart(2,'0'); }
    return ''; }
  /* net pay printed on a payslip: the amount on the "נטו לתשלום" line (or "שכר נטו" / "סה"כ נטו"), else on the line after it */
  const MONEY=/(?<![\d.,])(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+\.\d{2})(?![\d,])/g;
  function slipNet(lines){
    const L=(lines||[]).map(x=>String(x||'').replace(/[‎‏‪-‮]/g,' ').replace(/[״”“]/g,'"'));
    const tries=[/נטו\s*לתשלום|לתשלום\s*נטו|נטו\s*לבנק|סכום\s*לתשלום/,/שכר\s*נטו|סה"?כ\s*נטו|נטו\s*(?:ב)?ש"?ח/,/(^|\s)נטו(\s|$|:)/];
    for(const re of tries){
      for(let i=0;i<L.length;i++){ if(!re.test(L[i])||/ברוטו/.test(L[i])) continue;
        const pick=t=>{ const m=[...t.matchAll(MONEY)].map(x=>Number(x[1].replace(/,/g,''))).filter(n=>n>0&&n<1e6); return m.length?m[0]:null; };
        const after=L[i].slice(L[i].search(re)); let v=pick(after); if(v==null) v=pick(L[i]); if(v==null&&L[i+1]) v=pick(L[i+1]);
        if(v!=null) return v; }
    }
    return '';
  }
  window.MhArc={safeName,extOf,stemOf,monthOf,docName,uniqueName,pathFor,category,mergeIndex,mergeCompanies,attendanceFromLines,majorityMonth,amountTxt,matchEmp,slipMonth,slipNet,punches,receiptRows};
})();
