(function(){
  /* ---- התאמות: two ledgers (ours and theirs) -> a reconciliation table. Read in this browser; Claude only when a file can't be read here. ---- */
  const R=window.MhRec, $=id=>document.getElementById(id);
  const TOK='mahdek.mail.token', tok=()=>{ try{ return localStorage.getItem(TOK)||''; }catch(_){ return ''; } };
  const el=(tag,cls,txt)=>{ const e=document.createElement(tag); if(cls) e.className=cls; if(txt!=null) e.textContent=txt; return e; };
  const fmt=n=>{ const v=Math.abs(n).toLocaleString('he-IL',{minimumFractionDigits:2,maximumFractionDigits:2}); return n<-0.004?'('+v+')':v; };
  const S={a:null,b:null}; let res=null, endTouched=false;
  let server=null;
  async function serverUrl(){ if(server!==null) return server; try{ const r=await fetch('data/server.json',{cache:'no-store'}); const j=r.ok?await r.json():null; server=j&&/^https:\/\/[a-z0-9.-]+\.workers\.dev$/.test(j.url)?j.url:''; }catch(_){ server=''; } return server; }
  const ext=f=>(f.name.split('.').pop()||'').toLowerCase();
  const isPdf=f=>f.type==='application/pdf'||ext(f)==='pdf', isImg=f=>/^image\//.test(f.type), isSheet=f=>['xlsx','xls','csv','xlsm'].includes(ext(f));

  async function pdfItems(f){
    await window.__mhNeed('pdfjs');
    const pdf=await window.pdfjsLib.getDocument({data:new Uint8Array(await f.arrayBuffer())}).promise; const out=[];
    for(let p=1;p<=pdf.numPages;p++){ const pg=await pdf.getPage(p); const tc=await pg.getTextContent();
      tc.items.forEach(it=>{ if(it.str&&it.str.trim()) out.push({p,x:it.transform[4],y:it.transform[5],w:it.width||0,s:it.str}); }); }
    return out;
  }
  async function sheetLedger(f){
    await window.__mhNeed('xlsx'); const wb=window.XLSX.read(new Uint8Array(await f.arrayBuffer()),{type:'array'});
    for(const n of wb.SheetNames){ const L=R.fromSheet(window.XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:true,defval:''})); if(L&&L.rows.length) return L; }
    return null;
  }
  const b64=f=>new Promise((res,rej)=>{ const r=new FileReader(); r.onload=()=>res(String(r.result).split(',')[1]); r.onerror=rej; r.readAsDataURL(f); });
  const ERR={auth:'השרת לא אישר את המפתח של המחשב הזה.',no_key:'לשרת עוד אין מפתח של Claude.',too_big:'הקובץ גדול מדי בשביל Claude.',type:'Claude קורא רק PDF ותמונות.'};
  async function claudeLedger(f){
    const url=await serverUrl(); if(!url) throw new Error('השרת של מהדק עוד לא מחובר, אז Claude לא זמין כאן.');
    if(!tok()) throw new Error('חסר המפתח של מהדק במחשב הזה.');
    const mime=isPdf(f)?'application/pdf':(f.type||'image/jpeg');
    const r=await fetch(url+'/ledger',{method:'POST',headers:{Authorization:'Bearer '+tok(),'X-Mime':mime,'Content-Type':'text/plain'},body:await b64(f)});
    const j=await r.json().catch(()=>({}));
    if(!r.ok||!j.result) throw new Error(ERR[j.error]||(j.error==='claude'?'Claude לא ענה. אולי נגמר הקרדיט בחשבון ה־API.':'Claude לא הצליח לקרוא את הכרטסת.'));
    const L=R.fromJson(j.result); if(!L||!L.rows.length) throw new Error('Claude לא מצא תנועות בקובץ.'); return L;
  }

  async function load(side,f,forceClaude){
    S[side]={f,busy:true,msg:forceClaude?'Claude קורא את הכרטסת…':'קורא את הכרטסת…'}; drawSide(side); hideRes();
    try{
      let L=null, how='local', note='';
      if(!forceClaude){
        if(isSheet(f)) L=await sheetLedger(f);
        else if(isPdf(f)) L=R.fromItems(await pdfItems(f));
        else if(!isImg(f)) throw new Error('סוג קובץ לא נתמך. מעלים PDF, Excel או CSV.');
      }
      const weak=!L||L.rows.length<2||L.quality<0.7;
      if(forceClaude||(weak&&(isPdf(f)||isImg(f)))){
        try{ S[side].msg='Claude קורא את הכרטסת…'; drawSide(side); L=await claudeLedger(f); how='claude'; }
        catch(e){ if(!L||!L.rows.length) throw e; note=e.message; }
      }
      if(!L||!L.rows.length) throw new Error('לא מצאתי תנועות בקובץ. אם זה Excel, ודאו שיש בו עמודות תאריך וחובה/זכות.');
      S[side]={f,L,how,note,weak:L.quality<0.7&&how==='local'};
    }catch(e){ S[side]={f,err:e.message||'לא הצלחתי לקרוא את הקובץ.'}; }
    drawSide(side); if(S.a&&S.a.L&&!endTouched) $('rcEnd').value=defEnd(); run();
  }

  function defEnd(){ const rows=S.a.L.rows; const last=Math.max(...rows.map(r=>r.date)); const y=Math.floor(last/10000), m=Math.floor(last/100)%100;
    const n=m===12?y*10000+1231:last; return Math.floor(n/10000)+'-'+String(Math.floor(n/100)%100).padStart(2,'0')+'-'+String(n%100).padStart(2,'0'); }
  const endNum=()=>{ const v=$('rcEnd').value; return v?+v.replace(/-/g,''):99991231; };

  function drawSide(side){
    const box=$('rc-'+side+'-st'), x=S[side]; box.textContent=''; box.hidden=!x;
    $('rc-'+side).classList.toggle('has',!!x);
    if(!x) return;
    const h=el('div','rc-fn'); h.appendChild(el('b',null,x.f.name)); box.appendChild(h);
    if(x.busy){ box.appendChild(el('p','rc-msg',x.msg)); return; }
    if(x.err){ box.appendChild(el('p','rc-msg bad',x.err)); }
    if(x.L){ const L=x.L, ds=L.rows.map(r=>r.date), close=R.balAt(L,99991231);
      const p=el('p','rc-meta'); p.textContent=`${L.rows.length} תנועות · ${R.dstr(Math.min(...ds))} עד ${R.dstr(Math.max(...ds))} · פתיחה ${fmt(L.opening)} · סגירה ${fmt(close)}`; box.appendChild(p);
      const t=el('span','rc-how '+(x.how==='claude'?'cl':x.weak?'weak':'ok'),x.how==='claude'?'נקרא עם Claude':x.weak?'נקרא במחשב, לא בטוח':'נקרא במחשב'); box.appendChild(t);
      if(x.note) box.appendChild(el('p','rc-msg',x.note)); }
    const acts=el('div','rc-acts');
    if(isPdf(x.f)||isImg(x.f)){ const b=el('button','py-btn','קריאה עם Claude'); b.type='button'; b.title='כשהקריאה במחשב לא מדויקת, Claude קורא את הקובץ (עולה קרדיט)'; b.onclick=()=>load(side,x.f,true); acts.appendChild(b); }
    const rm=el('button','py-btn','הסרה'); rm.type='button'; rm.onclick=()=>{ S[side]=null; drawSide(side); hideRes(); }; acts.appendChild(rm);
    box.appendChild(acts);
  }

  const TXT={
    mFlip:['אותה תנועה רשומה הפוך (זיכוי במקום חשבונית או להפך)','לבדוק את המסמך המקורי: אם זו חשבונית, הצד שרשם זיכוי צריך לתקן, ולהפך.'],
    mAmt:['אותה תנועה בסכום שונה (תשלום או חשבונית לא נכונים)','לבדוק מול המסמך או הבנק מה הסכום הנכון, ולבקש מהצד הטועה לתקן.'],
    bLate:['תשלומים דחויים שהם רשמו לפני הפירעון','הפרש עיתוי: שיקים שאצלם נרשמו כשהתקבלו, ואצלנו ייפרעו אחרי תאריך ההתאמה. לא צריך לתקן.'],
    bInv:['חשבוניות שרשומות אצלם וחסרות אצלנו','לחפש אצלנו לפי הסכום (אולי נרשמו בכרטיס אחר). אם לא נמצאו, לבקש העתקים ולרשום.'],
    bCredit:['זיכויים שרשומים אצלם וחסרים אצלנו','לבקש את חשבוניות הזיכוי ולרשום.'],
    bPay:['תשלומים או ביטולי תשלום שרשומים רק אצלם','למשל שיק שחזר או נשלף. לבדוק מול הבנק.'],
    aInv:['חשבוניות שרשומות רק אצלנו','לבדוק את המסמך: אולי חשבונית של ספק אחר שנרשמה בכרטיס הזה, או רישום כפול.'],
    aCredit:['זיכויים שרשומים רק אצלנו','לבקש מהם לרשום את הזיכוי, או לבדוק שהוא שייך לכרטיס הזה.'],
    bAdj:['ביטולי יתרה והתאמות שרשומים רק אצלם','בדרך כלל אגורות או שקלים בודדים שהם מחקו. אפשר להשאיר.'],
    aAdj:['ביטולי יתרה והתאמות שרשומים רק אצלנו','בדרך כלל אגורות או שקלים בודדים. אפשר להשאיר.'],
    xCancel:['רשומות שבוטלו באותה כרטסת (סה״כ 0)','מסמך ומסמך שמבטל אותו. לא משפיע על ההתאמה.'],
    aPay:['תשלומים שרשומים רק אצלנו','לרוב שיקים שהם רשמו כבר בתקופה הקודמת (בתוך יתרת הפתיחה שלהם). אחרת, לשלוח להם אסמכתא.']
  };
  const state=(v,inv)=>Math.abs(v)<0.01?'מאוזן':Math.sign(v)===inv?'חשבוניות פתוחות':'שולם יותר מהחשבוניות';
  function hideRes(){ res=null; $('rcRes').hidden=true; $('rcRes').textContent=''; }
  function run(){
    if(!(S.a&&S.a.L&&S.b&&S.b.L)){ hideRes(); $('rcBar').hidden=!(S.a&&S.a.L); return; }
    $('rcBar').hidden=false;
    res=R.reconcile(S.a.L,S.b.L,endNum()); draw();
  }
  function itemsTable(items){
    const t=el('table','rc-it'), hd=t.createTHead().insertRow(); ['תאריך','ערך','מס׳','פרטים','סכום'].forEach(h=>{ const c=el('th',null,h); c.scope='col'; hd.appendChild(c); });
    const tb=t.createTBody(); items.forEach(r=>{ const tr=tb.insertRow(); [R.dstr(r.date),r.vdate&&r.vdate!==r.date?R.dstr(r.vdate):'',r.no||'',(r.desc||r.text||'')+(r.dup?' · רישום כפול?':''),fmt(r.delta)].forEach((v,i)=>{ const c=tr.insertCell(); c.textContent=v; if(i===4) c.className='n'; }); });
    return t;
  }
  function pairTable(items){
    const t=el('table','rc-it'), hd=t.createTHead().insertRow(); ['תאריך','מס׳','אצלנו','אצלם','הפרש','מה נראה'].forEach(h=>{ const c=el('th',null,h); c.scope='col'; hd.appendChild(c); });
    const tb=t.createTBody(); items.forEach(m=>{ const tr=tb.insertRow(); const r=m.a, o=m.b;
      [R.dstr(r.date)+(o.date!==r.date?' / '+R.dstr(o.date):''),r.no||o.no||'',fmt(r.delta),fmt(o.delta),fmt(m.diff),m.why].forEach((v,i)=>{ const c=tr.insertCell(); c.textContent=v; if(i>=2&&i<=4) c.className='n'; }); });
    return t;
  }
  function draw(){
    const box=$('rcRes'); box.textContent=''; box.hidden=false; const x=res, inv=x.invSignA;
    const card=el('section','py-card rc-card');
    const h=el('div','rc-h'); h.appendChild(el('h3',null,'טבלת ההתאמה ליום '+R.dstr(x.end)));
    const ok=el('span','rc-ok '+(Math.abs(x.check)<0.01?'ok':'bad'),Math.abs(x.check)<0.01?'ההתאמה סגורה':'יש הפרש של '+fmt(x.check)); h.appendChild(ok); card.appendChild(h);
    card.appendChild(el('p','sub',`${x.pairs} תנועות הותאמו אוטומטית. הסכומים בכיוון של הכרטסת שלנו.`));
    const tbl=el('table','rc-tb'), tb=tbl.createTBody();
    const row=(label,sub,v,cls)=>{ const tr=tb.insertRow(); if(cls) tr.className=cls; const a=tr.insertCell(); a.appendChild(el('span',null,label)); if(sub) a.appendChild(el('small',null,sub)); const b=tr.insertCell(); b.className='n'; b.textContent=fmt(v); return tr; };
    row('יתרה בכרטסת שלנו',state(x.balA,inv),x.balA,'tot');
    x.lines.forEach(l=>{ const tr=row((l.zero?'':l.sum>=0?'➕ ':'➖ ')+TXT[l.k][0],l.items.length+' תנועות',l.sum);
      const d=el('details','rc-d'); const s=el('summary',null,'פירוט ומה לעשות'); d.appendChild(s); d.appendChild(el('p','rc-do',TXT[l.k][1])); d.appendChild(l.pairs?pairTable(l.items):itemsTable(l.items));
      const tr2=tb.insertRow(); tr2.className='det'; const c=tr2.insertCell(); c.colSpan=2; c.appendChild(d); });
    if(Math.abs(x.openDiff)>=0.01) row((x.openDiff>=0?'➕ ':'➖ ')+'הפרש ביתרות הפתיחה',`פתיחה אצלנו ${fmt(x.openA)} · אצלם ${fmt(x.openB)}`,x.openDiff);
    row('יתרה בכרטסת שלהם',state(x.balB,inv),x.balB,'tot');
    card.appendChild(tbl);
    if(Math.abs(x.openDiff)>=0.01&&x.lines.some(l=>l.k==='aPay')){
      const p=el('p','rc-hint'); p.textContent=Math.abs(x.prior)<0.01?'התשלומים שרשומים רק אצלנו מסבירים את כל הפרש הפתיחה: הם נרשמו אצלם בתקופה הקודמת. אין הפרש משנים קודמות.':`אחרי קיזוז התשלומים שרשומים רק אצלנו (כנראה נרשמו אצלם בתקופה הקודמת) מהפרש הפתיחה, נשארים ${fmt(x.prior)} לבירור מול הכרטסות של התקופה הקודמת.`; card.appendChild(p); }
    const fix=x.lines.filter(l=>['bInv','bCredit','aInv'].includes(l.k)).reduce((t,l)=>t+l.sum,0);
    if(Math.abs(fix)>=0.01){ const after=R.r2(x.balA+fix); card.appendChild(el('p','rc-hint',`אחרי תיקון החשבוניות והזיכויים, היתרה אצלנו תהיה ${fmt(after)} (${state(after,inv)}).`)); }
    const acts=el('div','py-acts'); const ex=el('button','py-btn dark','הורדה לאקסל'); ex.type='button'; ex.onclick=toExcel; acts.appendChild(ex); card.appendChild(acts);
    box.appendChild(card);
  }
  async function toExcel(){
    const x=res; if(!x) return; await window.__mhNeed('xlsx'); const X=window.XLSX;
    const n=v=>Math.round(v*100)/100;
    const a=[['התאמת כרטסות ליום '+R.dstr(x.end)],['הכרטסת שלנו',S.a.f.name],['הכרטסת שלהם',S.b.f.name],[],['','סכום'],['יתרה בכרטסת שלנו',n(x.balA)]];
    x.lines.forEach(l=>a.push([TXT[l.k][0],n(l.sum)]));
    if(Math.abs(x.openDiff)>=0.01) a.push(['הפרש ביתרות הפתיחה',n(x.openDiff)]);
    a.push(['יתרה בכרטסת שלהם',n(x.balB)],['בדיקה (צריך להיות 0)',n(x.check)],[]);
    x.lines.forEach(l=>{ if(l.pairs){ a.push([TXT[l.k][0]],['תאריך','מס׳','אצלנו','אצלם','הפרש','מה נראה']); l.items.forEach(m=>a.push([R.dstr(m.a.date),m.a.no||m.b.no||'',n(m.a.delta),n(m.b.delta),n(m.diff),m.why])); a.push([]); return; } a.push([TXT[l.k][0]],['תאריך','תאריך ערך','מס׳','פרטים','סכום']); l.items.forEach(r=>a.push([R.dstr(r.date),r.vdate&&r.vdate!==r.date?R.dstr(r.vdate):'',r.no||'',r.desc||r.text||'',n(r.delta)])); a.push([]); });
    const ws=X.utils.aoa_to_sheet(a); ws['!cols']=[{wch:44},{wch:14},{wch:14},{wch:34},{wch:14}]; ws['!views']=[{RTL:true}];
    const wb=X.utils.book_new(); wb.Workbook={Views:[{RTL:true}]}; X.utils.book_append_sheet(wb,ws,'התאמה');
    X.writeFile(wb,'התאמה '+R.dstr(x.end).replace(/\//g,'.')+'.xlsx');
  }

  ['a','b'].forEach(side=>{
    const inp=$('rc-'+side+'-f'), drop=$('rc-'+side);
    inp.addEventListener('change',()=>{ if(inp.files[0]) load(side,inp.files[0]); inp.value=''; });
    drop.addEventListener('dragover',e=>{ e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave',()=>drop.classList.remove('over'));
    drop.addEventListener('drop',e=>{ e.preventDefault(); drop.classList.remove('over'); const f=e.dataTransfer.files[0]; if(f) load(side,f); });
  });
  $('rcEnd').addEventListener('change',()=>{ endTouched=true; run(); });
})();
