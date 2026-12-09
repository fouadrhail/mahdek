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
    const pdf=await window.pdfjsLib.getDocument({data:await (window.__mhTextPdf||(x=>x))(new Uint8Array(await f.arrayBuffer()))}).promise; const out=[];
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
  const ERR={auth:'השרת לא אישר את המפתח של המחשב הזה.',no_key:'לשרת עוד אין מפתח של Claude.',too_big:'הקובץ גדול מדי בשביל Claude.',type:'Claude קורא רק PDF ותמונות.',long:'בעמוד יש יותר מדי שורות לקריאה אחת. מצלמים חצי עמוד בכל צילום.'};
  /* a photo is sent as a JPEG of at most 2400 px on the long side: sharp enough for small digits, small enough to send */
  const canvasJpeg=c=>new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error('לא הצלחתי להכין את התמונה.')),'image/jpeg',0.86));
  async function photoJpeg(f){
    let bmp; try{ bmp=await createImageBitmap(f,{imageOrientation:'from-image'}); }
    catch(_){ throw new Error('הדפדפן לא פותח את התמונה '+f.name+(/heic|heif/i.test(f.type+f.name)?' (HEIC). בטלפון: הגדרות ← מצלמה ← פורמטים ← "התאמה מרבית", או שולחים כ־JPG.':'.')); }
    const k=Math.min(1,2400/Math.max(bmp.width,bmp.height)), c=document.createElement('canvas');
    c.width=Math.round(bmp.width*k); c.height=Math.round(bmp.height*k); c.getContext('2d').drawImage(bmp,0,0,c.width,c.height); bmp.close&&bmp.close();
    return canvasJpeg(c);
  }
  /* a PDF page drawn as an image (for scanned PDFs: each page is read on its own, so a long ledger is not cut off) */
  async function pdfPages(f){
    await window.__mhNeed('pdfjs');
    const pdf=await window.pdfjsLib.getDocument({data:await (window.__mhTextPdf||(x=>x))(new Uint8Array(await f.arrayBuffer()))}).promise, out=[];
    for(let p=1;p<=pdf.numPages;p++) out.push(async()=>{ const pg=await pdf.getPage(p); const v0=pg.getViewport({scale:1}); const v=pg.getViewport({scale:Math.min(3,2200/Math.max(v0.width,v0.height))});
      const c=document.createElement('canvas'); c.width=Math.round(v.width); c.height=Math.round(v.height); const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height);
      await pg.render({canvasContext:g,viewport:v}).promise; return canvasJpeg(c); });
    return out;
  }
  async function claudeLedger(blob,mime){
    const url=await serverUrl(); if(!url) throw new Error('השרת של מהדק עוד לא מחובר, אז Claude לא זמין כאן.');
    if(!tok()) throw new Error('חסר המפתח של מהדק במחשב הזה.');
    const r=await fetch(url+'/ledger',{method:'POST',headers:{Authorization:'Bearer '+tok(),'X-Mime':mime,'Content-Type':'text/plain'},body:await b64(blob)});
    const j=await r.json().catch(()=>({}));
    if(!r.ok||!j.result) throw new Error(ERR[j.error]||(j.error==='claude'?'Claude לא ענה. אולי נגמר הקרדיט בחשבון ה־API.':'Claude לא הצליח לקרוא את הכרטסת.'));
    const L=R.fromJson(j.result); if(!L) throw new Error('Claude לא מצא תנועות.'); return L;
  }
  /* jobs: functions returning a ledger part; at most 3 at a time to Claude, results kept in order */
  async function runJobs(jobs,tick){ const out=new Array(jobs.length); let next=0, done=0;
    const worker=async()=>{ while(next<jobs.length){ const k=next++; out[k]=await jobs[k](); done++; tick(done,jobs.length); } };
    await Promise.all(Array.from({length:Math.min(3,jobs.length)},worker)); return out; }

  const byName=(a,b)=>a.name.localeCompare(b.name,'he',{numeric:true});
  async function load(side,files,forceClaude,append){
    files=files.slice().sort(byName); if(append&&S[side]&&S[side].files) files=S[side].files.concat(files);
    S[side]={files,busy:true,msg:'קורא את הכרטסת…'}; drawSide(side); hideRes();
    const say=m=>{ S[side].msg=m; drawSide(side); };
    try{
      const jobs=[], notes=[]; let how='local', weak=false, claudeN=0;
      for(const f of files){
        if(isSheet(f)&&!forceClaude){ jobs.push(async()=>{ const L=await sheetLedger(f); if(!L) throw new Error('ב־'+f.name+' לא מצאתי עמודות תאריך וחובה/זכות.'); return L; }); continue; }
        if(isImg(f)){ claudeN++; jobs.push(async()=>claudeLedger(await photoJpeg(f),'image/jpeg')); continue; }
        if(isPdf(f)){
          let L=null; if(!forceClaude){ try{ L=R.fromItems(await pdfItems(f)); }catch(_){ L=null; } }
          if(L&&L.rows.length>=2&&L.quality>=0.7&&!forceClaude){ jobs.push(async()=>L); continue; }
          let pages=[]; try{ pages=await pdfPages(f); }catch(e){ if(L&&L.rows.length){ jobs.push(async()=>L); weak=true; continue; } throw e; }
          const local=L;
          pages.forEach(pg=>{ claudeN++; jobs.push(async()=>{ try{ return await claudeLedger(await pg(),'image/jpeg'); }catch(e){ if(local&&local.rows.length&&pages.length===1){ notes.push(e.message); weak=true; return local; } throw e; } }); });
          continue;
        }
        throw new Error('סוג קובץ לא נתמך: '+f.name+'. מעלים PDF, Excel, CSV או צילום.');
      }
      if(claudeN){ how='claude'; say(claudeN>1?`Claude קורא ${claudeN} עמודים…`:'Claude קורא את הכרטסת…'); }
      const parts=await runJobs(jobs,(d,n)=>{ if(claudeN&&n>1) say(`Claude קורא: ${d} מתוך ${n} עמודים`); });
      const L=R.merge(parts);
      if(!L||!L.rows.length) throw new Error('לא מצאתי תנועות. אם זה Excel, ודאו שיש בו עמודות תאריך וחובה/זכות.');
      if(how==='claude'&&parts.some(P=>P.mode!=='claude')) how='mixed';
      S[side]={files,L,how,note:notes.join(' '),weak:weak||(L.quality<0.7&&how==='local')};
    }catch(e){ S[side]={files,err:e.message||'לא הצלחתי לקרוא את הקובץ.'}; }
    drawSide(side); if(S.a&&S.a.L&&!endTouched) $('rcEnd').value=defEnd(); run();
  }

  function defEnd(){ const rows=S.a.L.rows; const last=Math.max(...rows.map(r=>r.date)); const y=Math.floor(last/10000), m=Math.floor(last/100)%100;
    const n=m===12?y*10000+1231:last; return Math.floor(n/10000)+'-'+String(Math.floor(n/100)%100).padStart(2,'0')+'-'+String(n%100).padStart(2,'0'); }
  const endNum=()=>{ const v=$('rcEnd').value; return v?+v.replace(/-/g,''):99991231; };
  const names=x=>x.files.length===1?x.files[0].name:x.files.length+' קבצים: '+x.files.map(f=>f.name).join(', ');

  function drawSide(side){
    const box=$('rc-'+side+'-st'), x=S[side]; box.textContent=''; box.hidden=!x;
    $('rc-'+side).classList.toggle('has',!!x);
    if(!x) return;
    const h=el('div','rc-fn'); h.appendChild(el('b',null,names(x))); box.appendChild(h);
    if(x.busy){ box.appendChild(el('p','rc-msg',x.msg)); return; }
    if(x.err){ box.appendChild(el('p','rc-msg bad',x.err)); }
    if(x.L){ const L=x.L, ds=L.rows.map(r=>r.date);
      const p=el('p','rc-meta'); p.textContent=`${L.rows.length} תנועות${L.pages>1?' ב־'+L.pages+' עמודים':''} · ${R.dstr(Math.min(...ds))} עד ${R.dstr(Math.max(...ds))} · פתיחה ${fmt(L.opening)} · סגירה ${fmt(L.closeCalc)}`; box.appendChild(p);
      const t=el('span','rc-how '+(x.how==='local'?(x.weak?'weak':'ok'):'cl'),x.how==='claude'?'נקרא עם Claude':x.how==='mixed'?'חלק נקרא עם Claude':x.weak?'נקרא במחשב, לא בטוח':'נקרא במחשב'); box.appendChild(t);
      /* checks on the reading itself: printed balances that don't follow, repeated lines between photos, unclear lines */
      const w=[];
      if(L.closeStated!=null&&!L.breaks.length) w.push(['ok','כל היתרות המודפסות מסתדרות עם התנועות.']);
      L.breaks.slice(0,4).forEach(b=>w.push(['bad',b.close?`היתרה בסוף (${fmt(L.closeStated)}) לא יוצאת מהתנועות: הפרש ${fmt(b.diff)}. אולי חסרה שורה.`:
        b.row.first?`בתחילת עמוד ${b.row.page} היתרה קופצת ב־${fmt(b.diff)}: אולי חסר עמוד או חלק מעמוד.`:
        `בשורה של ${R.dstr(b.row.date)}${b.row.no?' (מס׳ '+b.row.no+')':''} היתרה לא מתאימה: הפרש ${fmt(b.diff)}. אולי הסכום נקרא לא נכון או שחסרה שורה לפניה.`]));
      if(L.breaks.length>4) w.push(['bad',`ועוד ${L.breaks.length-4} מקומות שהיתרה לא מתאימה.`]);
      (L.overlaps||[]).forEach(o=>w.push(['',o.n===1?`עמוד ${o.page} חוזר על שורה אחת מהעמוד שלפניו. לקחתי אותה פעם אחת.`:`עמוד ${o.page} חוזר על ${o.n} שורות מהעמוד שלפניו. לקחתי אותן פעם אחת.`]));
      const un=L.rows.filter(r=>r.unsure).length; if(un) w.push(['warn',un===1?'שורה אחת לא הייתה קריאה לגמרי. כדאי לבדוק אותה מול הצילום (מסומנת בצהוב).':`${un} שורות לא היו קריאות לגמרי. כדאי לבדוק אותן מול הצילום (מסומנות בצהוב).`]);
      if(w.length){ const ul=el('ul','rc-chk'); w.forEach(([c,t])=>ul.appendChild(el('li',c,t))); box.appendChild(ul); }
      if(x.note) box.appendChild(el('p','rc-msg',x.note));
      box.appendChild(analysisPanel(L,side)); }
    const acts=el('div','rc-acts');
    if(x.files.some(f=>isPdf(f)||isImg(f))){ const b=el('button','py-btn','קריאה עם Claude'); b.type='button'; b.title='כשהקריאה במחשב לא מדויקת, Claude קורא כל עמוד (עולה קרדיט)'; b.onclick=()=>load(side,x.files,true); acts.appendChild(b); }
    const add=el('button','py-btn','הוספת עמודים'); add.type='button'; add.title='עוד צילומים או קבצים של אותה כרטסת, לפי הסדר'; add.onclick=()=>{ addTo=side; $('rc-'+side+'-f').click(); }; acts.appendChild(add);
    const rm=el('button','py-btn','הסרה'); rm.type='button'; rm.onclick=()=>{ S[side]=null; drawSide(side); hideRes(); }; acts.appendChild(rm);
    box.appendChild(acts);
  }
  let addTo=null;
  /* one ledger read like a bookkeeper would: what kinds of movement are in it, which invoices are still open and how old, how fast they pay, what to check */
  function analysisPanel(L,side){
    const end=$('rcEnd')&&$('rcEnd').value?endNum():null; const A=R.analyze(L,end); const d=el('details','rc-d rc-an');
    d.appendChild(el('summary',null,'ניתוח הכרטסת'+(A?` · ${A.types.length} סוגי תנועות`+(A.notes.some(n=>n.lvl==='bad')?' · יש מה לבדוק':''):'')));
    if(!A) return d;
    const inv=A.invSign, st=v=>Math.abs(v)<0.01?'מאוזן':Math.sign(v)===inv?'חשבוניות פתוחות':'שולם יותר מהחשבוניות';
    d.appendChild(el('p','rc-an-p',`${R.dstr(A.from)} עד ${R.dstr(A.to)} · ${A.n} תנועות · פתיחה ${fmt(A.opening)} · סגירה ${fmt(A.close)} (${st(A.close)})`));
    // kinds of movement
    const t=el('table','rc-it rc-ty'), hd=t.createTHead().insertRow(); ['סוג התנועה','כמה','סכום'].forEach(h=>{ const c=el('th',null,h); c.scope='col'; hd.appendChild(c); });
    const tb=t.createTBody(); A.types.forEach(g=>{ const tr=tb.insertRow(); const a=tr.insertCell(); a.textContent=g.label; if(!g.sure){ a.appendChild(el('small','gs',' ניחוש')); }
      const b=tr.insertCell(); b.textContent=g.n; const c=tr.insertCell(); c.className='n'; c.textContent=fmt(g.sum); });
    d.appendChild(el('h4',null,'סוגי התנועות')); d.appendChild(t);
    if(A.types.some(g=>!g.sure)) d.appendChild(el('p','rc-an-n','"ניחוש": לפי קוד קצר של המסמך (למשל חש, חז, קב) או לפי כיוון הסכום. זו אינדיקציה, לא קביעה.'));
    // open invoices and their age (payments and credits close the oldest first)
    d.appendChild(el('h4',null,'חשבוניות פתוחות לפי גיל'));
    if(A.open.length){ const k=el('div','rc-age'); A.buckets.forEach(bk=>{ const x=el('div','rc-ag'+(bk.label.includes('מעל')&&bk.n?' bad':'')); x.appendChild(el('span',null,bk.label)); x.appendChild(el('b',null,bk.n?fmt(bk.sum):'0')); x.appendChild(el('small',null,bk.n+' מסמכים')); k.appendChild(x); }); d.appendChild(k);
      const od=el('details','rc-d'); od.appendChild(el('summary',null,'הרשימה ('+A.open.length+')')); od.appendChild(itemsTable(A.open)); d.appendChild(od); }
    else d.appendChild(el('p','rc-an-p',A.adv>=0.01?`אין חשבוניות פתוחות. שולמו ${fmt(A.adv)} יותר מהחשבוניות.`:'אין חשבוניות פתוחות.'));
    const pay=[]; if(A.payDays!=null) pay.push(A.payDays<=0?'החשבוניות משולמות בממוצע באותו יום או מראש':`בממוצע ${A.payDays} יום מהחשבונית ועד התשלום`); if(A.lastPay) pay.push('תשלום אחרון: '+R.dstr(A.lastPay));
    if(pay.length) d.appendChild(el('p','rc-an-p',pay.join(' · ')));
    // checks
    const C=A.cheques; if(C){ d.appendChild(el('h4',null,'שיקים'));
      const ln=[`${C.n} שיקים, סה"כ ${fmt(C.sum)}`]; if(C.post.n) ln.push(`${C.post.n} דחויים: בממוצע ${C.post.avg} יום מהנתינה ועד הפירעון, הכי ארוך ${C.post.max} יום`); else ln.push('בכרטסת יש תאריך אחד לכל שיק, אז אי אפשר לראות מתי ניתן לעומת מתי נפרע');
      if(C.notYet.n) ln.push(`${C.notYet.n} עוד לא נפרעו בסוף התקופה (${fmt(C.notYet.sum)})`);
      d.appendChild(el('p','rc-an-p',ln.join(' · ')));
      if(C.series.length){ const t2=el('table','rc-it'), h2=t2.createTHead().insertRow(); ['סדרה (מספרים)','כמה','סכום כל שיק','פירעון ראשון','פירעון אחרון'].forEach(h=>{ const c=el('th',null,h); c.scope='col'; h2.appendChild(c); });
        const b2=t2.createTBody(); C.series.forEach(z=>{ const tr=b2.insertRow(); [z.from+'–'+z.to,z.n,fmt(z.amount),R.dstr(z.first),R.dstr(z.last)].forEach((v,i)=>{ const c=tr.insertCell(); c.textContent=v; if(i===2) c.className='n'; }); });
        d.appendChild(t2); d.appendChild(el('p','rc-an-n','סדרה = מספרים רצופים, אותו סכום, פירעון כל חודש: כנראה שיקים דחויים שניתנו יחד, בערך בתאריך הפירעון של הראשון או לפניו.')); }
      if(C.missing.length) d.appendChild(el('p','rc-an-p','מספרים חסרים ברצף: '+C.missing.join(', ')));
      const cd=el('details','rc-d'); cd.appendChild(el('summary',null,'כל השיקים לפי מספר')); cd.appendChild(chqTable(C.list)); d.appendChild(cd); }
    // what to check
    if(A.notes.length){ d.appendChild(el('h4',null,'מה כדאי לבדוק')); const ul=el('ul','rc-chk rc-notes');
      A.notes.forEach(n=>{ const li=el('li',n.lvl,n.text); if(n.rows.length){ const nd=el('details','rc-d'); nd.appendChild(el('summary',null,'השורות')); nd.appendChild(itemsTable(n.rows)); li.appendChild(nd); } ul.appendChild(li); }); d.appendChild(ul); }
    return d;
  }

  const TXT={
    mFlip:['אותה תנועה רשומה הפוך (זיכוי במקום חשבונית או להפך)','לבדוק את המסמך המקורי: אם זו חשבונית, הצד שרשם זיכוי צריך לתקן, ולהפך.'],
    mAmt:['אותה תנועה בסכום שונה (תשלום או חשבונית לא נכונים)','לבדוק מול המסמך או הבנק מה הסכום הנכון, ולבקש מהצד הטועה לתקן.'],
    bLate:['תשלומים דחויים שהם רשמו לפני הפירעון','הפרש עיתוי: שיקים שאצלם נרשמו כשהתקבלו, ואצלנו ייפרעו אחרי תאריך ההתאמה. לא צריך לתקן.'],
    bInv:['חשבוניות מס שרשומות אצלם וחסרות אצלנו','לחפש אצלנו לפי 4 הספרות האחרונות ולפי הסכום (אולי נרשמו בכרטיס אחר). אם לא נמצאו, לבקש העתקים ולרשום, כדי לא להפסיד את המע"מ.'],
    bCredit:['חשבוניות זיכוי שרשומות אצלם וחסרות אצלנו','לבקש את חשבוניות הזיכוי ולרשום: בלי זה המע"מ שקיזזנו גבוה מדי.'],
    bPay:['תשלומים שרשומים אצלם וחסרים אצלנו','תשלום שהם קיבלו ואין אצלנו, או שיק שחזר או נשלף. לבדוק מול הבנק ולרשום.'],
    aInv:['חשבוניות שרשומות רק אצלנו','לבדוק את המסמך: אולי חשבונית של ספק אחר שנרשמה בכרטיס הזה, או רישום כפול.'],
    aCredit:['זיכויים שרשומים רק אצלנו','לבקש מהם לרשום את הזיכוי, או לבדוק שהוא שייך לכרטיס הזה.'],
    bWo:['ביטולי יתרה מעל 100 ₪ שרשומים רק אצלם','ביטול יתרה לא אמור לעבור 100 ₪. כנראה זה תשלום, חשבונית או זיכוי שנרשמו אצלם כביטול יתרה: לבקש מהם את המסמך.'],
    aWo:['ביטולי יתרה מעל 100 ₪ שרשומים רק אצלנו','ביטול יתרה לא אמור לעבור 100 ₪. כנראה זה תשלום, חשבונית או זיכוי שנרשמו אצלנו כביטול יתרה: לבדוק ולתקן את הרישום.'],
    bAdj:['ביטולי יתרה והתאמות שרשומים רק אצלם','סכומים קטנים (עד 100 ₪) שהם מחקו, או קיזוזים והעברות בין כרטיסים. ביטול יתרה קטן אפשר להשאיר; קיזוז או העברה כדאי להבין.'],
    aAdj:['ביטולי יתרה והתאמות שרשומים רק אצלנו','סכומים קטנים (עד 100 ₪), או קיזוזים והעברות בין כרטיסים. ביטול יתרה קטן אפשר להשאיר; קיזוז או העברה כדאי להבין.'],
    xCancel:['רשומות שבוטלו באותה כרטסת (סה״כ 0)','מסמך ומסמך שמבטל אותו. לא משפיע על ההתאמה.'],
    aLate:['שיקים דחויים שרשמנו לפני הפירעון','הפרש עיתוי: שיקים שנתנו והם ירשמו כשייפרעו, אחרי תאריך ההתאמה. לא צריך לתקן.'],
    aPay:['תשלומים שרשומים רק אצלנו','לרוב שיקים שהם רשמו כבר בתקופה הקודמת (בתוך יתרת הפתיחה שלהם). אחרת, לשלוח להם אסמכתא.']
  };
  const state=(v,inv)=>Math.abs(v)<0.01?'מאוזן':Math.sign(v)===inv?'חשבוניות פתוחות':'שולם יותר מהחשבוניות';
  function hideRes(){ res=null; $('rcRes').hidden=true; $('rcRes').textContent=''; }
  function run(){
    if(!(S.a&&S.a.L&&S.b&&S.b.L)){ hideRes(); $('rcBar').hidden=!(S.a&&S.a.L); return; }
    $('rcBar').hidden=false;
    res=R.reconcile(S.a.L,S.b.L,endNum()); draw();
  }
  /* a document number with its last 4 digits marked: that's what is compared between the two ledgers */
  function noCell(c,no){ no=String(no||''); const m=no.match(/^(.*?)(\d{1,4})(\D*)$/); if(!m||!/\d{4}/.test(no.replace(/\D/g,''))){ c.textContent=no; return; } if(m[1]) c.appendChild(document.createTextNode(m[1])); c.appendChild(el('b','l4',m[2])); if(m[3]) c.appendChild(document.createTextNode(m[3])); }
  const typeTxt=r=>{ const t=R.typeOf(r); return t.label+(t.sure?'':' ?'); };
  function itemsTable(items){
    const t=el('table','rc-it'), hd=t.createTHead().insertRow(); ['תאריך','ערך','מס׳','פרטים','סוג','סכום'].forEach(h=>{ const c=el('th',null,h); c.scope='col'; hd.appendChild(c); });
    const tb=t.createTBody(); items.forEach(r=>{ const tr=tb.insertRow(); if(r.unsure) tr.className='uns'; [R.dstr(r.date),r.vdate&&r.vdate!==r.date?R.dstr(r.vdate):'',r.no||'',(r.desc||r.text||'')+(r.dup?' · רישום כפול?':'')+(r.unsure?' · לא קריא לגמרי':''),typeTxt(r),fmt(r.left!=null?(r.delta<0?-r.left:r.left):r.delta)].forEach((v,i)=>{ const c=tr.insertCell(); if(i===2) noCell(c,v); else c.textContent=v; if(i===5) c.className='n'; if(i===4) c.className='ty'; }); });
    return t;
  }
  function chqTable(list){
    const t=el('table','rc-it'), hd=t.createTHead().insertRow(); ['מס׳ שיק','ניתן / נרשם','פירעון','סוג','ימים','סכום'].forEach(h=>{ const c=el('th',null,h); c.scope='col'; hd.appendChild(c); });
    const tb=t.createTBody(); list.slice().sort((a,b)=>(a.chq||0)-(b.chq||0)||a.date-b.date).forEach(r=>{ const tr=tb.insertRow(); const due=r.vdate&&r.vdate!==r.date?r.vdate:r.date; const dd=Math.round((Date.UTC(Math.floor(due/1e4),Math.floor(due/100)%100-1,due%100)-Date.UTC(Math.floor(r.date/1e4),Math.floor(r.date/100)%100-1,r.date%100))/864e5);
      [r.chq==null?'':String(r.chq),R.dstr(r.date),R.dstr(due),typeTxt(r),dd?String(dd):'',fmt(r.delta)].forEach((v,i)=>{ const c=tr.insertCell(); c.textContent=v; if(i===5) c.className='n'; }); });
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
    card.appendChild(el('p','sub',`${x.pairs+x.multi.length} תנועות הותאמו אוטומטית${x.multi.length?` (${x.multi.length} מהן כמה מול אחד)`:''}. הסכומים בכיוון של הכרטסת שלנו.`));
    const nz=x.zeros.a.length+x.zeros.b.length; if(nz) card.appendChild(el('p','sub',`${nz} שורות של 0 ₪ (${x.zeros.a.length} אצלנו, ${x.zeros.b.length} אצלם) לא נכנסו להתאמה: הן לא משנות את היתרה.`));
    card.appendChild(keyPanel(x));
    const tbl=el('table','rc-tb'), tb=tbl.createTBody();
    const row=(label,sub,v,cls)=>{ const tr=tb.insertRow(); if(cls) tr.className=cls; const a=tr.insertCell(); a.appendChild(el('span',null,label)); if(sub) a.appendChild(el('small',null,sub)); const b=tr.insertCell(); b.className='n'; b.textContent=fmt(v); return tr; };
    row('יתרה בכרטסת שלנו',state(x.balA,inv),x.balA,'tot');
    x.lines.forEach(l=>{ const tr=row((l.zero?'':l.sum>=0?'➕ ':'➖ ')+TXT[l.k][0],l.items.length+' תנועות',l.sum);
      const d=el('details','rc-d'); const s=el('summary',null,'פירוט ומה לעשות'); d.appendChild(s); d.appendChild(el('p','rc-do',TXT[l.k][1])); d.appendChild(l.pairs?pairTable(l.items):itemsTable(l.items));
      const tr2=tb.insertRow(); tr2.className='det'; const c=tr2.insertCell(); c.colSpan=2; c.appendChild(d); });
    if(Math.abs(x.openDiff)>=0.01) row((x.openDiff>=0?'➕ ':'➖ ')+'הפרש ביתרות הפתיחה',`פתיחה אצלנו ${fmt(x.openA)} · אצלם ${fmt(x.openB)}`,x.openDiff);
    row('יתרה בכרטסת שלהם',state(x.balB,inv),x.balB,'tot');
    card.appendChild(tbl);
    if(x.multi.length){ const d=el('details','rc-d rc-multi'); d.appendChild(el('summary',null,`${x.multi.length} התאמות של כמה תנועות מול אחת`));
      const t=el('table','rc-it'), hd=t.createTHead().insertRow(); ['אצלנו','אצלם','סכום'].forEach(h=>{ const c=el('th',null,h); c.scope='col'; hd.appendChild(c); });
      const tb2=t.createTBody(); const one=r=>(r.no||'')+' '+R.dstr(r.date)+' '+fmt(r.delta);
      x.multi.forEach(g=>{ const tr=tb2.insertRow(); [g.a.map(one).join(' + '),g.b.map(one).join(' + '),fmt(g.a.reduce((t,r)=>t+r.delta,0))].forEach((v,i)=>{ const c=tr.insertCell(); c.textContent=v; if(i===2) c.className='n'; }); });
      d.appendChild(t); card.appendChild(d); }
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
  /* what matters most, before the full table: missing tax invoices and credit notes (VAT), missing payments, duplicates, postdated checks, the reading checks */
  function keyPanel(x){
    const m=x.missing, box=el('div','rc-key');
    const tile=(cls,title,big,sub,items,detail)=>{ const t=el('div','rc-k '+cls); t.appendChild(el('h4',null,title)); t.appendChild(el('b','rc-kn',big)); if(sub) t.appendChild(el('p',null,sub));
      if(items&&items.length){ const d=el('details','rc-d'); d.appendChild(el('summary',null,'הרשימה')); d.appendChild(detail?detail(items):itemsTable(items)); t.appendChild(d); } box.appendChild(t); };
    const nInv=m.inv.length, nCr=m.credit.length;
    tile(nInv?'bad':'ok','חשבוניות מס חסרות אצלנו',nInv?nInv+' · '+fmt(m.invSum):'אין',nInv?'מע"מ בהן: '+fmt(m.invVat):'כל החשבוניות שלהם רשומות אצלנו.',m.inv);
    tile(nCr?'bad':'ok','חשבוניות זיכוי חסרות אצלנו',nCr?nCr+' · '+fmt(m.creditSum):'אין',nCr?'מע"מ בהן: '+fmt(m.creditVat):'כל הזיכויים שלהם רשומים אצלנו.',m.credit);
    const pb=x.lines.find(l=>l.k==='bPay'), pa=x.lines.find(l=>l.k==='aPay'), pays=(pb?pb.items:[]).concat(pa?pa.items:[]);
    tile(pays.length?'warn':'ok','תשלומים לא מותאמים',pays.length?String(pays.length):'אין',(pb?pb.items.length+' רק אצלם':'')+(pb&&pa?' · ':'')+(pa?pa.items.length+' רק אצלנו':'')||'כל התשלומים מותאמים.',pays);
    const dg=x.dups.a.map(g=>['אצלנו',g]).concat(x.dups.b.map(g=>['אצלם',g]));
    tile(dg.length?'warn':'ok','רישומים כפולים',dg.length?String(dg.length):'אין',dg.length?dg.map(([w,g])=>w+': '+(g[0].no||R.dstr(g[0].date))+' ×'+g.length).slice(0,3).join(' · '):'לא מצאתי מסמך שנרשם פעמיים.',dg.flatMap(([,g])=>g));
    const pd=x.postdated.a.concat(x.postdated.b);
    if(pd.length) tile('','שיקים דחויים אחרי '+R.dstr(x.end),String(pd.length),x.postdated.a.length+' אצלנו · '+x.postdated.b.length+' אצלם',pd);
    const bad=['a','b'].filter(k=>x.audit[k].breaks.length);
    if(bad.length) tile('bad','בדיקת היתרות בכרטסות',bad.map(k=>(k==='a'?'אצלנו ':'אצלם ')+x.audit[k].breaks.length).join(' · '),'יש מקומות שהיתרה המודפסת לא יוצאת מהתנועות. הפירוט ליד כל כרטסת למעלה.');
    return box;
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
      else { det+=th(['תאריך','ערך','מס׳','פרטים','סוג','סכום']); l.items.forEach(r=>{ det+=tr([R.dstr(r.date),r.vdate&&r.vdate!==r.date?R.dstr(r.vdate):'',r.no||'',(r.desc||r.text||'')+(r.dup?' · רישום כפול?':''),typeTxt(r),r.delta]); }); }
      det+='</table>'; });
    const ok=Math.abs(x.check)<0.01;
    const html='<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><title>התאמה '+esc(R.dstr(x.end))+'</title><style>'+
      'body{font-family:Rubik,Arial,sans-serif;color:#111;margin:24px;font-size:12px}h1{font-size:18px;margin:0 0 4px}h2{font-size:14px;margin:18px 0 4px}'+
      '.meta{color:#555;margin:0 0 12px}table{width:100%;border-collapse:collapse;margin:4px 0}td,th{border-bottom:1px solid #ddd;padding:4px 6px;text-align:right;vertical-align:top}'+
      'th{background:#f3f3f3}.n{text-align:left;direction:ltr;white-space:nowrap;font-variant-numeric:tabular-nums}.tot td{font-weight:600;border-top:2px solid #111}'+
      '.do{color:#555;margin:0 0 4px}.st{display:inline-block;padding:2px 8px;border-radius:10px;background:'+(ok?'#e3f4e8':'#fbe4e4')+'}@page{margin:14mm}</style></head><body>'+
      '<h1>התאמת כרטסות ליום '+esc(R.dstr(x.end))+'</h1><p class="meta">הכרטסת שלנו: '+esc(names(S.a))+' · הכרטסת שלהם: '+esc(names(S.b))+' · '+x.pairs+' תנועות הותאמו · <span class="st">'+(ok?'ההתאמה סגורה':'הפרש לא מוסבר: '+esc(fmt(x.check)))+'</span></p>'+
      '<p class="meta">חשבוניות מס חסרות אצלנו: '+x.missing.inv.length+' · '+esc(fmt(x.missing.invSum))+' (מע"מ '+esc(fmt(x.missing.invVat))+') · חשבוניות זיכוי חסרות אצלנו: '+x.missing.credit.length+' · '+esc(fmt(x.missing.creditSum))+' (מע"מ '+esc(fmt(x.missing.creditVat))+')</p>'+
      '<table>'+sum+'</table>'+det+'<p class="meta" style="margin-top:18px">הופק במהדק · הסכומים בכיוון של הכרטסת שלנו</p></body></html>';
    const f=document.createElement('iframe'); f.setAttribute('aria-hidden','true'); f.style.cssText='position:fixed;width:0;height:0;border:0;left:-9999px';
    document.body.appendChild(f); const d=f.contentDocument; d.open(); d.write(html); d.close();
    setTimeout(()=>{ try{ f.contentWindow.focus(); f.contentWindow.print(); }catch(_){} setTimeout(()=>f.remove(),60000); },300);
  }
  async function toExcel(){
    const x=res; if(!x) return; await window.__mhNeed('xlsx'); const X=window.XLSX;
    const n=v=>Math.round(v*100)/100;
    const a=[['התאמת כרטסות ליום '+R.dstr(x.end)],['הכרטסת שלנו',names(S.a)],['הכרטסת שלהם',names(S.b)],[],['','סכום'],['יתרה בכרטסת שלנו',n(x.balA)]];
    x.lines.forEach(l=>a.push([TXT[l.k][0],n(l.sum)]));
    const mm=x.missing;
    if(Math.abs(x.openDiff)>=0.01) a.push(['הפרש ביתרות הפתיחה',n(x.openDiff)]);
    a.push(['יתרה בכרטסת שלהם',n(x.balB)],['בדיקה (צריך להיות 0)',n(x.check)],[]);
    a.push(['חשבוניות מס חסרות אצלנו',n(mm.invSum),'מע"מ',n(mm.invVat),mm.inv.length+' מסמכים'],['חשבוניות זיכוי חסרות אצלנו',n(mm.creditSum),'מע"מ',n(mm.creditVat),mm.credit.length+' מסמכים'],[]);
    x.lines.forEach(l=>{ if(l.pairs){ a.push([TXT[l.k][0]],['תאריך','מס׳','אצלנו','אצלם','הפרש','מה נראה']); l.items.forEach(m=>a.push([R.dstr(m.a.date),m.a.no||m.b.no||'',n(m.a.delta),n(m.b.delta),n(m.diff),m.why])); a.push([]); return; } a.push([TXT[l.k][0]],['תאריך','תאריך ערך','מס׳','פרטים','סכום','סוג']); l.items.forEach(r=>a.push([R.dstr(r.date),r.vdate&&r.vdate!==r.date?R.dstr(r.vdate):'',r.no||'',(r.desc||r.text||'')+(r.dup?' · רישום כפול?':''),n(r.delta),typeTxt(r)])); a.push([]); });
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
    inp.addEventListener('change',()=>{ const fs=[...inp.files]; if(fs.length) load(side,fs,false,addTo===side); addTo=null; inp.value=''; });
    drop.querySelector('.rc-drop').addEventListener('click',()=>{ addTo=null; });
    drop.addEventListener('dragover',e=>{ e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave',()=>drop.classList.remove('over'));
    drop.addEventListener('drop',e=>{ e.preventDefault(); drop.classList.remove('over'); const fs=[...e.dataTransfer.files]; if(fs.length) load(side,fs); });
  });
  $('rcEnd').addEventListener('change',()=>{ endTouched=true; ['a','b'].forEach(k=>{ if(S[k]&&S[k].L) drawSide(k); }); run(); });
})();
