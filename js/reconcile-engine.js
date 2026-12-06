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
    adj:/ביטול ית|ביטול יתרה|הפרשי אגורות|עיגול/,
    credit:/זיכוי|הנחה|הנחת|החזר סחורה|(^|\s)חז['׳]?(\s|$)|(^|\s)חלז(\s|$)|(^|\s)חשז(\s|$)|(^|\s)IK\d|(^|\s)CN\d/i,
    pay:/(^|\s)קב['׳]?(\s|$)|שיק|ש"ק|צ'ק|צ׳ק|(^|\s)צק|(^|\s)שק(\s|$)|העב|הפקדה|קבלה|(^|\s)RC\d|פריסת|בנק|קופה|מזומן|אשראי|תשלום|ויזה|ישראכרט|החזרת/i,
    inv:/חשבונית|(^|\s)חש['׳]?(\s|$)|(^|\s)חל(\s|$)|(^|\s)חן(\s|$|-)|(^|\s)IN\d|הכנסות|קניות|מכירות|חש"מ/i
  };
  function kind(text){ if(KW.adj.test(text)) return 'adj'; if(KW.credit.test(text)) return 'credit'; if(KW.pay.test(text)) return 'pay'; if(KW.inv.test(text)) return 'inv'; return ''; }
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
      run=r2(run+delta); const k=kind(r.text+' '+r.refs.join(' ')); rows.push({date:r.date,vdate:r.vdate,delta,bal:bal!=null?bal:run,text:r.text,no:k==='pay'&&r.lab.cheq?r.lab.cheq:r.lab.no,desc:r.lab.desc,refs:r.refs,kind:k});
    });
    if(opening==null) opening=0;
    return {opening, rows, quality: chainN?chain/chainN:0, mode:balMode?'balance':'columns'};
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
      raw.push({date:d,vdate:cV>=0?dt(r[cV]):null,deb,cre,amt,bal,text,no:rv.find(v=>/\d{3,}/.test(v))||rv[0]||'',desc:cDesc>=0?norm(r[cDesc]):text,refs:refsOf(rv)});
    }
    const rows=[]; let prev=opening, run=opening||0;
    raw.forEach(x=>{
      let delta;
      if(x.deb!=null||x.cre!=null) delta=r2((x.deb||0)-(x.cre||0));
      else if(x.bal!=null&&prev!=null&&x.amt!=null) delta=r2(x.bal-prev);
      else delta=x.amt||0;
      if(x.bal!=null&&prev==null&&opening==null){ opening=r2(x.bal-delta); run=opening; }
      run=r2(run+delta); prev=x.bal!=null?x.bal:run;
      rows.push({date:x.date,vdate:x.vdate,delta,bal:x.bal!=null?x.bal:run,text:x.text,no:x.no,desc:x.desc,refs:x.refs,kind:kind(x.text+' '+x.refs.join(' '))});
    });
    return {opening:opening||0, rows, quality:1, mode:'sheet'};
  }

  /* ---- Claude's reading: {opening, rows:[{date,value_date,number,details,debit,credit,balance}]} ---- */
  function fromJson(j){
    if(!j||!Array.isArray(j.rows)) return null;
    const aoa=[['תאריך','תאריך ערך','אסמכתא','פרטים','חובה','זכות','יתרה']];
    if(j.opening!=null) aoa.push(['','','','יתרת פתיחה','','',j.opening]);
    j.rows.forEach(r=>aoa.push([r.date||'',r.value_date||'',r.number||'',r.details||'',r.debit==null?'':r.debit,r.credit==null?'':r.credit,r.balance==null?'':r.balance]));
    const L=fromSheet(aoa); if(L) L.mode='claude'; return L;
  }

  /* ---- reconciliation ---- */
  function refMatch(a,b){ for(const x of a.refs) for(const y of b.refs){ const s=x.length<=y.length?x:y, l=x.length<=y.length?y:x; if(s.length>=3&&l.endsWith(s)) return true; } return false; }
  function fill(L){ // unknown kinds take the kind most common for their sign
    const by={}; L.rows.forEach(r=>{ if(r.kind&&r.kind!=='credit'&&r.kind!=='adj'){ const k=(r.delta>0?'+':'-')+r.kind; by[k]=(by[k]||0)+1; } });
    const invSign=(by['+inv']||0)+(by['-pay']||0)>=(by['-inv']||0)+(by['+pay']||0)?1:-1;
    L.invSign=invSign;
    L.rows.forEach(r=>{ if(!r.kind) r.kind=(Math.sign(r.delta)===invSign)?'inv':'pay'; });
  }
  function balAt(L,end){ let b=L.opening; L.rows.forEach(r=>{ if(r.date<=end) b=r2(b+r.delta); }); return b; }
  function reconcile(A,B,end){
    fill(A); fill(B);
    const As=A.rows.filter(r=>r.date<=end), Bs0=B.rows.filter(r=>r.date<=end);
    // orientation: which sign of B mirrors A best
    const score=s=>{ let n=0; As.forEach(a=>{ if(Bs0.some(b=>eq(a.delta,s*b.delta)&&refMatch(a,b))) n+=2; else if(Bs0.some(b=>eq(a.delta,s*b.delta))) n++; }); return n; };
    const s=score(1)>=score(-1)?1:-1;
    const Bs=Bs0.map(r=>({...r,delta:r2(s*r.delta)}));
    const usedA=new Set(), usedB=new Set(), pairs=[];
    const pass=(test)=>{ const c=[]; As.forEach((a,i)=>{ if(usedA.has(i)) return; Bs.forEach((b,j)=>{ if(usedB.has(j)||!eq(a.delta,b.delta)) return; const t=test(a,b); if(t!==false) c.push([t,i,j]); }); });
      c.sort((x,y)=>x[0]-y[0]).forEach(([t,i,j])=>{ if(usedA.has(i)||usedB.has(j)) return; usedA.add(i); usedB.add(j); pairs.push([As[i],Bs[j]]); }); };
    const gap=(a,b)=>Math.abs(days(a.date)-days(b.kind==='pay'&&b.vdate?b.vdate:b.date));
    pass((a,b)=>refMatch(a,b)?gap(a,b):false);
    const late=b=>b.kind==='pay'&&b.vdate&&b.vdate>end;
    pass((a,b)=>!late(b)&&gap(a,b)<=35?gap(a,b):false);
    pass((a,b)=>!late(b)&&a.kind===b.kind&&(a.kind!=='pay'||gap(a,b)<=70)?gap(a,b):false);
    // entries that look like the same movement but are recorded differently on the two sides
    const mism=[];
    const digs=v=>String(Math.abs(Math.round(v*100))).split('').sort().join('');
    const explain=(a,b)=>{ const r=Math.abs(b.delta/a.delta), d=Math.abs(b.delta-a.delta);
      if(digs(a.delta)===digs(b.delta)) return 'אותם ספרות בסדר אחר, כנראה טעות הקלדה';
      if(Math.abs(r-1.18)<0.004||Math.abs(1/r-1.18)<0.004) return 'הפרש של מע"מ (18%): אצל צד אחד הסכום כולל מע"מ ואצל השני לא';
      if(Math.abs(r-1.17)<0.004||Math.abs(1/r-1.17)<0.004) return 'הפרש של מע"מ (17%): אצל צד אחד הסכום כולל מע"מ ואצל השני לא';
      if(d<=2) return 'הפרש קטן, אולי עיגול או עמלה'; return 'אותה תנועה בסכום שונה'; };
    const take=(i,j,type,why)=>{ usedA.add(i); usedB.add(j); mism.push({type,a:As[i],b:Bs[j],diff:r2(Bs[j].delta-As[i].delta),why}); };
    const freeA=()=>As.map((_,i)=>i).filter(i=>!usedA.has(i)), freeB=()=>Bs.map((_,j)=>j).filter(j=>!usedB.has(j));
    // 1) the same amount with the opposite sign: a credit instead of an invoice, or the reverse
    freeA().forEach(i=>{ if(usedA.has(i)) return; const a=As[i]; let best=-1,bg=1e9;
      freeB().forEach(j=>{ const b=Bs[j]; if(Math.abs(a.delta)<0.01||!eq(a.delta,-b.delta)) return;
        const cred=(a.kind==='credit'&&b.kind!=='credit')||(b.kind==='credit'&&a.kind!=='credit'), rm=refMatch(a,b);
        if(!(rm||cred)) return; const g=Math.abs(days(a.date)-days(b.date)); if(g>(rm?120:35)) return; if(g<bg){ bg=g; best=j; } });
      if(best>=0){ const b=Bs[best]; take(i,best,'flip', b.kind==='credit'?'אצלם רשום כזיכוי, ואצלנו כחשבונית רגילה':a.kind==='credit'?'אצלנו רשום כזיכוי, ואצלם כחשבונית רגילה':'אותו סכום ברישום הפוך (חובה במקום זכות)'); } });
    // 2) the same document number with a different amount
    freeA().forEach(i=>{ if(usedA.has(i)) return; const a=As[i]; let best=-1,bg=1e9;
      freeB().forEach(j=>{ const b=Bs[j]; if(!refMatch(a,b)||Math.sign(a.delta)!==Math.sign(b.delta)) return; const g=Math.abs(days(a.date)-days(b.date)); if(g<bg){ bg=g; best=j; } });
      if(best>=0) take(i,best,'amt',explain(a,Bs[best])); });
    // 3) same kind, close date, close amount, no shared number: probably the same movement
    { const c=[]; freeA().forEach(i=>freeB().forEach(j=>{ const a=As[i], b=Bs[j]; if(a.kind!==b.kind||Math.sign(a.delta)!==Math.sign(b.delta)) return;
        const g=Math.abs(days(a.date)-days(b.date)); if(g>10) return; const rel=Math.abs(a.delta-b.delta)/Math.max(Math.abs(a.delta),Math.abs(b.delta)); if(rel>0.15) return; c.push([g+rel*100,i,j]); }));
      c.sort((x,y)=>x[0]-y[0]).forEach(([,i,j])=>{ if(usedA.has(i)||usedB.has(j)) return; take(i,j,'amt','אולי אותה תנועה: '+explain(As[i],Bs[j])+' (אין אסמכתא משותפת)'); }); }
    // a repeated entry on one side
    const keyOf=r=>r.refs&&r.refs.some(x=>x.length>=3)?r.delta+'|'+r.refs.filter(x=>x.length>=3).join(','):'';
    const dupMark=(arr,matched)=>{ const m={}; matched.concat(arr).forEach(r=>{ const k=keyOf(r); if(k) m[k]=(m[k]||0)+1; }); return arr.map(r=>{ const k=keyOf(r); return k&&m[k]>1?{...r,dup:true}:r; }); };
    let onlyA=dupMark(As.filter((_,i)=>!usedA.has(i)),As.filter((_,i)=>usedA.has(i))), onlyB=dupMark(Bs.filter((_,j)=>!usedB.has(j)),Bs.filter((_,j)=>usedB.has(j)));
    const cancel=list=>{ const out=[], gone=new Set(); list.forEach((x,i)=>{ if(gone.has(i)) return; const j=list.findIndex((y,k)=>k>i&&!gone.has(k)&&eq(x.delta,-y.delta)&&refMatch(x,y)); if(j>=0){ gone.add(i); gone.add(j); out.push(x,list[j]); } }); return {out,rest:list.filter((_,i)=>!gone.has(i))}; };
    const cA=cancel(onlyA), cB=cancel(onlyB); onlyA=cA.rest; onlyB=cB.rest;
    const balA=balAt(A,end), balB=r2(s*balAt(B,end)), openA=A.opening, openB=r2(s*B.opening);
    const sum=a=>r2(a.reduce((t,r)=>t+r.delta,0));
    const g={
      bLate:onlyB.filter(r=>r.kind==='pay'&&r.vdate&&r.vdate>end),
      bInv:onlyB.filter(r=>r.kind==='inv'),
      bCredit:onlyB.filter(r=>r.kind==='credit'),
      bPay:onlyB.filter(r=>r.kind==='pay'&&!(r.vdate&&r.vdate>end)),
      aInv:onlyA.filter(r=>r.kind==='inv'),
      aCredit:onlyA.filter(r=>r.kind==='credit'),
      aPay:onlyA.filter(r=>r.kind==='pay'),
      bAdj:onlyB.filter(r=>r.kind==='adj'), aAdj:onlyA.filter(r=>r.kind==='adj'),
      xCancel:cA.out.concat(cB.out)
    };
    const pairLines=[{k:'mFlip',items:mism.filter(m=>m.type==='flip')},{k:'mAmt',items:mism.filter(m=>m.type==='amt')}].filter(x=>x.items.length).map(x=>({...x,pairs:true,sum:r2(x.items.reduce((t,m)=>t+m.diff,0))}));
    const lines=[
      {k:'bLate',items:g.bLate},{k:'bInv',items:g.bInv},{k:'bCredit',items:g.bCredit},{k:'bPay',items:g.bPay},
      {k:'aInv',items:g.aInv,neg:true},{k:'aCredit',items:g.aCredit,neg:true},{k:'aPay',items:g.aPay,neg:true},
      {k:'bAdj',items:g.bAdj},{k:'aAdj',items:g.aAdj,neg:true},{k:'xCancel',items:g.xCancel,zero:true}
    ].map(x=>({...x,sum:x.zero?0:x.neg?r2(-sum(x.items)):sum(x.items)})).filter(x=>x.items.length);
    lines.unshift(...pairLines);
    const openDiff=r2(openB-openA);
    const check=r2(balA+lines.reduce((t,x)=>t+x.sum,0)+openDiff-balB);
    // hint: payments only in our books + their payment reversals usually sit in their opening balance
    const prior=r2(openDiff-sum(g.aPay)+sum(g.bPay.filter(r=>Math.sign(r.delta)===A.invSign))); // their reversals of checks from before the period
    return {s,end,balA,balB,openA,openB,openDiff,lines,pairs:pairs.length,matched:pairs,mism,onlyA,onlyB,check,prior,invSignA:A.invSign};
  }

  /* ---- the reconciliation as plain text, for Claude to explain (labels: {key:[title]}; at most `max` entries per group) ---- */
  function summaryText(x,labels,max){
    max=max||60; const f=v=>(Math.round(v*100)/100).toFixed(2);
    const row=r=>[dstr(r.date),r.vdate&&r.vdate!==r.date?'ערך '+dstr(r.vdate):'',r.no?'מס׳ '+r.no:'',(r.desc||r.text||'').slice(0,80),f(r.delta),r.dup?'(אולי רישום כפול)':''].filter(Boolean).join(' | ');
    const out=['התאמת כרטסות ליום '+dstr(x.end)+'. הסכומים בכיוון של הכרטסת שלנו (חיובי = חובה אצלנו).',
      'יתרה אצלנו: '+f(x.balA)+' · יתרה אצלם: '+f(x.balB)+' · פתיחה אצלנו: '+f(x.openA)+' · פתיחה אצלם: '+f(x.openB),
      'תנועות שהותאמו אוטומטית: '+x.pairs+(Math.abs(x.check)<0.01?' · ההתאמה סגורה':' · נשאר הפרש לא מוסבר של '+f(x.check)),''];
    x.lines.forEach(l=>{ const t=(labels[l.k]||[l.k])[0];
      out.push('## '+t+' ('+l.items.length+' תנועות, סה"כ '+f(l.sum)+')');
      l.items.slice(0,max).forEach(it=>{ if(l.pairs) out.push('- אצלנו: '+row(it.a)+' ‖ אצלם: '+row(it.b)+' ‖ הפרש '+f(it.diff)+' ‖ '+it.why); else out.push('- '+row(it)); });
      if(l.items.length>max) out.push('- ועוד '+(l.items.length-max)+' תנועות');
      out.push(''); });
    if(Math.abs(x.openDiff)>=0.01) out.push('הפרש ביתרות הפתיחה: '+f(x.openDiff)+(x.lines.some(l=>l.k==='aPay')?' · אחרי קיזוז התשלומים שרק אצלנו נשאר '+f(x.prior):''));
    return out.join('\n').trim();
  }
  return {fromItems,fromSheet,fromJson,reconcile,summaryText,money,date,dstr,r2,balAt};
})();
window.MhRec=MhRec;
