/* Mahdek ledger reconciliation engine (pure functions, no DOM). */
var MhRec=(function(){
  const MONEY=/^\(?-?\d{1,3}(?:,\d{3})*\.\d{1,2}\)?-?$|^\(?-?\d+\.\d{1,2}\)?-?$/;
  const DATE=/^(\d{1,2})[\/.](\d{1,2})[\/.](\d{2}|\d{4})$/;
  const r2=n=>Math.round(n*100)/100;
  const eq=(a,b)=>Math.abs(a-b)<0.011;
  function money(s){ s=String(s).replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069₪]/g,'').trim(); if(!MONEY.test(s)) return null; let neg=/^\(.*\)$/.test(s)||/^-|-$/.test(s.replace(/[()]/g,'')); const v=parseFloat(s.replace(/[(),\-]/g,'')); return neg?-v:v; }
  function date(s){ const m=String(s).trim().match(DATE); if(!m) return null; let d=+m[1],mo=+m[2],y=+m[3]; if(y<100) y+=2000; if(mo<1||mo>12||d<1||d>31||y<1990||y>2100) return null; return y*10000+mo*100+d; }
  const dstr=n=>n?String(n%100).padStart(2,'0')+'/'+String(Math.floor(n/100)%100).padStart(2,'0')+'/'+Math.floor(n/10000):'';
  function days(n){ return n?Date.UTC(Math.floor(n/10000),Math.floor(n/100)%100-1,n%100)/864e5:0; }
  function serial(v){ const d=new Date(Date.UTC(1899,11,30)+v*864e5); return d.getUTCFullYear()*10000+(d.getUTCMonth()+1)*100+d.getUTCDate(); }

  /* ---- type of a line from its words ---- */
  const KW={
    adj:/ב\.\s?יתרה|ביטול ית|ביטול יתרה|סגירת יתרה|סגירת חוב|מחיקת יתרה|מחיקת חוב|חוב אבוד|חובות אבודים|הפרשי אגורות|עיגול|הפרשי שער|(^|\s)הש(\s|$)|קיזוז|העברת יתרה|העברה בין כרטיס|העברה מכרטיס|העברה לכרטיס/,
    credit:/זיכוי|הנחה|הנחת|החזר סחורה|(^|\s)חז['׳]?(\s|$)|(^|\s)חלז(\s|$)|(^|\s)חשז(\s|$)|(^|\s)IK\d|(^|\s)CN\d/i,
    pay:/(^|\s)קב['׳]?(\s|$)|שיק|ש"ק|צ'ק|צ׳ק|(^|\s)צק|(^|\s)שק(\s|$)|העב|הפקדה|קבלה|(^|\s)RC\d|פריסת|בנק|קופה|מזומן|אשראי|תשלום|ויזה|ישראכרט|החזרת/i,
    inv:/חשבונית|(^|\s)חש['׳]?(\s|$)|(^|\s)חל(\s|$)|(^|\s)חן(\s|$|-)|(^|\s)IN\d|הכנסות|קניות|מכירות|חש"מ/i
  };
  function kind(text){ if(KW.adj.test(text)) return 'adj'; if(/חשבונית מס[ -]?קבלה|חשבונית[ -]קבלה|חמ"ק|חמ״ק/.test(text)&&!KW.credit.test(text)) return 'inv'; if(KW.credit.test(text)) return 'credit'; if(KW.pay.test(text)) return 'pay'; if(KW.inv.test(text)) return 'inv'; return ''; }
  /* what kind of movement a line is, in the words a bookkeeper uses. sure=false: guessed from a short code or from the sign only */
  const TYPES=[
    [/ביטול ית|ביטול יתרה|סגירת יתרה|סגירת חוב|מחיקת יתרה/,'close','ביטול / סגירת יתרה',true],
    [/ב\.\s?יתרה/,'close','ביטול יתרה',false],
    [/מחיקת חוב|חוב אבוד|חובות אבודים/,'bad','מחיקת חוב (חוב אבוד)',true],
    [/הפרשי שער/,'fx','הפרשי שער',true],[/(^|\s)הש(\s|$)/,'fx','הפרשי שער',false],
    [/הפרשי אגורות|עיגול/,'round','הפרשי עיגול',true],
    [/קיזוז/,'offset','קיזוז',true],
    [/העברת יתרה|העברה בין כרטיס|העברה מכרטיס|העברה לכרטיס/,'move','העברת יתרה בין כרטיסים',true],
    [/יתרת (זכות|חוב) ל|(^|\s)יתרה(\s|$)/,'move','העברת יתרה (תנועת יומן)',false],
    [/(^|\s)מכר(\s|$)/,'sell','התחשבנות על מכר (מכירות של חודש)',false],
    [/פקודת יומן|פק(\.|"|״)?\s?יומן|(^|\s)פ"י(\s|$)|(^|\s)יומן(\s|$)/,'jv','פקודת יומן',true],
    [/ניכוי במקור|ניכוי מס/,'wht','ניכוי מס במקור',true],
    [/(שיק|צק|צ'ק|צ׳ק|שק)\s?(חוזר|שחזר|שחוזר|שנשלף|נשלף|מבוטל)|החזרת (שיק|צק)|חזרת שיק|ביטול (שיק|צק)/,'bounce','שיק חוזר / נשלף / בוטל',true],
    [/מיון תשלום/,'move','העברת תשלום בין כרטיסים (מיון)',true],
    [/חשבונית מס[ -]?קבלה|חשבונית[ -]קבלה|חמ"ק|חמ״ק/,'invrec','חשבונית מס קבלה',true],
    [/חשבונית זיכוי|זיכוי/,'credit','חשבונית זיכוי',true],[/(^|\s)(חז|חלז|חשז)['׳]?(\s|$)|(^|\s)(CN|IK)\d/i,'credit','חשבונית זיכוי',false],
    [/החזר סחורה|החזרת סחורה/,'ret','החזרת סחורה',true],[/הנחה|הנחת/,'disc','הנחה',true],
    [/מע"מ|מע״מ|(^|\s)מעמ(\s|$)/,'vat','רישום מע"מ',true],
    [/שיק|ש"ק|צ'ק|צ׳ק|(^|\s)שק(\s|$)|(^|\s)צק/,'chq','תשלום בשיק',true],
    [/העברה בנקאית|העב|זה"ב|מס"ב|מס״ב/,'wire','העברה בנקאית',true],
    [/אשראי|ויזה|ישראכרט|מאסטרקארד|אמריקן אקספרס|דיינרס/,'card','תשלום באשראי',true],
    [/פריסת/,'pay','פריסת תשלומים',true],[/מזומן/,'cash','תשלום במזומן',true],[/קופה/,'rec','קבלה',false],
    [/קבלה/,'rec','קבלה',true],[/(^|\s)קב['׳]?(\s|$)|(^|\s)RC\d/i,'rec','קבלה',false],
    [/תשלום|הפקדה/,'pay','תשלום',true],
    [/חשבונית/,'inv','חשבונית מס',true],[/(^|\s)(חש|חל|חן)['׳]?(\s|$|-)|(^|\s)IN\d|חש"מ/i,'inv','חשבונית מס',false],
    [/מכירות|הכנסות/,'inv','חשבונית מכירה',false],[/קניות|רכש/,'inv','חשבונית רכש',false],
    [/(^|\s)(תי|הי|פי|ת"י|ת״י)(\s|$)/,'jv','כנראה פקודת יומן או תיקון',false]
  ];
  const BYKIND={inv:'כנראה חשבונית',pay:'כנראה תשלום',credit:'כנראה זיכוי',adj:'כנראה התאמה'};
  function typeOf(r){
    if(r&&Math.abs(r.delta)<0.005) return {t:'zero',label:'שורה של 0 ₪',sure:true};
    if(r&&r.closeGuess) return {t:'close',label:'כנראה ביטול / סגירת יתרה',sure:false};
    const text=r?(r.text||'')+' '+(r.desc||''):'';
    for(const [re,t,label,sure] of TYPES) if(re.test(text)) return {t,label,sure};
    return {t:r&&r.kind?r.kind:'',label:BYKIND[r&&r.kind]||'לא ידוע',sure:false};
  }
  function label(words){ // words in reading order -> {no, desc}
    const heb=w=>/[א-ת]/.test(w)&&!/^ש"ח$|^ש״ח$/.test(w);
    const i=words.findIndex(heb); let no='';
    const pick=w=>/\d{3,}/.test(w)&&date(w)==null&&money(w)==null;
    const alnum=words.find(w=>/^[A-Z]{1,3}\d{5,}$/i.test(w));
    const cheq=words.find(w=>/^0+\d{4,}$/.test(w));
    if(alnum) no=alnum; else if(i>0&&/\d{2,}/.test(words[i-1])&&date(words[i-1])==null&&money(words[i-1])==null) no=words[i-1]; else { const w=words.find(pick); no=w||''; }
    const desc=words.filter(heb).join(' ').replace(/\s+/g,' ').trim();
    return {no,desc,cheq:cheq?cheq.replace(/^0+/,''):''};
  }
  function refsOf(tokens){ const out=[]; tokens.forEach(t=>{ const s=String(t).trim(); if(!s||date(s)!=null||money(s)!=null) return; const m=s.match(/\d{3,}/g); if(m) m.forEach(x=>out.push(x.replace(/^0+/,'')||'0')); }); return out; }

  /* ---- PDF: text items -> rows ---- */
  function fromItems(items){
    const byPage={};
    items.forEach(it=>{ (byPage[it.p]=byPage[it.p]||[]).push(it); });
    const lines=[];
    Object.keys(byPage).map(Number).sort((a,b)=>a-b).forEach(p=>{
      const its=byPage[p].slice().sort((a,b)=>b.y-a.y);
      let cur=null;
      its.forEach(it=>{ if(cur&&Math.abs(cur.y-it.y)<=2.2){ cur.items.push(it); } else { cur={p,y:it.y,items:[it]}; lines.push(cur); } });
    });
    lines.forEach(l=>{ l.items.sort((a,b)=>b.x-a.x); l.text=l.items.map(i=>i.s).join(' '); l.dates=l.items.filter(i=>date(i.s)!=null); l.money=l.items.filter(i=>money(i.s)!=null); });
    const isHead=t=>/מתאריך|נכון לתקופה|תאריך מ\.\.עד|הופק|עמוד \d|סה"כ|סה״כ|מספר תנועות/.test(t);
    let opening=null;
    lines.forEach(l=>{ if(opening==null&&/יתרת פתיחה|יתרה קודמת|יתרה מועברת|יתרה בתחילת התקופה/.test(l.text)){ const m=l.money.length?l.money:lines.filter(o=>o.p===l.p&&Math.abs(o.y-l.y)<=4).flatMap(o=>o.money); if(m.length) opening=money(m[m.length-1].s); } });
    // header x of debit/credit columns (for files without a balance column)
    let xDebit=null,xCredit=null;
    lines.forEach(l=>l.items.forEach(i=>{ if(xDebit==null&&/^חובה$/.test(i.s.trim())) xDebit=i.x+i.w/2; if(xCredit==null&&/^זכות$/.test(i.s.trim())) xCredit=i.x+i.w/2; }));
    const main=lines.filter(l=>l.dates.length&&l.money.length&&!isHead(l.text)&&!/יתרת פתיחה/.test(l.text));
    const extra=new Map(); main.forEach(m=>extra.set(m,[]));
    const openLines=lines.filter(l=>/יתרת פתיחה|יתרה קודמת|יתרה מועברת|יתרה בתחילת התקופה/.test(l.text)); const openY=new Set(openLines.map(l=>l.p+':'+Math.round(l.y)));
    lines.forEach(l=>{ if(main.includes(l)||isHead(l.text)||openLines.includes(l)||[...openY].some(k=>{const [p,y]=k.split(':');return +p===l.p&&Math.abs(+y-l.y)<=3&&!l.dates.length;})) return; let best=null,bd=13; main.forEach(m=>{ if(m.p!==l.p) return; const d=Math.abs(m.y-l.y); if(d<bd){bd=d;best=m;} }); if(best) extra.get(best).push(l); });
    const raw=main.map(l=>{
      const all=[l,...extra.get(l)].flatMap(x=>x.items);
      const words=all.filter(i=>money(i.s)==null&&date(i.s)==null).map(i=>i.s);
      const mons=l.money.slice().sort((a,b)=>a.x-b.x); // left to right
      const lw=l.items.filter(i=>money(i.s)==null&&date(i.s)==null).map(i=>i.s);
      const li=l.items.map(i=>i.s), ld=li.reduce((k,v,ix)=>date(v)!=null?ix:k,-1);
      const after=ld>=0?li.slice(ld+1).find(v=>/\d{2,}/.test(v)&&!/^0+$/.test(v)&&money(v)==null&&date(v)==null):null;
      return { date:date(l.dates[0].s), vdate:l.dates[1]?date(l.dates[1].s):null, mons:mons.map(i=>({v:money(i.s),x:i.x+i.w/2})), text:words.join(' '), lab:(()=>{ const L=label(lw.concat(words.filter(w=>!lw.includes(w)))); if(after&&!/^0+\d{4,}$/.test(after)) L.no=after; return L; })(), refs:refsOf(all.filter(i=>money(i.s)==null&&date(i.s)==null).map(i=>i.s)) };
    });
    return finish(raw,opening,{xDebit,xCredit});
  }

  /* decide signed movement: prefer a running-balance column (leftmost money), else debit/credit columns */
  function finish(raw,opening,cols){
    // balance mode
    let prev=opening, ok=0, tried=0;
    const xs=raw.filter(r=>r.mons.length>=2).map(r=>r.mons[0].x).sort((a,b)=>a-b); const balX=xs.length?xs[xs.length>>1]:null;
    const tryBal=raw.map(r=>{ if(r.mons.length===1&&balX!=null&&prev!=null&&Math.abs(r.mons[0].x-balX)<=25){ const bal=r.mons[0].v; tried++; const dd=r2(bal-prev); if(eq(dd,0)) ok++; prev=bal; return {bal,d:dd,amt:Math.abs(dd)}; } // a line that shows only the running balance (no debit or credit)
      if(r.mons.length<2) return null; const bal=r.mons[0].v; const amts=r.mons.slice(1).map(m=>m.v); let d=null;
      if(prev!=null){ tried++; const dd=r2(bal-prev); if(amts.some(a=>eq(Math.abs(a),Math.abs(dd)))){ ok++; d=dd; } else d=dd; }
      prev=bal; return {bal,d,amt:Math.abs(amts[amts.length-1]),all:amts.map(Math.abs)}; });
    const balMode=tried>=2&&ok/tried>=0.8;
    const rows=[]; let run=opening!=null?opening:0, chain=0, chainN=0;
    raw.forEach((r,i)=>{
      let delta=null, bal=null;
      if(balMode&&tryBal[i]){ bal=tryBal[i].bal; delta=tryBal[i].d; if(delta==null){ // first row without opening
          const a=tryBal[i].amt; const nxt=tryBal.slice(i+1).find(Boolean); delta=a;
          if(cols.xDebit!=null&&cols.xCredit!=null&&r.mons.length>=2){ const rest=r.mons.slice(1); const dd=rest.find(m=>Math.abs(m.x-cols.xDebit)<Math.abs(m.x-cols.xCredit)), cc=rest.find(m=>Math.abs(m.x-cols.xCredit)<=Math.abs(m.x-cols.xDebit)); if(dd||cc) delta=r2((dd?dd.v:0)-(cc?cc.v:0)); }
          if(opening==null) opening=r2(bal-delta); }
        chainN++; if(eq(Math.abs(delta),tryBal[i].amt)||(tryBal[i].all&&tryBal[i].all.some(a=>eq(Math.abs(delta),a)))) chain++; }
      else if(cols.xDebit!=null&&cols.xCredit!=null){ const a=r.mons.find(m=>Math.abs(m.x-cols.xDebit)<Math.abs(m.x-cols.xCredit)); const c=r.mons.find(m=>Math.abs(m.x-cols.xCredit)<=Math.abs(m.x-cols.xDebit)); delta=r2((a?a.v:0)-(c?c.v:0)); chainN++; chain++; }
      else { const m=r.mons[r.mons.length-1]; delta=m?m.v:0; chainN++; }
      run=r2(run+delta); const k=kind(r.text+' '+r.refs.join(' ')); rows.push({date:r.date,vdate:r.vdate,delta,bal:bal!=null?bal:run,bst:bal!=null,text:r.text,no:k==='pay'&&r.lab.cheq?r.lab.cheq:r.lab.no,desc:r.lab.desc,refs:r.refs,kind:k});
    });
    const openKnown=opening!=null; if(opening==null) opening=0;
    return audit({opening, openKnown, rows, quality: chainN?chain/chainN:0, mode:balMode?'balance':'columns'});
  }

  /* ---- Excel / CSV: array of arrays ---- */
  function fromSheet(aoa){
    const norm=v=>v==null?'':String(v).replace(/\s+/g,' ').trim();
    let h=-1;
    for(let i=0;i<Math.min(aoa.length,40);i++){ const r=(aoa[i]||[]).map(norm); if(r.some(c=>/תאריך|date/i.test(c))&&r.some(c=>/חובה|זכות|סכום|יתרה|debit|credit|amount|balance/i.test(c))){ h=i; break; } }
    if(h<0) return null;
    const H=aoa[h].map(norm), col=re=>H.findIndex(c=>re.test(c));
    const cDate=H.findIndex(c=>/תאריך|date/i.test(c)&&!/ערך|value/i.test(c)), cV=col(/ערך|value/i);
    const cDeb=col(/^חובה$|debit/i), cCre=col(/^זכות$|credit/i), cAmt=col(/סכום|חובה ?\/ ?זכות|amount/i), cBal=col(/יתרה|balance/i);
    const cDesc=col(/פרטים|תאור|תיאור|description|details/i);
    const refCols=H.map((c,i)=>/אסמ|אסמכתא|מס'|מספר|שיק|ref|doc/i.test(c)?i:-1).filter(i=>i>=0);
    const num=v=>{ if(typeof v==='number') return v; const m=money(norm(v).replace(/[₪\s]/g,'')); if(m!=null) return m; const f=parseFloat(norm(v).replace(/[,₪\s]/g,'')); return isFinite(f)?f:null; };
    const dt=v=>typeof v==='number'?(v>20000&&v<80000?serial(v):null):v instanceof Date?v.getFullYear()*10000+(v.getMonth()+1)*100+v.getDate():date(norm(v).split(' ')[0]);
    let opening=null; const raw=[];
    for(let i=h+1;i<aoa.length;i++){
      const r=aoa[i]||[]; const line=r.map(norm).join(' ');
      if(/יתרת פתיחה|יתרה קודמת/.test(line)){ const vals=r.map(num).filter(v=>v!=null); if(vals.length) opening=vals[vals.length-1]; continue; }
      const d=cDate>=0?dt(r[cDate]):null; if(!d) continue; if(/סה"כ|סה״כ|total/i.test(line)) continue;
      const deb=cDeb>=0?num(r[cDeb]):null, cre=cCre>=0?num(r[cCre]):null, amt=cAmt>=0?num(r[cAmt]):null, bal=cBal>=0?num(r[cBal]):null;
      const text=[cDesc>=0?norm(r[cDesc]):'',...r.map(norm).filter((c,j)=>j!==cDesc&&!refCols.includes(j)&&/[א-תa-z]/i.test(c))].join(' ').trim();
      const rv=refCols.map(j=>norm(r[j])).filter(Boolean);
      raw.push({src:i,date:d,vdate:cV>=0?dt(r[cV]):null,deb,cre,amt,bal,text,no:rv.find(v=>/\d{3,}/.test(v))||rv[0]||'',desc:cDesc>=0?norm(r[cDesc]):text,refs:refsOf(rv)});
    }
    let balFlip=false;
    /* some programs print the balance the other way round (credit positive): find out from how the balance moves */
    { let same=0, flip=0, pb=opening;
      raw.forEach(x=>{ if(x.bal==null) return; if(pb!=null&&(x.deb!=null||x.cre!=null)){ const d=r2((x.deb||0)-(x.cre||0)), m=r2(x.bal-pb); if(Math.abs(d)>=0.01){ if(eq(m,d)) same++; else if(eq(m,-d)) flip++; } } pb=x.bal; });
      if(flip>same&&flip>=1){ balFlip=true; raw.forEach(x=>{ if(x.bal!=null) x.bal=-x.bal; }); if(opening!=null) opening=-opening; } }
    const openKnown=opening!=null||raw.some(x=>x.bal!=null);
    const rows=[]; let prev=opening, run=opening||0;
    raw.forEach(x=>{
      let delta;
      if(x.deb!=null||x.cre!=null) delta=r2((x.deb||0)-(x.cre||0));
      else if(x.bal!=null&&prev!=null&&x.amt!=null) delta=r2(x.bal-prev);
      else delta=x.amt||0;
      if(x.bal!=null&&prev==null&&opening==null){ opening=r2(x.bal-delta); run=opening; }
      run=r2(run+delta); prev=x.bal!=null?x.bal:run;
      rows.push({src:x.src,date:x.date,vdate:x.vdate,delta,bal:x.bal!=null?x.bal:run,bst:x.bal!=null,text:x.text,no:x.no,desc:x.desc,refs:x.refs,kind:kind(x.text+' '+x.refs.join(' '))});
    });
    return audit({opening:opening||0, openKnown:openKnown&&opening!=null, rows, quality:1, mode:'sheet', balFlip});
  }

  /* ---- checks on one ledger: does every printed balance follow from the one before it? ---- */
  function audit(L){
    const breaks=[]; let b=L.opening, known=L.openKnown!==false;
    L.rows.forEach((r,i)=>{ const exp=r2(b+r.delta); if(r.bst&&known&&!eq(exp,r.bal)) breaks.push({i,row:r,exp,diff:r2(r.bal-exp)}); b=r.bst?r.bal:exp; if(r.bst) known=true; });
    /* a closing balance printed at the bottom (Claude's reading) must follow too */
    if(L.closePrinted!=null&&known&&!eq(L.closePrinted,b)) breaks.push({i:L.rows.length,row:null,exp:b,diff:r2(L.closePrinted-b),close:true});
    L.breaks=breaks;
    L.closeCalc=r2(L.rows.reduce((t,r)=>t+r.delta,L.opening));
    const last=L.rows.slice().reverse().find(r=>r.bst);
    L.closeStated=L.closePrinted!=null?L.closePrinted:last?last.bal:null;
    return L;
  }

  /* ---- several files or photos of one ledger, in reading order -> one ledger ---- */
  function merge(parts){
    parts=parts.filter(P=>P&&P.rows);
    if(!parts.length) return null; if(parts.length===1){ parts[0].rows.forEach(r=>{ r.page=1; }); return parts[0]; }
    const same=(x,y)=>x.date===y.date&&eq(x.delta,y.delta)&&(x.no||'')===(y.no||'')&&(!x.bst||!y.bst||eq(x.bal,y.bal));
    const rows=[], overlaps=[];
    parts.forEach((P,k)=>{ let rs=P.rows;
      if(k>0){ let t=0; for(let n=Math.min(rows.length,rs.length);n>0;n--){ const a=rows.slice(-n); if(a.every((x,i)=>same(x,rs[i]))){ t=n; break; } } if(t){ overlaps.push({page:k+1,n:t}); rs=rs.slice(t); } }
      rs.forEach((r,i)=>rows.push({...r,page:k+1,first:i===0&&k>0})); });
    const P0=parts[0];
    const L={opening:P0.opening,openKnown:P0.openKnown,rows,quality:Math.min(...parts.map(P=>P.quality==null?1:P.quality)),mode:P0.mode,pages:parts.length,overlaps,closePrinted:parts[parts.length-1].closePrinted};
    return audit(L);
  }

  /* ---- Claude's reading: {opening, closing, rows:[{date,value_date,number,doc_type,details,debit,credit,balance,unsure}]} ---- */
  function fromJson(j){
    if(!j||!Array.isArray(j.rows)) return null;
    const aoa=[['תאריך','תאריך ערך','אסמכתא','פרטים','חובה','זכות','יתרה']];
    const num=v=>v==null||v===''?'':typeof v==='number'?v:String(v);
    if(j.opening!=null&&j.opening!=='') aoa.push(['','','','יתרת פתיחה','','',num(j.opening)]);
    const at={};
    j.rows.forEach((r,k)=>{ at[aoa.length]=k; const t=[r.doc_type,r.details].filter(Boolean).join(' ').trim();
      aoa.push([r.date||'',r.value_date||'',r.number==null?'':String(r.number),t||'',num(r.debit),num(r.credit),num(r.balance)]); });
    const L=fromSheet(aoa); if(!L) return null; L.mode='claude';
    L.rows.forEach(r=>{ const x=j.rows[at[r.src]]; if(x&&x.unsure) r.unsure=true; });
    const c=j.closing; if(c!=null&&c!==''&&isFinite(+c)){ L.closePrinted=L.balFlip?-(+c):+c; audit(L); }
    return L;
  }

  /* a balance write-off (ביטול יתרה, עיגול) is never more than 100 ₪ */
  const MAXWO=100;
  const isWriteOff=r=>{ const t=typeOf(r).t; return t==='close'||t==='round'; };
  /* the number of a check: the document number if it is all digits, else a 4 to 8 digit number among the line's numbers */
  const isChq=r=>{ const t=typeOf(r).t; return t==='chq'||t==='bounce'||(r.kind==='pay'&&/(^|\s)(ש|צ)(\s|$)|ש"ק|ש״ק/.test(r.text||'')); };
  function chqNo(r){ const no=String(r.no||''); if(/^\d{4,8}$/.test(no)) return +no;
    const c=(r.refs||[]).filter(x=>x.length>=4&&x.length<=7&&!no.includes(x)); const p=c.find(x=>x.length>=5&&x.length<=6)||c[0]; return p?+p:null; }
  /* checks: given and due dates, checks not yet due, series of postdated checks, numbers missing in a run, numbers used twice */
  function cheques(rows,to){
    const all=rows.filter(isChq).map(r=>({r,no:chqNo(r),due:r.vdate&&r.vdate!==r.date?r.vdate:r.date,given:r.date}));
    if(!all.length) return null;
    const post=all.filter(c=>days(c.due)-days(c.given)>3), dl=post.map(c=>days(c.due)-days(c.given));
    const notYet=all.filter(c=>c.due>to&&!(typeOf(c.r).t==='bounce'));
    const num=all.filter(c=>c.no!=null).sort((a,b)=>a.no-b.no||a.r.date-b.r.date);
    // runs of close numbers (one check book); a number missing inside a run
    const runs=[]; num.forEach(c=>{ const R0=runs[runs.length-1]; if(R0&&c.no-R0[R0.length-1].no<=25) R0.push(c); else runs.push([c]); });
    const missing=[]; runs.forEach(R0=>{ for(let k=1;k<R0.length;k++){ const g=R0[k].no-R0[k-1].no-1; if(g>=1&&g<=3) for(let n=R0[k-1].no+1;n<R0[k].no;n++) missing.push(n); } }); // a bigger jump is usually checks written to others from the same book
    // the same number twice (a check and its return with the same number are not counted)
    const byNo=new Map(); num.forEach(c=>{ if(!byNo.has(c.no)) byNo.set(c.no,[]); byNo.get(c.no).push(c); });
    const dupNo=[...byNo.values()].filter(g=>g.length>1&&!(g.length===2&&eq(g[0].r.delta,-g[1].r.delta))).flat();
    // a series: consecutive numbers, the same amount, about a month apart -> postdated checks given together
    const series=[]; runs.forEach(R0=>{ let cur=[R0[0]];
      const close=(a,b)=>b.no-a.no<=2&&eq(a.r.delta,b.r.delta)&&Math.abs(days(b.due)-days(a.due)-30.5)<=8;
      for(let k=1;k<=R0.length;k++){ const c=R0[k]; if(c&&close(cur[cur.length-1],c)) cur.push(c); else { if(cur.length>=3) series.push(cur); cur=c?[c]:[]; } } });
    return {n:all.length,sum:r2(all.reduce((t,c)=>t+c.r.delta,0)),list:all.map(c=>({...c.r,chq:c.no})),
      post:{n:post.length,avg:dl.length?Math.round(dl.reduce((t,d)=>t+d,0)/dl.length):0,max:dl.length?Math.max(...dl):0},
      notYet:{n:notYet.length,sum:r2(notYet.reduce((t,c)=>t+c.r.delta,0)),rows:notYet.map(c=>c.r)},
      series:series.map(S=>({from:S[0].no,to:S[S.length-1].no,n:S.length,amount:S[0].r.delta,first:S[0].due,last:S[S.length-1].due,rows:S.map(c=>c.r)})),
      missing,dupNo:dupNo.map(c=>c.r),numbered:num.length};
  }

  /* ---- one ledger read like a bookkeeper: kinds of movement, open invoices and their age, how fast they pay, things to check ---- */
  const payDay=r=>r.vdate&&r.vdate>r.date?r.vdate:r.date; // a check counts when it is due
  function analyze(L,end){
    const rows0=L.rows.filter(r=>!end||r.date<=end); if(!rows0.length) return null;
    fill(L); const inv=L.invSign;
    const to=end&&end<99990000?end:Math.max(...rows0.map(r=>r.date)), from=Math.min(...rows0.map(r=>r.date));
    const zeros=rows0.filter(r=>Math.abs(r.delta)<0.005), rows=rows0.filter(r=>Math.abs(r.delta)>=0.005);
    /* a line with no clear words that brings the balance exactly to 0, or a small amount with no document number: probably the balance written off */
    let b=L.opening; rows0.forEach(r=>{ const before=b; b=r2(b+r.delta);
      if(r.kind==='adj'||Math.abs(r.delta)<0.005) return; const t=typeOf(r);
      if(!t.sure&&r.guess&&Math.abs(b)<0.01&&Math.abs(before)>=0.01&&Math.abs(r.delta)<=100){ r.closeGuess=true; } });
    // kinds of movement
    const by=new Map(); rows.forEach(r=>{ const t=typeOf(r), k=t.label; if(!by.has(k)) by.set(k,{label:k,t:t.t,sure:t.sure,n:0,sum:0,rows:[]}); const g=by.get(k); g.n++; g.sum=r2(g.sum+r.delta); g.rows.push(r); });
    const types=[...by.values()].sort((x,y)=>Math.abs(y.sum)-Math.abs(x.sum));
    // FIFO: payments and credits close the oldest open invoices first
    const open=[]; let adv=0; const paid=[]; // adv: paid in advance (against the invoice direction)
    if(Math.abs(L.opening)>=0.01){ if(Math.sign(L.opening)===inv) open.push({r:{date:from,no:'',desc:'יתרת פתיחה',delta:L.opening,opening:true},left:Math.abs(L.opening)}); else adv=Math.abs(L.opening); }
    rows.slice().sort((x,y)=>x.date-y.date).forEach(r=>{ let v=Math.abs(r.delta);
      if(Math.sign(r.delta)===inv){ if(adv>0){ const u=Math.min(adv,v); adv=r2(adv-u); v=r2(v-u); } if(v>=0.01) open.push({r,left:v}); return; }
      const isPay=r.kind==='pay';
      while(v>=0.01&&open.length){ const o=open[0], u=Math.min(o.left,v); o.left=r2(o.left-u); v=r2(v-u); if(isPay&&!o.r.opening) paid.push({days:days(payDay(r))-days(o.r.date),amt:u}); if(o.left<0.01) open.shift(); }
      if(v>=0.01) adv=r2(adv+v); });
    const age=o=>days(to)-days(o.r.date);
    const B=[['עד 30 יום',0,30],['31 עד 60',31,60],['61 עד 90',61,90],['מעל 90 יום',91,1e9]].map(([label,lo,hi])=>{ const it=open.filter(o=>age(o)>=lo&&age(o)<=hi); return {label,n:it.length,sum:r2(it.reduce((t,o)=>t+o.left,0))}; });
    const pw=paid.reduce((t,p)=>t+p.amt,0), payDays=pw?Math.round(paid.reduce((t,p)=>t+p.days*p.amt,0)/pw):null;
    const pays=rows.filter(r=>r.kind==='pay'&&payDay(r)<=to), lastPay=pays.length?Math.max(...pays.map(payDay)):null;
    const close=r2(rows0.reduce((t,r)=>t+r.delta,L.opening));
    // things a bookkeeper would stop on
    const f2=v=>Math.abs(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
    const notes=[]; const add=(lvl,text,list)=>notes.push({lvl,text,rows:list||[]});
    if(zeros.length) add('',zeros.length===1?'שורה אחת של 0 ₪: לא משפיעה על היתרה, ולא נכנסת להתאמה.':`${zeros.length} שורות של 0 ₪: לא משפיעות על היתרה, ולא נכנסות להתאמה.`,zeros);
    const dg=dupGroups(rows); if(dg.length) add('warn',dg.length===1?'מסמך אחד שנראה רשום פעמיים (אותו סכום ואותו מספר).':`${dg.length} מסמכים שנראים רשומים פעמיים (אותו סכום ואותו מספר).`,dg.flat());
    const self=[]; { const used=new Set(); rows.forEach((x,i)=>{ if(used.has(i)) return; const j=rows.findIndex((y,k)=>k>i&&!used.has(k)&&eq(x.delta,-y.delta)&&refMatch(x,y)); if(j>=0){ used.add(i); used.add(j); self.push(x,rows[j]); } }); }
    if(self.length) add('',`${self.length/2} מסמכים שבוטלו באותה כרטסת (מסמך ומסמך הפוך עם אותו מספר). לא משפיעים על היתרה.`,self);
    const wo=rows.filter(r=>isWriteOff(r)&&Math.abs(r.delta)>MAXWO);
    if(wo.length) add('bad',(wo.length===1?'ביטול יתרה אחד':wo.length+' ביטולי יתרה')+` מעל ${MAXWO} ₪ (סה"כ ${f2(r2(wo.reduce((t,r)=>t+r.delta,0)))}). ביטול יתרה לא אמור לעבור ${MAXWO} ₪: כנראה זה תשלום, חשבונית או זיכוי שנרשמו כביטול יתרה. לבדוק מול המסמך.`,wo);
    const adj=rows.filter(r=>(r.kind==='adj'||r.closeGuess)&&!wo.includes(r)); if(adj.length){ const big=adj.filter(r=>Math.abs(r.delta)>100);
      add(big.length?'warn':'',`${adj.length} ביטולי יתרה, קיזוזים והתאמות (לא חשבוניות ולא תשלומים), סה"כ ${f2(r2(adj.reduce((t,r)=>t+r.delta,0)))}.`+(big.length?` ${big.length} מהם מעל 100 ₪: כדאי לברר מה הסיבה ומי אישר.`:' כולם סכומים קטנים.'),adj); }
    const jv=rows.filter(r=>{ const t=typeOf(r).t; return t==='jv'; }); if(jv.length) add('warn',`${jv.length} פקודות יומן או תיקונים: אלה לא מסמכים של הספק או הלקוח. כדאי לדעת מה כל אחת מתקנת.`,jv);
    const bounce=rows.filter(r=>typeOf(r).t==='bounce'); if(bounce.length) add('bad',`${bounce.length} שיקים שחזרו או בוטלו. לוודא שהחוב חזר ונגבה.`,bounce);
    const cr=rows.filter(r=>r.kind==='credit'); if(cr.length) add('',`${cr.length} חשבוניות זיכוי, סה"כ ${f2(r2(cr.reduce((t,r)=>t+r.delta,0)))}.`,cr);
    const old=open.filter(o=>age(o)>90&&!o.r.opening); if(old.length) add('bad',`${old.length} חשבוניות פתוחות יותר מ־90 יום, סה"כ ${f2(r2(old.reduce((t,o)=>t+o.left,0)))}.`,old.map(o=>o.r));
    const noNo=rows.filter(r=>(r.kind==='inv'||r.kind==='credit')&&!r.no); if(noNo.length) add('',`${noNo.length} חשבוניות בלי מספר מסמך: קשה להתאים אותן לצד השני.`,noNo);
    { let bb=L.opening, side=Math.sign(bb)||inv, flips=[]; rows0.forEach(r=>{ bb=r2(bb+r.delta); const sg=Math.abs(bb)<0.01?0:Math.sign(bb); if(sg&&sg!==side){ flips.push(r); side=sg; } });
      if(flips.length) add('',`היתרה החליפה צד ${flips.length} פעמים (פעם חוב ופעם יתרת זכות). כך נראית כרטסת עם מקדמות או תשלומים עודפים.`,flips); }
    if(lastPay&&days(to)-days(lastPay)>60&&open.length) add('warn',`התשלום האחרון היה ב־${dstr(lastPay)}, ${days(to)-days(lastPay)} יום לפני סוף התקופה, ויש חשבוניות פתוחות.`);
    if(adv>=0.01) add('',`בסוף התקופה יש ${f2(adv)} ששולמו מעבר לחשבוניות (יתרת זכות או מקדמה).`);
    const C=cheques(rows,to);
    if(C){ if(C.missing.length) add('warn',`ברצף מספרי השיקים חסרים ${C.missing.length} מספרים (${C.missing.slice(0,8).join(', ')}${C.missing.length>8?'…':''}). אולי שיק שבוטל, שניתן לספק אחר או שלא נרשם.`);
      if(C.dupNo.length) add('bad',`אותו מספר שיק מופיע יותר מפעם אחת (${[...new Set(C.dupNo.map(chqNo))].join(', ')}). לבדוק אם זה רישום כפול.`,C.dupNo);
      if(C.notYet.n) add('',`${C.notYet.n} שיקים עוד לא נפרעו בסוף התקופה, סה"כ ${f2(C.notYet.sum)}.`,C.notYet.rows); }
    const guessed=rows.filter(r=>!typeOf(r).sure).length; if(guessed) add('',`${guessed} תנועות בלי מילה ברורה: הסוג שלהן הוא ניחוש לפי קוד המסמך או לפי הכיוון.`);
    return {from,to,opening:L.opening,close,n:rows.length,invSign:inv,types,zeros,open:open.map(o=>({...o.r,left:o.left,age:age(o)})),openSum:r2(open.reduce((t,o)=>t+o.left,0)),buckets:B,adv,payDays,lastPay,notes,cheques:C};
  }

  /* ---- reconciliation ---- */
  /* document numbers: two numbers of 4 digits or more are the same document when their last 4 digits are the same
     (one program prints 00012345, the other 2345 or 912345); a 3-digit number must be the end of the other */
  const last4=x=>x.length>4?x.slice(-4):x;
  function refMatch(a,b){ for(const x of a.refs) for(const y of b.refs){ if(x.length>=4&&y.length>=4){ if(last4(x)===last4(y)) return true; continue; } const s=x.length<=y.length?x:y, l=x.length<=y.length?y:x; if(s.length>=3&&l.endsWith(s)) return true; } return false; }
  const VAT=d=>d>=20250101?18:17;
  const vatIn=r=>r2(Math.abs(r.delta)*VAT(r.date)/(100+VAT(r.date)));
  function fill(L){ // unknown kinds take the kind most common for their sign
    const by={}; L.rows.forEach(r=>{ if(r.kind&&r.kind!=='credit'&&r.kind!=='adj'){ const k=(r.delta>0?'+':'-')+r.kind; by[k]=(by[k]||0)+1; } });
    const invSign=(by['+inv']||0)+(by['-pay']||0)>=(by['-inv']||0)+(by['+pay']||0)?1:-1;
    L.invSign=invSign;
    L.rows.forEach(r=>{ if(!r.kind){ r.kind=(Math.sign(r.delta)===invSign)?'inv':'pay'; r.guess=true; } });
  }
  function balAt(L,end){ let b=L.opening; L.rows.forEach(r=>{ if(r.date<=end) b=r2(b+r.delta); }); return b; }
  /* the same document twice in one ledger: same amount and the same number (last 4 digits), or with no number the same amount, kind and day */
  function dupGroups(rows){
    const m=new Map();
    rows.forEach(r=>{ if(r.kind==='adj'||Math.abs(r.delta)<0.01) return; const refs=r.refs.filter(x=>x.length>=3).map(last4);
      const k=refs.length?r.delta.toFixed(2)+'|'+refs.sort().join(','):r.delta.toFixed(2)+'|'+r.kind+'|'+r.date;
      if(!m.has(k)) m.set(k,[]); m.get(k).push(r); });
    return [...m.values()].filter(g=>g.length>1);
  }
  function reconcile(A,B,end){
    fill(A); fill(B);
    const zeros={a:A.rows.filter(r=>r.date<=end&&Math.abs(r.delta)<0.005),b:B.rows.filter(r=>r.date<=end&&Math.abs(r.delta)<0.005)}; // invoices of 0: nothing to match
    const As=A.rows.filter(r=>r.date<=end&&Math.abs(r.delta)>=0.005), Bs0=B.rows.filter(r=>r.date<=end&&Math.abs(r.delta)>=0.005);
    // orientation: which sign of B mirrors A best
    const score=s=>{ let n=0; As.forEach(a=>{ if(Bs0.some(b=>eq(a.delta,s*b.delta)&&refMatch(a,b))) n+=2; else if(Bs0.some(b=>eq(a.delta,s*b.delta))) n++; }); return n; };
    const s=score(1)>=score(-1)?1:-1;
    const Bs=Bs0.map(r=>({...r,delta:r2(s*r.delta)}));
    const usedA=new Set(), usedB=new Set(), pairs=[];
    const pass=(test)=>{ const c=[]; As.forEach((a,i)=>{ if(usedA.has(i)) return; Bs.forEach((b,j)=>{ if(usedB.has(j)||!eq(a.delta,b.delta)) return; const t=test(a,b); if(t!==false) c.push([t,i,j]); }); });
      c.sort((x,y)=>x[0]-y[0]).forEach(([t,i,j])=>{ if(usedA.has(i)||usedB.has(j)) return; usedA.add(i); usedB.add(j); pairs.push([As[i],Bs[j]]); }); };
    // a payment is compared by the day it was made or the day it clears, whichever is closer
    const gap=(a,b)=>{ const da=[a.date,a.kind==='pay'?a.vdate:null].filter(Boolean), db=[b.date,b.kind==='pay'?b.vdate:null].filter(Boolean); let g=1e9; da.forEach(x=>db.forEach(y=>{ g=Math.min(g,Math.abs(days(x)-days(y))); })); return g; };
    const late=r=>r.kind==='pay'&&r.vdate&&r.vdate>end;
    pass((a,b)=>refMatch(a,b)&&gap(a,b)<=400?gap(a,b):false);
    pass((a,b)=>!late(a)&&!late(b)&&gap(a,b)<=35?gap(a,b):false);
    pass((a,b)=>!late(a)&&!late(b)&&a.kind===b.kind&&(a.kind!=='pay'||gap(a,b)<=70)?gap(a,b):false);
    const freeA=()=>As.map((_,i)=>i).filter(i=>!usedA.has(i)), freeB=()=>Bs.map((_,j)=>j).filter(j=>!usedB.has(j));
    /* one entry on one side = 2 to 4 entries on the other (a payment in two checks, an invoice recorded in parts) */
    const multi=[];
    const fam=r=>r.kind==='credit'?'credit':r.kind==='inv'?'inv':r.kind==='pay'?'pay':'x';
    const subsetFor=(t,pool,X,usedX,tSide)=>{
      const cand=pool.filter(k=>{ const c=X[k]; if(Math.sign(c.delta)!==Math.sign(t.delta)||Math.abs(c.delta)>=Math.abs(t.delta)-0.005||fam(c)!==fam(t)||fam(t)==='x') return false;
          if(late(c)!==late(t)) return false; const g=gap(tSide==='a'?t:c,tSide==='a'?c:t), rm=refMatch(t,c); return rm||g<=(fam(t)==='pay'?45:20); })
        .sort((p,q)=>gap(t,X[p])-gap(t,X[q])).slice(0,18);
      for(let n=2;n<=4;n++){ const pick=[]; let found=null;
        const go=(from,left)=>{ if(found) return; if(pick.length===n){ if(Math.abs(left)<0.011) found=pick.slice(); return; }
          for(let q=from;q<cand.length;q++){ const v=X[cand[q]].delta; if(Math.abs(v)>Math.abs(left)+0.005) continue; pick.push(cand[q]); go(q+1,r2(left-v)); pick.pop(); if(found) return; } };
        go(0,t.delta); if(found) return found; }
      return null; };
    freeA().forEach(i=>{ if(usedA.has(i)) return; const f=subsetFor(As[i],freeB(),Bs,usedB,'a'); if(f){ usedA.add(i); f.forEach(j=>usedB.add(j)); multi.push({a:[As[i]],b:f.map(j=>Bs[j])}); } });
    freeB().forEach(j=>{ if(usedB.has(j)) return; const f=subsetFor(Bs[j],freeA(),As,usedA,'b'); if(f){ usedB.add(j); f.forEach(i=>usedA.add(i)); multi.push({a:f.map(i=>As[i]),b:[Bs[j]]}); } });
    // entries that look like the same movement but are recorded differently on the two sides
    const mism=[];
    const digs=v=>String(Math.abs(Math.round(v*100))).split('').sort().join('');
    const explain=(a,b)=>{ const r=Math.abs(b.delta/a.delta), d=Math.abs(b.delta-a.delta);
      if(digs(a.delta)===digs(b.delta)) return 'אותם ספרות בסדר אחר, כנראה טעות הקלדה';
      if(Math.abs(r-1.18)<0.004||Math.abs(1/r-1.18)<0.004) return 'הפרש של מע"מ (18%): אצל צד אחד הסכום כולל מע"מ ואצל השני לא';
      if(Math.abs(r-1.17)<0.004||Math.abs(1/r-1.17)<0.004) return 'הפרש של מע"מ (17%): אצל צד אחד הסכום כולל מע"מ ואצל השני לא';
      if(d<=2) return 'הפרש קטן, אולי עיגול או עמלה'; return 'אותה תנועה בסכום שונה'; };
    const take=(i,j,type,why)=>{ usedA.add(i); usedB.add(j); mism.push({type,a:As[i],b:Bs[j],diff:r2(Bs[j].delta-As[i].delta),why}); };
    // 1) the same amount with the opposite sign: a credit instead of an invoice, or the reverse
    freeA().forEach(i=>{ if(usedA.has(i)) return; const a=As[i]; let best=-1,bg=1e9;
      freeB().forEach(j=>{ const b=Bs[j]; if(Math.abs(a.delta)<0.01||!eq(a.delta,-b.delta)) return;
        const cred=(a.kind==='credit'&&b.kind!=='credit')||(b.kind==='credit'&&a.kind!=='credit'), rm=refMatch(a,b);
        if(!(rm||cred)) return; const g=Math.abs(days(a.date)-days(b.date)); if(g>(rm?120:35)) return; if(g<bg){ bg=g; best=j; } });
      if(best>=0){ const b=Bs[best]; take(i,best,'flip', b.kind==='credit'?'אצלם רשום כזיכוי, ואצלנו כחשבונית רגילה':a.kind==='credit'?'אצלנו רשום כזיכוי, ואצלם כחשבונית רגילה':'אותו סכום ברישום הפוך (חובה במקום זכות)'); } });
    // 2) the same document number with a different amount
    freeA().forEach(i=>{ if(usedA.has(i)) return; const a=As[i]; let best=-1,bg=1e9;
      freeB().forEach(j=>{ const b=Bs[j]; if(!refMatch(a,b)||Math.sign(a.delta)!==Math.sign(b.delta)) return; const g=Math.abs(days(a.date)-days(b.date)); if(g>180) return; if(g<bg){ bg=g; best=j; } });
      if(best>=0) take(i,best,'amt',explain(a,Bs[best])); });
    // 3) same kind, close date, close amount, no shared number: probably the same movement
    { const c=[]; freeA().forEach(i=>freeB().forEach(j=>{ const a=As[i], b=Bs[j]; if(a.kind!==b.kind||Math.sign(a.delta)!==Math.sign(b.delta)) return;
        const g=Math.abs(days(a.date)-days(b.date)); if(g>10) return; const rel=Math.abs(a.delta-b.delta)/Math.max(Math.abs(a.delta),Math.abs(b.delta)); if(rel>0.15) return; c.push([g+rel*100,i,j]); }));
      c.sort((x,y)=>x[0]-y[0]).forEach(([,i,j])=>{ if(usedA.has(i)||usedB.has(j)) return; take(i,j,'amt','אולי אותה תנועה: '+explain(As[i],Bs[j])+' (אין אסמכתא משותפת)'); }); }
    // the same document entered twice in one ledger (matched entries count too: one copy is matched, the other is left over)
    const dupsA=dupGroups(As), dupsB=dupGroups(Bs);
    const inDup=new Set(dupsA.concat(dupsB).flat());
    let onlyA=As.filter((_,i)=>!usedA.has(i)).map(r=>inDup.has(r)?{...r,dup:true}:r), onlyB=Bs.filter((_,j)=>!usedB.has(j)).map(r=>inDup.has(r)?{...r,dup:true}:r);
    const cancel=list=>{ const out=[], gone=new Set(); list.forEach((x,i)=>{ if(gone.has(i)) return; const j=list.findIndex((y,k)=>k>i&&!gone.has(k)&&eq(x.delta,-y.delta)&&refMatch(x,y)); if(j>=0){ gone.add(i); gone.add(j); out.push(x,list[j]); } }); return {out,rest:list.filter((_,i)=>!gone.has(i))}; };
    const cA=cancel(onlyA), cB=cancel(onlyB); onlyA=cA.rest; onlyB=cB.rest;
    const balA=balAt(A,end), balB=r2(s*balAt(B,end)), openA=A.opening, openB=r2(s*B.opening);
    const sum=a=>r2(a.reduce((t,r)=>t+r.delta,0));
    const g={
      bLate:onlyB.filter(late),
      bInv:onlyB.filter(r=>r.kind==='inv'),
      bCredit:onlyB.filter(r=>r.kind==='credit'),
      bPay:onlyB.filter(r=>r.kind==='pay'&&!late(r)),
      aLate:onlyA.filter(late),
      aInv:onlyA.filter(r=>r.kind==='inv'),
      aCredit:onlyA.filter(r=>r.kind==='credit'),
      aPay:onlyA.filter(r=>r.kind==='pay'&&!late(r)),
      bAdj:onlyB.filter(r=>r.kind==='adj'&&!(isWriteOff(r)&&Math.abs(r.delta)>MAXWO)), aAdj:onlyA.filter(r=>r.kind==='adj'&&!(isWriteOff(r)&&Math.abs(r.delta)>MAXWO)),
      bWo:onlyB.filter(r=>isWriteOff(r)&&Math.abs(r.delta)>MAXWO), aWo:onlyA.filter(r=>isWriteOff(r)&&Math.abs(r.delta)>MAXWO),
      xCancel:cA.out.concat(cB.out)
    };
    const pairLines=[{k:'mFlip',items:mism.filter(m=>m.type==='flip')},{k:'mAmt',items:mism.filter(m=>m.type==='amt')}].filter(x=>x.items.length).map(x=>({...x,pairs:true,sum:r2(x.items.reduce((t,m)=>t+m.diff,0))}));
    const lines=[
      {k:'bInv',items:g.bInv},{k:'bCredit',items:g.bCredit},{k:'bPay',items:g.bPay},{k:'bLate',items:g.bLate},
      {k:'aInv',items:g.aInv,neg:true},{k:'aCredit',items:g.aCredit,neg:true},{k:'aPay',items:g.aPay,neg:true},{k:'aLate',items:g.aLate,neg:true},
      {k:'bWo',items:g.bWo},{k:'aWo',items:g.aWo,neg:true},{k:'bAdj',items:g.bAdj},{k:'aAdj',items:g.aAdj,neg:true},{k:'xCancel',items:g.xCancel,zero:true}
    ].map(x=>({...x,sum:x.zero?0:x.neg?r2(-sum(x.items)):sum(x.items)})).filter(x=>x.items.length);
    lines.push(...pairLines);
    const openDiff=r2(openB-openA);
    const check=r2(balA+lines.reduce((t,x)=>t+x.sum,0)+openDiff-balB);
    // hint: payments only in our books + their payment reversals usually sit in their opening balance
    const prior=r2(openDiff-sum(g.aPay)+sum(g.bPay.filter(r=>Math.sign(r.delta)===A.invSign))); // their reversals of checks from before the period
    /* what matters most: documents in their books that are missing in ours, and the VAT on them */
    const vatSum=a=>r2(a.reduce((t,r)=>t+vatIn(r),0));
    const missing={inv:g.bInv,credit:g.bCredit,invSum:r2(Math.abs(sum(g.bInv))),creditSum:r2(Math.abs(sum(g.bCredit))),invVat:vatSum(g.bInv),creditVat:vatSum(g.bCredit)};
    // postdated checks in either ledger (matched or not) that clear after the reconciliation day
    const postdated={a:As.filter(late),b:Bs.filter(late)};
    const ledgerChecks=side=>{ const L=side==='a'?A:B; return {breaks:(L.breaks||[]).map(x=>({...x,diff:r2(side==='b'?s*x.diff:x.diff)})),closeStated:L.closeStated==null?null:r2((side==='b'?s:1)*L.closeStated),closeCalc:r2((side==='b'?s:1)*L.closeCalc),overlaps:L.overlaps||[],pages:L.pages||1,unsure:L.rows.filter(r=>r.unsure&&r.date<=end).length}; };
    return {s,end,balA,balB,openA,openB,openDiff,lines,pairs:pairs.length,matched:pairs,multi,mism,onlyA,onlyB,check,prior,invSignA:A.invSign,
      missing,dups:{a:dupsA,b:dupsB},postdated,zeros,audit:{a:ledgerChecks('a'),b:ledgerChecks('b')}};
  }

  /* ---- the reconciliation as plain text, for Claude to explain (labels: {key:[title]}; at most `max` entries per group) ---- */
  function summaryText(x,labels,max){
    max=max||60; const f=v=>(Math.round(v*100)/100).toFixed(2);
    const row=r=>[dstr(r.date),r.vdate&&r.vdate!==r.date?'ערך '+dstr(r.vdate):'',r.no?'מס׳ '+r.no:'',(t=>t.label+(t.sure?'':' (ניחוש)'))(typeOf(r)),(r.desc||r.text||'').slice(0,80),f(r.delta),r.dup?'(אולי רישום כפול)':''].filter(Boolean).join(' | ');
    const out=['התאמת כרטסות ליום '+dstr(x.end)+'. הסכומים בכיוון של הכרטסת שלנו (חיובי = חובה אצלנו).',
      'יתרה אצלנו: '+f(x.balA)+' · יתרה אצלם: '+f(x.balB)+' · פתיחה אצלנו: '+f(x.openA)+' · פתיחה אצלם: '+f(x.openB),
      'תנועות שהותאמו אוטומטית: '+x.pairs+(Math.abs(x.check)<0.01?' · ההתאמה סגורה':' · נשאר הפרש לא מוסבר של '+f(x.check))];
    const m=x.missing; if(m&&(m.inv.length||m.credit.length)) out.push('חסרות אצלנו: '+m.inv.length+' חשבוניות ('+f(m.invSum)+', מע"מ '+f(m.invVat)+') ו־'+m.credit.length+' זיכויים ('+f(m.creditSum)+', מע"מ '+f(m.creditVat)+')');
    (x.multi||[]).forEach(g=>out.push('הותאם כמה מול אחד: אצלנו '+g.a.map(r=>(r.no||dstr(r.date))+' '+f(r.delta)).join(' + ')+' ‖ אצלם '+g.b.map(r=>(r.no||dstr(r.date))+' '+f(r.delta)).join(' + ')));
    if(x.dups) [['a','אצלנו'],['b','אצלם']].forEach(([k,w])=>x.dups[k].forEach(gr=>out.push('רישום כפול '+w+': '+gr.map(row).join(' ; '))));
    if(x.audit) [['a','אצלנו'],['b','אצלם']].forEach(([k,w])=>{ const a=x.audit[k]; a.breaks.forEach(b=>out.push('בכרטסת '+w+' היתרה המודפסת לא מתאימה '+(b.close?'בסוף':'בשורה '+row(b.row))+': הפרש '+f(b.diff)+' (אולי שורה חסרה או סכום שנקרא לא נכון)')); });
    out.push('');
    x.lines.forEach(l=>{ const t=(labels[l.k]||[l.k])[0];
      out.push('## '+t+' ('+l.items.length+' תנועות, סה"כ '+f(l.sum)+')');
      l.items.slice(0,max).forEach(it=>{ if(l.pairs) out.push('- אצלנו: '+row(it.a)+' ‖ אצלם: '+row(it.b)+' ‖ הפרש '+f(it.diff)+' ‖ '+it.why); else out.push('- '+row(it)); });
      if(l.items.length>max) out.push('- ועוד '+(l.items.length-max)+' תנועות');
      out.push(''); });
    if(Math.abs(x.openDiff)>=0.01) out.push('הפרש ביתרות הפתיחה: '+f(x.openDiff)+(x.lines.some(l=>l.k==='aPay')?' · אחרי קיזוז התשלומים שרק אצלנו נשאר '+f(x.prior):''));
    return out.join('\n').trim();
  }
  return {fromItems,fromSheet,fromJson,merge,audit,reconcile,analyze,typeOf,chqNo,summaryText,money,date,dstr,r2,balAt,vatIn,refMatch};
})();
window.MhRec=MhRec;
