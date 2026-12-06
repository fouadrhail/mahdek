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
    /* CSV: the payroll reader (UTF-8 with or without BOM, UTF-16, Windows-1255; comma, semicolon or tab). The Excel reader garbles Hebrew in a UTF-8 CSV without a BOM */
    if(ext(f)==='csv'&&window.MhPay){ const L=R.fromSheet(window.MhPay.csvRows(await f.arrayBuffer())); return L&&L.rows.length?L:null; }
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
    const acts=el('div','py-acts'); const ex=el('button','py-btn dark','הורדה לאקסל'); ex.type='button'; ex.onclick=toExcel; acts.appendChild(ex);
    const pr=el('button','py-btn','הדפסה / PDF'); pr.type='button'; pr.title='דוח התאמה מסודר להדפסה או לשמירה כ־PDF, לשליחה ללקוח או לספק'; pr.onclick=printReport; acts.appendChild(pr);
    if(x.lines.some(l=>!l.zero)){ const ai=el('button','py-btn','הסבר מ־Claude'); ai.type='button'; ai.id='rcAiBtn'; ai.title='שולח ל־Claude את טבלת ההתאמה והתנועות הפתוחות (לא את הקבצים), ומקבל הסבר למה כל פער קרה ומה לעשות'; ai.onclick=explain; acts.appendChild(ai); }
    card.appendChild(acts);
    const aiBox=el('div','rc-ai'); aiBox.id='rcAi'; aiBox.hidden=true; aiBox.setAttribute('role','status'); card.appendChild(aiBox);
    box.appendChild(card);
  }
  /* Claude explains the gaps: only the table and the open entries are sent (built by MhRec.summaryText), never the files */
  async function explain(){
    const x=res, b=$('rcAiBtn'), out=$('rcAi'); if(!x||!b||!out) return;
    const show=(t,bad)=>{ out.hidden=false; out.classList.toggle('bad',!!bad); out.textContent=t; };
    try{
      const url=await serverUrl(); if(!url) throw new Error('השרת של מהדק עוד לא מחובר, אז Claude לא זמין כאן.');
      if(!tok()) throw new Error('חסר המפתח של מהדק במחשב הזה (מחברים אותו במסך המיילים).');
      b.disabled=true; show('Claude קורא את ההתאמה…');
      const r=await fetch(url+'/explain',{method:'POST',headers:{Authorization:'Bearer '+tok(),'Content-Type':'application/json'},body:JSON.stringify({summary:R.summaryText(x,TXT)})});
      const j=await r.json().catch(()=>({}));
      if(!r.ok||!j.answer) throw new Error(ERR[j.error]||(j.error==='claude'?'Claude לא ענה. אולי נגמר הקרדיט בחשבון ה־API.':'Claude לא הצליח להסביר את ההתאמה.'));
      if(res!==x) return; // the reconciliation changed meanwhile
      out.textContent=''; out.classList.remove('bad'); out.hidden=false;
      out.appendChild(el('h4',null,'ההסבר של Claude'));
      out.appendChild(el('div','rc-ai-t',j.answer));
      out.appendChild(el('p','rc-ai-n','Claude יכול לטעות. כדאי לבדוק מול המסמכים לפני שמתקנים.'));
    }catch(e){ show(e.message||'משהו השתבש.',true); }
    finally{ b.disabled=false; }
  }
  /* a clean report in a hidden frame: the browser prints it or saves it as PDF */
  function printReport(){
    const x=res; if(!x) return;
    const esc=v=>String(v==null?'':v).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    const tr=(cells,cls)=>'<tr'+(cls?' class="'+cls+'"':'')+'>'+cells.map((c,i)=>'<td'+(typeof c==='number'?' class="n"':'')+'>'+esc(typeof c==='number'?fmt(c):c)+'</td>').join('')+'</tr>';
    const th=h=>'<tr>'+h.map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr>';
    let sum=tr(['יתרה בכרטסת שלנו',x.balA],'tot');
    x.lines.forEach(l=>{ sum+=tr([TXT[l.k][0]+' ('+l.items.length+')',l.sum]); });
    if(Math.abs(x.openDiff)>=0.01) sum+=tr(['הפרש ביתרות הפתיחה',x.openDiff]);
    sum+=tr(['יתרה בכרטסת שלהם',x.balB],'tot');
    let det='';
    x.lines.forEach(l=>{ det+='<h2>'+esc(TXT[l.k][0])+'</h2><p class="do">'+esc(TXT[l.k][1])+'</p><table>';
      if(l.pairs){ det+=th(['תאריך','מס׳','אצלנו','אצלם','הפרש','מה נראה']); l.items.forEach(m=>{ det+=tr([R.dstr(m.a.date),m.a.no||m.b.no||'',m.a.delta,m.b.delta,m.diff,m.why]); }); }
      else { det+=th(['תאריך','ערך','מס׳','פרטים','סכום']); l.items.forEach(r=>{ det+=tr([R.dstr(r.date),r.vdate&&r.vdate!==r.date?R.dstr(r.vdate):'',r.no||'',(r.desc||r.text||'')+(r.dup?' · רישום כפול?':''),r.delta]); }); }
      det+='</table>'; });
    const ok=Math.abs(x.check)<0.01;
    const html='<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><title>התאמה '+esc(R.dstr(x.end))+'</title><style>'+
      'body{font-family:Rubik,Arial,sans-serif;color:#111;margin:24px;font-size:12px}h1{font-size:18px;margin:0 0 4px}h2{font-size:14px;margin:18px 0 4px}'+
      '.meta{color:#555;margin:0 0 12px}table{width:100%;border-collapse:collapse;margin:4px 0}td,th{border-bottom:1px solid #ddd;padding:4px 6px;text-align:right;vertical-align:top}'+
      'th{background:#f3f3f3}.n{text-align:left;direction:ltr;white-space:nowrap;font-variant-numeric:tabular-nums}.tot td{font-weight:600;border-top:2px solid #111}'+
      '.do{color:#555;margin:0 0 4px}.st{display:inline-block;padding:2px 8px;border-radius:10px;background:'+(ok?'#e3f4e8':'#fbe4e4')+'}@page{margin:14mm}</style></head><body>'+
      '<h1>התאמת כרטסות ליום '+esc(R.dstr(x.end))+'</h1><p class="meta">הכרטסת שלנו: '+esc(S.a.f.name)+' · הכרטסת שלהם: '+esc(S.b.f.name)+' · '+x.pairs+' תנועות הותאמו · <span class="st">'+(ok?'ההתאמה סגורה':'הפרש לא מוסבר: '+esc(fmt(x.check)))+'</span></p>'+
      '<table>'+sum+'</table>'+det+'<p class="meta" style="margin-top:18px">הופק במהדק · הסכומים בכיוון של הכרטסת שלנו</p></body></html>';
    const f=document.createElement('iframe'); f.setAttribute('aria-hidden','true'); f.style.cssText='position:fixed;width:0;height:0;border:0;left:-9999px';
    document.body.appendChild(f); const d=f.contentDocument; d.open(); d.write(html); d.close();
    setTimeout(()=>{ try{ f.contentWindow.focus(); f.contentWindow.print(); }catch(_){} setTimeout(()=>f.remove(),60000); },300);
  }
  async function toExcel(){
    const x=res; if(!x) return; await window.__mhNeed('xlsx'); const X=window.XLSX;
    const n=v=>Math.round(v*100)/100;
    const a=[['התאמת כרטסות ליום '+R.dstr(x.end)],['הכרטסת שלנו',S.a.f.name],['הכרטסת שלהם',S.b.f.name],[],['','סכום'],['יתרה בכרטסת שלנו',n(x.balA)]];
    x.lines.forEach(l=>a.push([TXT[l.k][0],n(l.sum)]));
    if(Math.abs(x.openDiff)>=0.01) a.push(['הפרש ביתרות הפתיחה',n(x.openDiff)]);
    a.push(['יתרה בכרטסת שלהם',n(x.balB)],['בדיקה (צריך להיות 0)',n(x.check)],[]);
    x.lines.forEach(l=>{ if(l.pairs){ a.push([TXT[l.k][0]],['תאריך','מס׳','אצלנו','אצלם','הפרש','מה נראה']); l.items.forEach(m=>a.push([R.dstr(m.a.date),m.a.no||m.b.no||'',n(m.a.delta),n(m.b.delta),n(m.diff),m.why])); a.push([]); return; } a.push([TXT[l.k][0]],['תאריך','תאריך ערך','מס׳','פרטים','סכום']); l.items.forEach(r=>a.push([R.dstr(r.date),r.vdate&&r.vdate!==r.date?R.dstr(r.vdate):'',r.no||'',(r.desc||r.text||'')+(r.dup?' · רישום כפול?':''),n(r.delta)])); a.push([]); });
    /* numbers as numbers with thousands separators, so the file can be summed and filtered */
    const money=ws=>{ Object.keys(ws).forEach(k=>{ if(k[0]!=='!'&&ws[k].t==='n') ws[k].z='#,##0.00;(#,##0.00)'; }); return ws; };
    const ws=money(X.utils.aoa_to_sheet(a)); ws['!cols']=[{wch:44},{wch:14},{wch:14},{wch:34},{wch:14},{wch:40}]; ws['!views']=[{RTL:true}];
    const m=[['תאריך אצלנו','תאריך אצלם','מס׳ אצלנו','מס׳ אצלם','פרטים אצלנו','פרטים אצלם','סכום']];
    (x.matched||[]).forEach(([p,q])=>m.push([R.dstr(p.date),R.dstr(q.date),p.no||'',q.no||'',p.desc||p.text||'',q.desc||q.text||'',n(p.delta)]));
    const ws2=money(X.utils.aoa_to_sheet(m)); ws2['!cols']=[{wch:12},{wch:12},{wch:12},{wch:12},{wch:30},{wch:30},{wch:14}]; ws2['!views']=[{RTL:true}];
    const wb=X.utils.book_new(); wb.Workbook={Views:[{RTL:true}]}; X.utils.book_append_sheet(wb,ws,'התאמה'); X.utils.book_append_sheet(wb,ws2,'תנועות שהותאמו');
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
