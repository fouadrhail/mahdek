(function(){
  const {PAY_DEFAULT,PAY_PRESETS,tmin,payShift,hm,dec,cellDate,cellTime,readSheet,payPerson,csvRows}=window.MhPay;

  /* ---- the station: companies live in this browser and, with the owner's key, in the private repo (team/payroll-companies.json) ---- */
  const $=id=>document.getElementById(id);
  const el=(t,c,x)=>{ const e=document.createElement(t); if(c) e.className=c; if(x!=null) e.textContent=x; return e; };
  const LS='mahdek.pay.v1', REPO='fouadrhail/mahdek-mail', FILE='team/payroll-companies.json';
  const tok=()=>{ try{ return localStorage.getItem('mahdek.mail.token')||''; }catch(_){ return ''; } };
  const api=()=>`https://api.github.com/repos/${REPO}/contents/${FILE}`;
  const H=()=>({Authorization:'Bearer '+tok(),Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'});
  const DAYS=['ראשון','שני','שלישי','רביעי','חמישי','שישי','שבת'];
  let cos=[], cur=null, loaded=false, results=null, deleted={}, dirty=false;
  const load=()=>{ try{ const j=JSON.parse(localStorage.getItem(LS)||'{}'); cos=Array.isArray(j.companies)?j.companies:[]; cur=j.cur||null; deleted=j.deleted||{}; dirty=!!j.dirty; }catch(_){ cos=[]; } };
  const ensure=()=>{ if(!loaded){ load(); loaded=true; } };
  const saveLocal=()=>{ try{ localStorage.setItem(LS,JSON.stringify({companies:cos,cur,deleted,dirty})); }catch(_){} };
  function status(t,bad){ const s=$('pyStatus'); s.hidden=!t; s.textContent=t||''; s.classList.toggle('bad',!!bad); }
  const V=()=>window.__mhVault, MA=window.MhArc;
  /* two devices: companies by the newer edit, approved employees month by month, removals kept as tombstones (MhArc.mergeCompanies) */
  function absorb(remote){ const m=MA.mergeCompanies({companies:cos,deleted},remote||{}); cos=m.companies; deleted=m.deleted; if(cur&&!cos.some(c=>c.id===cur)) cur=cos[0]?cos[0].id:null; saveLocal(); }
  async function pull(){
    ensure(); if(!tok()||!V()) return;
    try{ const {data}=await V().getJson(FILE); if(data) absorb(data); if(dirty) push(true); }catch(_){}
  }
  let pushT=0;
  function push(now){ dirty=true; saveLocal(); clearTimeout(pushT); pushT=setTimeout(async()=>{
    if(!tok()||!V()) return;
    try{ await V().updateJson(FILE,remote=>{ absorb(remote); return {app:'mahdek',kind:'payroll-companies',v:2,updated:new Date().toISOString(),companies:cos,deleted}; },'שכר – חברות וחודשים');
      dirty=false; saveLocal(); status(''); }
    catch(e){ status(e&&(e.status===403||e.status===404)?'נשמר במכשיר הזה. כדי שיישמר גם במאגר הפרטי, המפתח צריך הרשאת כתיבה.':'נשמר במכשיר הזה. הסנכרון ינסה שוב.'); }
  },now?0:700); }
  function touch(c){ c.updated=new Date().toISOString(); saveLocal(); push(); }
  const company=()=>cos.find(c=>c.id===cur)||null;

  function drawCos(){
    const box=$('pyCos'); box.textContent='';
    cos.forEach(c=>{ const b=el('button','py-chip'); b.type='button'; b.setAttribute('aria-pressed',String(c.id===cur));
      b.appendChild(document.createTextNode(c.name)); if(!c.rules) b.appendChild(el('small',null,'ממתין לאופן חישוב'));
      b.onclick=()=>{ cur=c.id; results=null; saveLocal(); drawCos(); drawCo(); }; box.appendChild(b); });
    const a=el('button','py-chip add','+ חברה חדשה'); a.type='button'; a.onclick=()=>{ $('pyAdd').hidden=false; $('pyNewName').focus(); }; box.appendChild(a);
  }
  function field(label,node,wide){ const f=el('label','py-f'+(wide?' wide':'')); f.appendChild(el('span',null,label)); f.appendChild(node); return f; }
  function inp(val,ph,type){ const i=el('input'); i.value=val==null?'':val; if(ph) i.placeholder=ph; if(type) i.type=type; return i; }
  function daySel(v){ const s=el('select'); DAYS.forEach((d,i)=>{ const o=el('option',null,d); o.value=i; if(+v===i) o.selected=true; s.appendChild(o); }); return s; }
  /* the rules form, used for a company and for an employee who is calculated differently */
  function rulesForm(R0,onSave,withPreset){
    const R={...PAY_DEFAULT,...(R0||{})}; const g=el('div','py-grid');
    const mode=el('select'); [['rules','לפי הכללים שכאן'],['file','לפי החלוקה שכבר יש בדוח הנוכחות']].forEach(([v,t])=>{ const o=el('option',null,t); o.value=v; if((R.mode||'rules')===v) o.selected=true; mode.appendChild(o); });
    g.appendChild(field('חלוקת השעות ל־100% / 125% / 150%',mode,true));
    if(withPreset){ const pre=el('select'); [['','שיטה מוכנה…'],['a','שיטה א׳: 9 שעות ביום, שישי עד 16:00, שבת מ־10:00 בתעריף קבוע'],['b','שיטה ב׳: שישי 10:00 עד שבת 22:00 ב־150%']].forEach(([v,t])=>{ const o=el('option',null,t); o.value=v; pre.appendChild(o); });
      pre.onchange=()=>{ if(pre.value) onSave({...R,...PAY_PRESETS[pre.value]},true); }; g.appendChild(field('התחלה מהירה',pre,true)); }
    const daily=inp(R.daily,'ריק = בלי שעות נוספות','number'); daily.step='0.1'; daily.min='0'; g.appendChild(field('שעות 100% ביום (א׳–ה׳)',daily));
    const o125=inp(R.ot125,'2','number'); o125.step='0.5'; o125.min='0'; const f125=field('שעות נוספות ב־125% בכל יום (מהשעה הנוספת הבאה 150%)',o125); g.appendChild(f125);
    /* the law: the first two overtime hours of a day at 125%, from the third one 150%. Anything else is shown as a warning with a one-click fix */
    const law=el('p','py-law'); f125.appendChild(law);
    const lawCheck=()=>{ const v=o125.value===''?2:+o125.value; law.textContent=''; law.hidden=v===2; if(v===2) return;
      law.appendChild(document.createTextNode('לא לפי החוק: '+(v>2?'כאן '+v+' שעות נוספות ביום נספרות 125%':'כאן רק '+v+' שעות נספרות 125%')+'. לפי החוק: שעתיים ב־125%, ומהשעה הנוספת השלישית 150%. '));
      const fx=el('button','py-btn','לתקן לפי החוק'); fx.type='button'; fx.onclick=()=>{ o125.value='2'; o125.dispatchEvent(new Event('change')); }; law.appendChild(fx); };
    lawCheck(); o125.addEventListener('input',lawCheck); o125.addEventListener('change',lawCheck);
    const fri=inp(R.fri,'ריק = כמו יום רגיל','time'); g.appendChild(field('שישי: 100% עד השעה (אחריה נוספות)',fri));
    const ron=el('select'); [['0','בלי חלון שבת / מנוחה'],['1','יש חלון שבת / מנוחה']].forEach(([v,t])=>{ const o=el('option',null,t); o.value=v; if((R.restOn?'1':'0')===v) o.selected=true; ron.appendChild(o); }); g.appendChild(field('שבת ומנוחה',ron));
    const fd=daySel(R.restFrom.d), ft=inp(R.restFrom.t,'','time'), td=daySel(R.restTo.d), tt=inp(R.restTo.t,'','time');
    const w1=el('div','row'); w1.append(fd,ft); const w2=el('div','row'); w2.append(td,tt); const rf=field('מנוחה מ־',w1), rt=field('עד',w2);
    const kind=el('select'); [['pct','אחוז (125 / 150 נכנס לטור שלו)'],['fixed','סכום קבוע לשעה (₪)']].forEach(([v,t])=>{ const o=el('option',null,t); o.value=v; if(R.restKind===v) o.selected=true; kind.appendChild(o); });
    const val=inp(R.restVal,'','number'); val.step='0.5'; val.min='0'; const w3=el('div','row'); w3.append(kind,val); const rk=field('תמחור שעות המנוחה',w3); g.append(rf,rt,rk);
    const brk=inp(R.breakMin,'ריק = בלי','number'), aft=inp(R.breakAfter,'שעות','number'); aft.step='0.5'; const w4=el('div','row'); w4.append(brk,aft); g.appendChild(field('הפסקה: דקות לניכוי · במשמרת של לפחות',w4));
    const notes=el('textarea'); notes.value=R.notes||''; notes.placeholder='כללים מיוחדים שאין להם שדה כאן: חגים, נסיעות, עיגול שעות…'; g.appendChild(field('הערות לאופן החישוב',notes,true));
    const ruleFields=[...g.children].slice(withPreset?2:1).filter(x=>!x.contains(notes));
    const showRest=()=>{ const f=mode.value==='file'; ruleFields.forEach(x=>{ x.hidden=f; }); if(!f){ rf.hidden=rt.hidden=rk.hidden=ron.value!=='1'; } }; showRest();
    const save=()=>{ showRest(); onSave({mode:mode.value,daily:daily.value===''?'':+daily.value,ot125:o125.value===''?2:+o125.value,fri:fri.value,restOn:ron.value==='1',restFrom:{d:+fd.value,t:ft.value||'00:00'},restTo:{d:+td.value,t:tt.value||'23:59'},restKind:kind.value,restVal:+val.value||0,breakMin:brk.value===''?'':+brk.value,breakAfter:aft.value===''?'':+aft.value,notes:notes.value}); };
    [mode,daily,o125,fri,ron,fd,ft,td,tt,kind,val,brk,aft,notes].forEach(x=>x.addEventListener('change',save));
    return g;
  }
  /* working days in a calendar month for a 6-day week (no Saturday) and a 5-day week (no Friday, Saturday) */
  function calBox(c){
    const box=el('div','py-cal'); const now=new Date(); const mk0=curMonth||(now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0'));
    const mi=el('input'); mi.type='month'; mi.value=mk0;
    const hi=el('input','n'); hi.type='number'; hi.step='0.1'; hi.min='0'; hi.value=(c.rules&&+c.rules.daily>0)?c.rules.daily:8;
    const out=el('span'); const draw=()=>{ const [y,m]=mi.value.split('-').map(Number); if(!y||!m){ out.textContent=''; return; }
      const last=new Date(y,m,0).getDate(); let six=0,five=0; for(let d=1;d<=last;d++){ const w=new Date(y,m-1,d).getDay(); if(w!==6) six++; if(w!==5&&w!==6) five++; }
      const H=+hi.value||0, f=x=>(Math.round(x*100)/100).toString();
      out.textContent=''; const add=(t,b)=>{ out.appendChild(document.createTextNode(t)); out.appendChild(el('b',null,b)); };
      add('6 ימים בשבוע (בלי שבת): ',six+' ימים · '+f(six*H)+' שעות'); out.appendChild(document.createTextNode('   |   ')); add('5 ימים בשבוע (בלי שישי ושבת): ',five+' ימים · '+f(five*H)+' שעות'); };
    mi.onchange=draw; hi.oninput=draw; draw();
    box.append(el('span',null,'ימי עבודה בחודש:'),mi,el('span',null,'שעות ליום:'),hi,out,el('small',null,'ספירה לפי לוח השנה, בלי ניכוי חגים.'));
    return box;
  }
  function drawCo(){
    const box=$('pyCo'); box.textContent=''; const c=company(); box.hidden=!c; if(!c) return;
    const k=el('div','py-card'); k.appendChild(el('h3',null,c.name)); k.appendChild(el('p','sub',(c.hp?'ח.פ '+c.hp+' · ':'')+(c.tik?'תיק ניכויים '+c.tik+' · ':'')+'אופן החישוב של החברה. עובד שמחושב אחרת מקבל כללים משלו בתוצאות. כל שינוי נשמר מיד.'));
    const rd=el('details','py-rd'); rd.appendChild(el('summary',null,'אופן החישוב של החברה'+(c.rules?' · הוגדר':' · לא הוגדר')+' (לפתיחה ועריכה)'));
    if(!c.rules) rd.appendChild(el('p','py-wait','לחברה הזו עוד לא הוגדר אופן חישוב. עד שיוגדר: אם בדוח הנוכחות כבר יש חלוקה ל־100% / 125% / 150% מהדק לוקח אותה, ואם אין – כל השעות נספרות 100%.'));
    rd.appendChild(rulesForm(c.rules,(r,redraw)=>{ c.rules=r; touch(c); drawCos(); if(redraw) drawCo(); else if(results) calc(); },true));
    k.appendChild(rd);
    if(c.rules&&(c.rules.mode||'rules')==='rules'&&(c.rules.ot125===''||c.rules.ot125==null?2:+c.rules.ot125)!==2) k.appendChild(el('p','py-law','שים לב: בחברה הזו השעות הנוספות לא מחולקות לפי החוק (שעתיים 125%, ואז 150%). אפשר לתקן באופן החישוב למעלה.'));
    k.appendChild(calBox(c));
    const nEmp=Object.keys(c.emp||{}).length; if(nEmp) k.appendChild(el('p','sub','עובדים עם חישוב מיוחד בחברה הזו: '+Object.keys(c.emp).join(', ')));
    const acts=el('div','py-acts'); acts.appendChild(el('span','sp'));
    const del=el('button','py-btn','מחיקת החברה'); del.type='button'; let armed=false;
    del.onclick=()=>{ if(!armed){ armed=true; del.textContent='ללחוץ שוב כדי למחוק'; setTimeout(()=>{ armed=false; del.textContent='מחיקת החברה'; },4000); return; }
      deleted[c.id]=new Date().toISOString(); cos=cos.filter(x=>x!==c); cur=cos[0]?cos[0].id:null; results=null; saveLocal(); push(); drawCos(); drawCo(); };
    del.classList.add('keep','danger'); acts.appendChild(window.__mhMenu([del],{label:'אפשרויות החברה'})); k.appendChild(acts); box.appendChild(k);
    const a=el('div','py-card'); const ah=el('div','box-head'); ah.appendChild(el('h3',null,'קובץ נוכחות')); a.appendChild(ah);
    a.appendChild(el('p','sub','Excel, CSV, PDF או צילום. מהדק מפריד בין העובדים ומסכם 100%, 125%, 150% בשעות עשרוניות (שעה וחצי = 1.50). הקובץ נשמר גם בארכיון.'));
    const cam=el('label','ar-pick cam'); const ci=el('input'); ci.type='file'; ci.accept='image/*'; ci.setAttribute('capture','environment'); ci.hidden=true; cam.appendChild(ci); cam.appendChild(el('span',null,'צילום דוח נוכחות'));
    ci.onchange=()=>{ if(ci.files.length) readFiles([...ci.files]); ci.value=''; }; const cr=el('div','ar-btns'); cr.appendChild(cam);
    /* the phone reads a photo far better than the browser can: copy its text (iPhone: Live Text, Android: Google Lens) and paste it here */
    const pb=el('button','ar-pick','הדבקת טקסט מצילום'); pb.type='button'; cr.appendChild(pb); ah.appendChild(window.__mhMenu([cam,pb],{text:'עוד דרכים',label:'עוד דרכים להעלות נוכחות'}));
    const pp=el('div','py-paste'); pp.hidden=true;
    pp.appendChild(el('p','sub','באייפון: פותחים את הצילום, לוחצים על סמל הטקסט (או לחיצה ארוכה על המספרים), "בחר הכול" ו"העתק". באנדרואיד: Google Lens ← טקסט ← העתקה. מדביקים כאן – הסדר לא משנה.'));
    const ta=el('textarea'); ta.rows=7; ta.setAttribute('aria-label','הטקסט מהצילום'); ta.placeholder='01/11/26 18:13:52  01/11/26 18:14:08 …'; pp.appendChild(ta);
    const go=el('button','py-btn dark','חישוב'); go.type='button'; const no=el('button','py-btn','ביטול'); no.type='button'; const pr=el('div','py-acts'); pr.append(go,no); pp.appendChild(pr); a.appendChild(pp);
    pb.onclick=()=>{ pp.hidden=!pp.hidden; if(!pp.hidden) ta.focus(); }; no.onclick=()=>{ pp.hidden=true; };
    go.onclick=()=>{ const lines=ta.value.split(/\r?\n/); const people=MA.attendanceFromLines(lines,'',cellDate);
      if(!people.length||!people[0].rows.length){ $('pyOut').textContent='לא מצאתי בטקסט כניסות ויציאות (תאריך ושעה). בדוק שהועתק כל הדוח.'; return; }
      pp.hidden=true; finish([{file:'טקסט מצילום',sheet:'',people,pdf:true}]); scanNote(people); };
    const drop=el('label','lb-drop'); const fi=el('input'); fi.type='file'; fi.accept='.xlsx,.xls,.csv,.pdf,image/*'; fi.multiple=true; fi.hidden=true; drop.appendChild(fi);
    drop.appendChild(el('span',null,'גוררים לכאן קובץ נוכחות (Excel, PDF או תמונה) או לוחצים לבחירה'));
    fi.onchange=()=>{ if(fi.files.length) readFiles([...fi.files]); fi.value=''; };
    drop.addEventListener('dragover',e=>{ e.preventDefault(); drop.classList.add('drag'); }); drop.addEventListener('dragleave',()=>drop.classList.remove('drag'));
    drop.addEventListener('drop',e=>{ e.preventDefault(); drop.classList.remove('drag'); if(e.dataTransfer.files.length) readFiles([...e.dataTransfer.files]); });
    a.appendChild(drop); const out=el('div'); out.id='pyOut'; a.appendChild(out); box.appendChild(a);
    const mo=el('div','py-card'); mo.id='pyMonth'; box.appendChild(mo); drawMonth();
    if(results) calc();
  }
  /* PDF attendance reports: every text line with a date and at least two times is a shift (first time = in, second = out) */
  async function readPdf(f){
    await window.__mhNeed('pdfjs'); const pdf=await window.pdfjsLib.getDocument({data:await (window.__mhTextPdf||(x=>x))(new Uint8Array(await f.arrayBuffer()))}).promise;
    const people=new Map(); let who=f.name.replace(/\.[^.]+$/,'');
    for(let n=1;n<=pdf.numPages;n++){
      const pg=await pdf.getPage(n); const tc=await pg.getTextContent(); const rows=new Map();
      tc.items.forEach(it=>{ const s=String(it.str||'').trim(); if(!s) return; const y=Math.round(it.transform[5]/3); if(!rows.has(y)) rows.set(y,[]); rows.get(y).push({x:it.transform[4],s}); });
      [...rows.entries()].sort((a,b)=>b[0]-a[0]).forEach(([,items])=>{
        const line=items.sort((a,b)=>a.x-b.x).map(i=>i.s).join(' ');
        const nm=/(?:שם\s*(?:ה)?עובד|עובד|Employee)\s*[:：]\s*([^\d:|]{2,40})/.exec(line); if(nm){ who=nm[1].trim(); return; }
        const date=cellDate(line); if(!date) return;
        const times=[...line.replace(/\d{1,2}[./-]\d{1,2}[./-]\d{2,4}/g,' ').matchAll(/\b(\d{1,2}):(\d{2})\b/g)].map(m=>(+m[1])*60+(+m[2])).filter(m=>m<1440);
        if(times.length<2) return;
        const a=times[0], b=times[1]; if(!people.has(who)) people.set(who,[]); people.get(who).push({date,inM:a,outM:b<=a?b+1440:b});
      });
    }
    return {sheet:'PDF',people:[...people].map(([who,rows])=>({who,rows})),pdf:true};
  }
  /* some attendance systems write a wrong sheet size (e.g. A1:A14 while the data runs to column Y): measure the real cells */
  function fixRef(ws){ let r0=1e9,c0=1e9,r1=-1,c1=-1; Object.keys(ws).forEach(k=>{ if(k[0]==='!') return; const a=XLSX.utils.decode_cell(k); if(a.r<r0) r0=a.r; if(a.c<c0) c0=a.c; if(a.r>r1) r1=a.r; if(a.c>c1) c1=a.c; });
    if(r1>=0) ws['!ref']=XLSX.utils.encode_range({s:{r:Math.min(r0,0),c:Math.min(c0,0)},e:{r:r1,c:c1}}); }
  /* a photo or a scanned PDF: the text is read on this device (OCR), then the same rule as a PDF report */
  async function readScan(f,kind){
    const M=window.__mh2; if(!M) return null;
    const det=await M.detect(f,kind); const lines=det&&det.ev&&det.ev.lines||[];
    return {sheet:kind==='image'?'צילום':'PDF',people:MA.attendanceFromLines(lines,f.name.replace(/\.[^.]+$/,''),cellDate),pdf:true,ocr:true};
  }
  /* every attendance file also goes to the company's archive, in the month of its shifts */
  function archiveSrc(f,r){
    const c=company(); if(!c||!window.__mhArc) return;
    const mk=MA.majorityMonth(((r&&r.people)||[]).flatMap(p=>p.rows.map(x=>x.date)))||'';
    const [y,m]=mk.split('-'); window.__mhArc.addFiles([f],{coId:c.id,src:'payroll',cat:'שכר',month:mk||undefined,name:'נוכחות '+c.name+(m?' '+(+m)+'-'+y:'')+' '+f.name.replace(/\.[^.]+$/,'')});
  }
  /* a payslips PDF dropped where the attendance report goes: it is sent to the payslips, split per employee */
  async function looksSlip(f){
    if(!(/\.pdf$/i.test(f.name)||f.type==='application/pdf')) return false;
    try{ await window.__mhNeed('pdfjs'); const pdf=await window.pdfjsLib.getDocument({data:await (window.__mhTextPdf||(x=>x))(new Uint8Array(await f.arrayBuffer()))}).promise;
      const t=(await (await pdf.getPage(1)).getTextContent()).items.map(x=>x.str).join(' ');
      /* words of a payslip in any order: some programs write the line backwards ("לחודש שכר תלוש") */
      if(/תלוש\s*(?:שכר|משכורת)|שכר\s*נטו|נטו\s*לתשלום|רכש\s*שולת|וטנ\s*רכש/.test(t)) return true;
      const has=w=>t.includes(w)||t.includes([...w].reverse().join(''));
      return has('תלוש')&&(has('שכר')||has('משכורת'))&&(has('נטו')||has('ניכויים')||has('לתשלום')); }catch(_){ return false; }
  }
  async function readFiles(files){
    const out=$('pyOut'); out.textContent='קורא את הקובץ…'; const sheets=[], slips=[]; let scanned=null;
    for(const f of files){ if(await looksSlip(f)){ slips.push(f); continue; }
      const before=sheets.length;
      await readOne(f,sheets);
      archiveSrc(f,{people:sheets.slice(before).flatMap(s=>s.people||[])});
    }
    if(slips.length){ const c=company(); const now=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit'}).format(new Date()).slice(0,7);
      if(!sheets.length) out.textContent='זה קובץ תלושים, לא דוח נוכחות. מהדק מפצל אותו לפי עובד ושומר כל תלוש אצל העובד שלו, בחודש שבתלוש (למטה, ב"מסמכי שכר").';
      await uploadSlips(slips,c,curMonth||now); const m=$('pyMonth'); if(m&&!sheets.length) m.scrollIntoView({behavior:'smooth',block:'start'}); }
    if(sheets.length){ finish(sheets); scanned=sheets.find(x=>x.ocr&&x.people&&x.people.length); if(scanned) scanNote(scanned.people); }
  }
  async function readOne(f,sheets){
    if(/^image\//.test(f.type)&&window.__mhReceipt){ const out=$('pyOut');
      /* a punch-clock receipt: read on this device in several passes, each row checked against its own total */
      try{ const rc=await window.__mhReceipt.read(f,t=>{ if(out) out.textContent=t+' (בפעם הראשונה עד דקה)'; });
        if(rc.rows.length>=2){ sheets.push({file:f.name,sheet:'צילום',pdf:true,ocr:true,people:[{who:f.name.replace(/\.[^.]+$/,''),rows:rc.rows.map(r=>({date:r.date,inM:r.inM,outM:r.outM})),sec:rc.sec,printed:rc.printed,stray:0,unsure:rc.unsure.map(r=>r.date)}]}); return; } }
      catch(_){} }
    if(/^image\//.test(f.type)){ const out=$('pyOut'); if(out) out.textContent='קורא את הצילום… (בפעם הראשונה זה לוקח כחצי דקה)';
      try{ const r=await readScan(f,'image'); if(!r||!r.people.length) sheets.push({file:f.name,sheet:'',error:'לא הצלחתי לקרוא את הצילום. הכי מדויק: להעתיק את הטקסט מהצילום בטלפון ולהדביק ב"הדבקת טקסט מצילום".'}); else { r.file=f.name; sheets.push(r); } }
      catch(_){ sheets.push({file:f.name,sheet:'',error:'לא הצלחתי לקרוא את הצילום'}); }
      return; }
    {
      if(/\.pdf$/i.test(f.name)||f.type==='application/pdf'){ try{ let r=await readPdf(f); if(!r.people.length){ const s=await readScan(f,'pdf').catch(()=>null); if(s&&s.people.length) r=s; } r.file=f.name; if(!r.people.length) r.error='לא מצאתי בדוח שורות עם תאריך ושעות כניסה ויציאה'; sheets.push(r); }catch(_){ sheets.push({file:f.name,sheet:'',error:'לא הצלחתי לקרוא את ה־PDF'}); } return; }
      if(/\.(csv|txt)$/i.test(f.name)||/csv|text\/plain/.test(f.type||'')){ /* CSV: own reader (UTF-8 / UTF-16 / Windows-1255, comma / semicolon / tab), every cell stays text so 02/11/2026 is never read as February */
        try{ const r=readSheet(f.name.replace(/\.[^.]+$/,''),csvRows(await f.arrayBuffer())); r.file=f.name; sheets.push(r); }catch(_){ sheets.push({file:f.name,sheet:'',error:'לא הצלחתי לפתוח את הקובץ'}); }
        return; }
      try{ await window.__mhNeed('xlsx'); }catch(_){ sheets.push({file:f.name,sheet:'',error:'לא הצלחתי לטעון את קורא האקסל. בדוק חיבור לאינטרנט ונסה שוב.'}); return; }
      try{ const wb=XLSX.read(new Uint8Array(await f.arrayBuffer()),{type:'array',cellDates:true});
        wb.SheetNames.forEach(n=>{ const ws=wb.Sheets[n]; fixRef(ws); const aoa=XLSX.utils.sheet_to_json(ws,{header:1,raw:true,defval:null}); const r=readSheet(n,aoa); r.file=f.name; sheets.push(r); }); }
      catch(_){ sheets.push({file:f.name,sheet:'',error:'לא הצלחתי לפתוח את הקובץ'}); }
    }
  }
  /* what was checked on a punch-clock report: stray punches left out, the total against the one printed on the report */
  function scanNote(people){ const p=(people||[])[0]; if(!p||p.sec==null) return; const out=$('pyOut'); if(!out) return;
    const hms=x=>Math.floor(x/3600)+':'+String(Math.floor(x%3600/60)).padStart(2,'0')+':'+String(x%60).padStart(2,'0');
    const t=[p.rows.length+' משמרות נקראו, '+hms(p.sec)+' שעות'];
    if(p.stray) t.push('התעלמתי מ־'+p.stray+' החתמות בודדות או של פחות משתי דקות');
    if(p.unsure&&p.unsure.length) t.push('לבדיקה מול הדוח: '+p.unsure.map(d=>d.getDate()+'/'+(d.getMonth()+1)).join(', '));
    if(p.printed!=null){ const diff=p.printed-p.sec; t.push(Math.abs(diff)<=120?'תואם לסה״כ שבדוח ('+hms(p.printed)+')':'בדוח כתוב '+hms(p.printed)+(diff>0?' – חסרות '+hms(diff)+' שעות, כנראה שורות שלא נקראו. אפשר להוסיף אותן בפירוט, או להדביק את הטקסט מהצילום':' – נקרא יותר מהדוח, כדאי לבדוק')); }
    else if(p.ocr!==false&&p.unsure) t.push('לא מצאתי את הסה״כ המודפס, כדאי להשוות לדוח');
    const n=el('p','py-scan',t.join(' · ')); out.insertBefore(n,out.firstChild); }
  function finish(sheets){
    /* the same employee across files and sheets is one person */
    const byWho=new Map(); sheets.forEach(s=>(s.people||[]).forEach(p=>{ if(!byWho.has(p.who)) byWho.set(p.who,[]); byWho.get(p.who).push(...p.rows); }));
    results={sheets,merged:[...byWho].map(([who,rows])=>({who,rows})),hasSplit:sheets.some(s=>s.hasSplit),splitNote:(sheets.find(s=>s.splitNote)||{}).splitNote||''}; calc();
  }
  function rulesOf(c,who){ const R={...PAY_DEFAULT,...(c.rules||{}),...((c.emp&&c.emp[who])||{})};
    if(!c.rules&&!(c.emp&&c.emp[who])) R.mode=results&&results.hasSplit?'file':'rules';
    if(R.mode==='file'&&!(results&&results.hasSplit)) R.mode='rules';
    return R; }
  /* rest hours paid at 125% / 150% go into that column, so the totals match the payroll software's three rates */
  function fold(o,R){ if(R.restOn&&R.restKind==='pct'&&(+R.restVal===150||+R.restVal===125)){ const k=+R.restVal===150?'ot150':'ot125'; o[k]+=o.rest; o.rest=0; } return o; }
  function calc(){
    const c=company(); if(!c||!results) return;
    if(results.fromSaved){ drawResults(); return; }
    results.people=(results.merged||[]).map(p=>{ const R=rulesOf(c,p.who); const r=payPerson(p.rows.map(x=>({...x})),R); r.days.forEach(d=>fold(d,R)); fold(r.sum,R); return {who:p.who,own:!!(c.emp&&c.emp[p.who]),R,...r}; });
    drawResults();
  }
  const fmtD=d=>String(d.getDate()).padStart(2,'0')+'.'+String(d.getMonth()+1).padStart(2,'0')+'.'+d.getFullYear();
  const fmtT=m=>{ m=((m%1440)+1440)%1440; return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'); };
  function cols(){ const c=[['reg','100%'],['ot125','125%'],['ot150','150%']];
    const fx=(results.people||[]).find(p=>p.R.restOn&&p.R.restKind==='fixed'&&p.sum.rest>0), other=(results.people||[]).some(p=>p.sum.rest>0&&!(p.R.restKind==='fixed'));
    if(fx||other) c.push(['rest',fx?'מנוחה ('+fx.R.restVal+' ₪)':'מנוחה']); c.push(['total','סה״כ שעות']); return c; }
  const d2=m=>dec(m).toFixed(2);
  /* the employee's name: when the file has none it is taken from the file name, so a small field lets you type the real name */
  function renameEmp(p,nn){ nn=String(nn||'').trim(); if(!nn||nn===p.who) return; const c=company(); const old=p.who;
    if(c.emp&&c.emp[old]){ c.emp[nn]=c.emp[old]; delete c.emp[old]; touch(c); }
    if(results.fromSaved){ p.who=nn; drawResults(); reopen(nn); return; }
    const m=results.merged||[]; const a=m.find(x=>x.who===old), b=m.find(x=>x.who===nn);
    if(a){ if(b){ b.rows.push(...a.rows); results.merged=m.filter(x=>x!==a); } else a.who=nn; }
    calc(); reopen(nn); }
  function nameCell(p){
    const td=el('td'); const fromFile=(results.sheets||[]).some(s=>s.sheet===p.who);
    const show=()=>{ td.textContent=''; td.appendChild(document.createTextNode(p.who+(p.own?' ·  חישוב מיוחד':'')+' ')); const b=el('button','py-btn py-nm',fromFile?'הוספת שם':'שינוי שם'); b.type='button'; b.onclick=edit; td.appendChild(b); };
    const edit=()=>{ td.textContent=''; const i=el('input','py-nmi'); i.type='text'; i.value=fromFile?'':p.who; i.placeholder='שם העובד'; i.setAttribute('aria-label','שם העובד');
      const ok=el('button','py-btn dark py-nm','שמירה'); ok.type='button'; const go=()=>{ if(i.value.trim()) renameEmp(p,i.value); else show(); };
      ok.onclick=go; i.onkeydown=e=>{ if(e.key==='Enter') go(); if(e.key==='Escape') show(); }; td.append(i,ok); i.focus(); };
    show(); return td;
  }
  function drawResults(){
    const out=$('pyOut'); if(!out) return; out.textContent=''; const c=company(); const C=cols();
    results.sheets.filter(s=>s.error).forEach(s=>out.appendChild(el('p','py-err',(s.file||'')+(s.sheet&&s.sheet!=='PDF'?' · '+s.sheet:'')+': '+s.error)));
    if(!results.people.length){ if(!out.childNodes.length) out.appendChild(el('p','py-err','לא נמצאו משמרות בקובץ.')); return; }
    const modes=new Set(results.people.map(p=>p.R.mode||'rules'));
    if(modes.has('file')) out.appendChild(el('p','py-wait','החלוקה ל־100% / 125% / 150% נלקחה מדוח הנוכחות עצמו'+(results.splitNote?': '+results.splitNote.replace(/(\d+)\.0\b/g,'$1'):'.')+(c.rules?'':' כשתגדיר אופן חישוב לחברה, מהדק יחשב לפי הכללים שלך.')));
    else if(!c.rules&&!results.fromSaved) out.appendChild(el('p','py-wait','לחברה עוד לא הוגדר אופן חישוב, ובדוח אין חלוקה – כל השעות נספרו 100%.'));
    out.appendChild(el('p','sub','הסיכום לתוכנת השכר, בשעות עשרוניות. מתחת לכל עובד אותן שעות גם בשעות:דקות.'));
    const wrap=el('div','py-tbl'), t=el('table'), hr=el('tr'); ['עובד','ימי עבודה',...C.map(x=>x[1]),'שמירה לחודש'].forEach(x=>hr.appendChild(el('th',null,x))); t.appendChild(hr);
    const all={reg:0,ot125:0,ot150:0,rest:0,total:0}; let allDays=0;
    results.people.forEach(p=>{ const tr=el('tr','dec'); tr.appendChild(nameCell(p)); tr.appendChild(el('td',null,String(p.days.length))); C.forEach(([k])=>tr.appendChild(el('td',null,d2(p.sum[k])))); tr.appendChild(approveCell(p)); t.appendChild(tr);
      const tr2=el('tr','hm'); tr2.appendChild(el('td',null,'בשעות:דקות')); tr2.appendChild(el('td',null,'')); C.forEach(([k])=>tr2.appendChild(el('td',null,hm(p.sum[k])))); tr2.appendChild(el('td',null,'חודש '+monthLabel(monthOf(p)))); t.appendChild(tr2);
      for(const x in all) all[x]+=p.sum[x]; allDays+=p.days.length; });
    if(results.people.length>1){ const tr=el('tr','tot'); tr.appendChild(el('td',null,'סה״כ כל העובדים')); tr.appendChild(el('td',null,String(allDays))); C.forEach(([k])=>tr.appendChild(el('td',null,d2(all[k])))); tr.appendChild(el('td')); t.appendChild(tr); }
    wrap.appendChild(t); out.appendChild(wrap);
    const fx=results.people.filter(p=>p.R.restOn&&p.R.restKind==='fixed'&&p.sum.rest>0);
    if(fx.length){ const amt=fx.reduce((a,p)=>a+dec(p.sum.rest)*p.R.restVal,0); out.appendChild(el('p','sub','שעות המנוחה בתעריף קבוע: '+amt.toLocaleString('he-IL',{minimumFractionDigits:2,maximumFractionDigits:2})+' ₪ לכל העובדים יחד.')); }
    const acts=el('div','py-acts'); const x=el('button','py-btn dark','ייצוא לאקסל'); x.type='button'; x.onclick=exportX; acts.appendChild(x); out.appendChild(acts);
    results.people.forEach(p=>{ const d=el('details','py-emp'); d.appendChild(el('summary',null,p.who+' · פירוט יומי ואופן חישוב'+(p.edited?' · נערך':'')));
      /* this employee's own rules */
      const own=el('div','py-own'); const sel=el('select'); [['0','מחושב לפי אופן החישוב של החברה'],['1','לעובד הזה אופן חישוב משלו']].forEach(([v,tx])=>{ const o=el('option',null,tx); o.value=v; if((p.own?'1':'0')===v) o.selected=true; sel.appendChild(o); });
      own.appendChild(field('אופן החישוב של '+p.who,sel,true));
      if(p.own) own.appendChild(rulesForm(c.emp[p.who],r=>{ c.emp[p.who]=r; touch(c); calc(); reopen(p.who); }));
      sel.onchange=()=>{ c.emp=c.emp||{}; if(sel.value==='1') c.emp[p.who]={...(c.rules||{})}; else delete c.emp[p.who]; touch(c); calc(); reopen(p.who); };
      d.appendChild(own);
      const w=el('div','py-tbl'), tb=el('table'), h2=el('tr'); ['תאריך','יום','כניסה','יציאה',...C.map(x=>x[1])].forEach(x=>h2.appendChild(el('th',null,x))); tb.appendChild(h2);
      p.days.forEach(day=>{ const tr=el('tr',day.date.getDay()===5?'fri':day.date.getDay()===6?'sat':''); tr.appendChild(el('td',null,fmtD(day.date))); tr.appendChild(el('td',null,DAYS[day.date.getDay()]));
        tr.appendChild(el('td',null,day.shifts.map(s=>fmtT(s.inM)).join(' / '))); tr.appendChild(el('td',null,day.shifts.map(s=>fmtT(s.outM)).join(' / ')));
        C.forEach(([k])=>{ const td=el('td'); if(k==='total') td.appendChild(el('span',null,day.total?d2(day.total):'–')); else { const i=el('input','py-ed'); i.type='number'; i.step='0.01'; i.min='0'; i.value=day[k]?d2(day[k]):''; i.placeholder='–';
          i.onchange=()=>{ day[k]=H2m(i.value); day.total=(day.reg||0)+(day.ot125||0)+(day.ot150||0)+(day.rest||0); const s={reg:0,ot125:0,ot150:0,rest:0,total:0}; p.days.forEach(d=>{ for(const q in s) s[q]+=d[q]||0; }); p.sum=s; p.edited=true; drawResults(); reopen(p.who); };
          td.appendChild(i); } tr.appendChild(td); }); tb.appendChild(tr); });
      const fd=el('tr','dec'); fd.appendChild(el('td',null,'סה״כ')); fd.appendChild(el('td',null,p.days.length+' ימים')); fd.append(el('td'),el('td')); C.forEach(([k])=>fd.appendChild(el('td',null,d2(p.sum[k])))); tb.appendChild(fd);
      w.appendChild(tb); d.appendChild(w); d.dataset.who=p.who; out.appendChild(d); });
  }
  /* ---- the month: approve each employee after checking, and enter them all into the payroll software together ---- */
  let curMonth=null; const openEmp=new Set();
  function monthOf(p){ const n=new Map(); p.days.forEach(d=>{ const k=d.date.getFullYear()+'-'+String(d.date.getMonth()+1).padStart(2,'0'); n.set(k,(n.get(k)||0)+1); }); return [...n].sort((a,b)=>b[1]-a[1])[0][0]; }
  const monthLabel=k=>{ const [y,m]=String(k||'').split('-'); return m?(+m)+'/'+y:''; };
  const savedOf=(c,mk,who)=>c.months&&c.months[mk]&&c.months[mk].emp&&c.months[mk].emp[who];
  const same=(s,p)=>s&&s.rows&&s.rows.length&&['reg','ot125','ot150','rest','total'].every(k=>Math.round(s[k])===Math.round(p.sum[k]))&&s.days===p.days.length;
  function approveCell(p){
    const c=company(), mk=monthOf(p), s=savedOf(c,mk,p.who), td=el('td'), b=el('button','py-btn'+(s&&same(s,p)?'':' dark')); b.type='button';
    b.textContent=s?(same(s,p)?'נשמר ✓':'עדכון השמירה'):'אישור ושמירה';
    /* a file with no employee name comes in under the file name (e.g. "Salary"): saving it would overwrite the previous employee saved under that same name, so a real name is required first */
    if(!results.fromSaved&&(results.sheets||[]).some(x=>x.sheet===p.who)){ b.textContent='קודם להוסיף שם'; b.classList.add('dark'); b.onclick=()=>{ const nb=b.closest('tr')&&b.closest('tr').querySelector('.py-nm'); if(nb) nb.click(); }; td.appendChild(b); return td; }
    b.onclick=()=>{ c.months=c.months||{}; const m=c.months[mk]=c.months[mk]||{emp:{}};
      m.emp[p.who]={who:p.who,days:p.days.length,reg:p.sum.reg,ot125:p.sum.ot125,ot150:p.sum.ot150,rest:p.sum.rest,total:p.sum.total,mode:p.R.mode||'rules',own:!!p.own,edited:!!p.edited,rows:p.days.map(d=>({d:d.date.getFullYear()+'-'+String(d.date.getMonth()+1).padStart(2,'0')+'-'+String(d.date.getDate()).padStart(2,'0'),i:d.shifts.map(s=>fmtT(s.inM)).join(' / '),o:d.shifts.map(s=>fmtT(s.outM)).join(' / '),reg:d.reg,ot125:d.ot125,ot150:d.ot150,rest:d.rest,total:d.total})),file:(results.sheets.find(x=>(x.people||[]).some(q=>q.who===p.who))||{}).file||'',at:new Date().toISOString()};
      curMonth=mk; touch(c); drawResults(); drawMonth(); };
    td.appendChild(b); return td;
  }
  /* reopen an approved employee in the same view as a fresh upload: summary row, daily detail, edit, approve again */
  function openSaved(x){
    const c=company();
    if(!x.rows||!x.rows.length){ const out=$('pyOut'); if(!out) return; out.textContent='';
      out.appendChild(el('p','py-wait',x.who+' אושר לפני שמהדק התחיל לשמור פירוט יומי, ולכן אין לו פירוט לפתוח. כדי לראות ולערוך את הימים: מעלים כאן שוב את קובץ הנוכחות שלו, בודקים, ולוחצים "עדכון השמירה". מעכשיו הפירוט יישמר.'));
      out.scrollIntoView({behavior:'smooth',block:'center'}); return; }
    const days=x.rows.map(y=>{ const ins=String(y.i||'').split(' / '), outs=String(y.o||'').split(' / ');
      const shifts=ins.map((a,j)=>{ const i1=tmin(a), o1=tmin(outs[j]); const inM=i1==null?0:i1; let outM=o1==null?inM:o1; if(outM<=inM) outM+=1440; return {inM,outM}; });
      return {date:new Date(y.d+'T00:00:00'),shifts,reg:y.reg||0,ot125:y.ot125||0,ot150:y.ot150||0,rest:y.rest||0,total:y.total||0}; });
    const sum={reg:0,ot125:0,ot150:0,rest:0,total:0}; days.forEach(d=>{ for(const q in sum) sum[q]+=d[q]; });
    results={sheets:[],people:[{who:x.who,own:!!x.own,R:rulesOf(c,x.who),days,sum,edited:!!x.edited}],fromSaved:true};
    drawResults(); const out=$('pyOut'); if(out){ out.scrollIntoView({behavior:'smooth',block:'start'}); reopen(x.who); }
  }
  function payDocs(c){ const R=window.__mhArc; if(!R) return [];
    const pend=(R.pending()||[]).filter(x=>x.coId===c.id).map(x=>({...x.meta,pending:true}));
    return pend.concat(R.itemsOf(c.id)||[]).filter(x=>x.cat==='שכר'||x.src==='payroll'); }
  function drawMonth(){
    const box=$('pyMonth'); if(!box) return; box.textContent=''; const c=company(); if(!c) return;
    const approved=Object.keys(c.months||{}).filter(k=>Object.keys(c.months[k].emp||{}).length);
    const docs=payDocs(c); const now=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit'}).format(new Date()).slice(0,7);
    const keys=[...new Set([...approved,...docs.map(d=>d.month).filter(Boolean),now])].sort().reverse();
    if(!curMonth||!keys.includes(curMonth)) curMonth=approved.sort().reverse()[0]||now;
    /* the months, one chip each: approved employees and documents are kept per month, on every device */
    const bar=el('div','py-months'); bar.setAttribute('role','group'); bar.setAttribute('aria-label','חודש');
    keys.forEach(k=>{ const n=Object.keys((c.months&&c.months[k]&&c.months[k].emp)||{}).length, d=docs.filter(x=>x.month===k).length;
      const b=el('button','py-chip'); b.type='button'; b.setAttribute('aria-pressed',String(k===curMonth)); b.textContent=monthLabel(k);
      if(n||d) b.appendChild(el('small',null,[n?(n===1?'עובד אחד':n+' עובדים'):'',d?(d===1?'מסמך אחד':d+' מסמכים'):''].filter(Boolean).join(' · ')));
      b.onclick=()=>{ curMonth=k; drawMonth(); }; bar.appendChild(b); });
    const other=el('input'); other.type='month'; other.setAttribute('aria-label','חודש אחר'); other.title='חודש אחר'; other.onchange=()=>{ if(other.value){ curMonth=other.value; drawMonth(); } }; bar.appendChild(other);
    box.appendChild(bar);
    /* documents of the month: photographed or uploaded here, kept in the company's archive */
    const dk=el('div','py-docs'); const dh=el('div','box-head'); dh.appendChild(el('h4',null,'מסמכי שכר לחודש '+monthLabel(curMonth))); dk.appendChild(dh);
    const row=el('div','ar-btns');
    const mk=curMonth; const pick=(label,cap)=>{ const l=el('label','ar-pick'+(cap?' cam':'')); const i=el('input'); i.type='file'; i.hidden=true; if(cap){ i.accept='image/*'; i.setAttribute('capture','environment'); } else i.multiple=true;
      i.onchange=()=>{ if(i.files.length&&window.__mhArc) window.__mhArc.addFiles([...i.files],{coId:c.id,src:'payroll',cat:'שכר',month:mk}); i.value=''; setTimeout(drawMonth,300); };
      l.appendChild(i); l.appendChild(el('span',null,label)); return l; };
    const sl=el('label','ar-pick dark-out'); const si=el('input'); si.type='file'; si.hidden=true; si.multiple=true; si.accept='.pdf,application/pdf,image/*';
    si.onchange=()=>{ if(si.files.length) uploadSlips([...si.files],c,mk); si.value=''; }; sl.appendChild(si); sl.appendChild(el('span',null,'העלאת תלושים (מתפצלים לפי עובד)'));
    dh.appendChild(window.__mhMenu([sl,pick('צילום מסמך',true),pick('העלאת מסמך אחר',false)],{text:'הוספה',label:'הוספת מסמכים לחודש'}));
    const dz=el('label','lb-drop ar-drop'); const dzi=el('input'); dzi.type='file'; dzi.hidden=true; dzi.multiple=true; dzi.accept='.pdf,application/pdf,image/*,.xlsx,.xls,.csv'; dz.appendChild(dzi); dz.appendChild(el('span',null,'גוררים לכאן או לוחצים לבחירה · תלושים מתפצלים לפי עובד, כל מסמך אחר נשמר לחודש'));
    const takeDocs=async fs=>{ const slips=[], other=[]; for(const f of fs){ (await looksSlip(f)?slips:other).push(f); }
      if(other.length&&window.__mhArc) await window.__mhArc.addFiles(other,{coId:c.id,src:'payroll',cat:'שכר',month:mk});
      if(slips.length) await uploadSlips(slips,c,mk); else drawMonth(); };
    dzi.onchange=()=>{ const fs=[...dzi.files]; dzi.value=''; if(fs.length) takeDocs(fs); };
    dz.addEventListener('dragover',e=>{ e.preventDefault(); dz.classList.add('drag'); }); dz.addEventListener('dragleave',()=>dz.classList.remove('drag'));
    dz.addEventListener('drop',e=>{ e.preventDefault(); dz.classList.remove('drag'); const fs=[...(e.dataTransfer&&e.dataTransfer.files||[])]; if(fs.length) takeDocs(fs); });
    dk.appendChild(dz);
    const sst=el('p','sub'); sst.id='pySlipSt'; sst.setAttribute('role','status'); sst.textContent=slipMsg; dk.appendChild(sst);
    const md=docs.filter(x=>x.month===curMonth);
    /* payslips already given to their employees live on the employees' rows below, not in this list */
    const placed=md.filter(x=>x.slip&&x.emp), loose=md.filter(x=>!(x.slip&&x.emp));
    if(placed.length) dk.appendChild(el('p','sub',(placed.length===1?'תלוש אחד שמור':placed.length+' תלושים שמורים')+' אצל העובדים, בטבלה למטה (צפייה בתלוש בשורה של כל עובד).'));
    if(loose.length){ const names=empNames(c); const ul=el('ul','py-dl'); loose.forEach(x=>{ const li=el('li'); const b=el('button','py-btn',x.pending?'ממתין לסנכרון':'צפייה'); b.type='button'; b.disabled=!!x.pending; b.onclick=()=>window.__mhArc.viewItem(x);
      const nm=el('span',x.pending?null:'go',x.name+(x.slip&&x.net!==''&&x.net!=null?' · נטו '+Number(x.net).toLocaleString('he-IL',{minimumFractionDigits:2})+' ₪':'')+(x.pending?' · ממתין לסנכרון':'')); if(!x.pending){ nm.onclick=()=>window.__mhArc.viewItem(x); nm.title='צפייה'; } li.appendChild(nm);
      /* a payslip whose name was not found: choose the employee by hand */
      if(x.slip&&!x.emp&&names.length){ const se=el('select'); se.setAttribute('aria-label','שיוך התלוש לעובד'); [['','שיוך לעובד…'],...names.map(n=>[n,n])].forEach(([v,t])=>{ const o=el('option',null,t); o.value=v; se.appendChild(o); });
        se.onchange=async()=>{ if(!se.value) return; await window.__mhArc.setMeta(c.id,x,{emp:se.value,name:'תלוש '+se.value+' '+monthLabel(x.month)}); drawMonth(); }; li.appendChild(se); }
      const del=el('button','py-btn','מחיקה'); del.type='button'; let armed=false; del.title='מחיקת הקובץ מהארכיון ומכל המכשירים';
      del.onclick=async()=>{ if(!armed){ armed=true; del.textContent='ללחוץ שוב'; setTimeout(()=>{ armed=false; del.textContent='מחיקה'; },4000); return; } del.disabled=true; await window.__mhArc.remove(c.id,x); drawMonth(); };
      del.classList.add('keep','danger'); li.appendChild(window.__mhMenu([x.pending?null:b,del],{label:'אפשרויות המסמך'})); ul.appendChild(li); }); dk.appendChild(ul); }
    else if(!placed.length) dk.appendChild(el('p','sub','עוד אין מסמכים לחודש הזה: תלושים, דוחות נוכחות, טפסים. מה שמצלמים כאן נשמר בארכיון של החברה ומופיע בכל מכשיר.'));
    box.appendChild(dk);
    const fixed=Object.values(c.fixed||{}).sort((a,b)=>String(a.who).localeCompare(String(b.who),'he'));
    const slipOf=who=>md.find(x=>x.slip&&x.emp===who);
    const netOf=who=>{ const d=slipOf(who); return d&&d.net!==''&&d.net!=null?Number(d.net):null; };
    const money=v=>v==null?'—':Number(v).toLocaleString('he-IL',{minimumFractionDigits:2,maximumFractionDigits:2})+' ₪';
    /* the payslip on the employee's row: view it inside Mahdek, or add it when it is missing */
    const slipBtn=who=>{ const d=slipOf(who);
      if(d){ const b=el('button','py-btn',d.pending?'תלוש (ממתין)':'צפייה בתלוש'); b.type='button'; b.disabled=!!d.pending; b.title=d.name; b.onclick=()=>window.__mhArc.viewItem(d); return b; }
      const l=el('label','py-btn py-up'); const i=el('input'); i.type='file'; i.hidden=true; i.accept='.pdf,application/pdf,image/*';
      i.onchange=()=>{ if(i.files.length) uploadSlips([...i.files],c,curMonth,who); i.value=''; }; l.appendChild(i); l.appendChild(document.createTextNode('העלאת תלוש')); l.title='העלאת התלוש של '+who; return l; };
    const head=el('div','py-acts'); head.appendChild(el('h3',null,'עובדים · '+monthLabel(curMonth)));
    head.appendChild(el('span','sp'));
    const addF=el('button','py-btn','+ עובד בשכר קבוע'); addF.type='button'; head.appendChild(addF);
    box.appendChild(head);
    /* employees on a fixed salary (managers and the like): no hours each month, they stay in every month and get their payslips */
    const ff=el('div','py-add'); ff.hidden=true; const fn=el('input'); fn.placeholder='שם העובד'; fn.setAttribute('aria-label','שם העובד'); const fr=el('input'); fr.placeholder='תפקיד או הערה (לא חובה)'; fr.setAttribute('aria-label','תפקיד או הערה');
    const fo=el('button','py-btn dark','הוספה'); fo.type='button'; const fx=el('button','py-btn','ביטול'); fx.type='button'; ff.append(fn,fr,fo,fx); box.appendChild(ff);
    addF.onclick=()=>{ ff.hidden=false; fn.focus(); }; fx.onclick=()=>{ ff.hidden=true; };
    const addFixed=()=>{ const n=fn.value.trim(); if(!n){ fn.focus(); return; } c.fixed=c.fixed||{}; c.fixed[n]={who:n,note:fr.value.trim(),since:curMonth,at:new Date().toISOString()}; touch(c); drawMonth(); };
    fo.onclick=addFixed; fn.onkeydown=e=>{ if(e.key==='Enter') addFixed(); };
    const has=c.months&&c.months[curMonth]&&Object.keys(c.months[curMonth].emp||{}).length;
    const known=new Set([...(has?Object.keys(c.months[curMonth].emp):[]),...fixed.map(x=>x.who)]);
    const fromSlip=[...new Set(md.filter(x=>x.slip&&x.emp&&!known.has(x.emp)).map(x=>x.emp))].sort((a,b)=>a.localeCompare(b,'he'));
    if(!has&&!fixed.length&&!fromSlip.length){ box.appendChild(el('p','sub','לחודש הזה עוד לא אושר אף עובד. מעלים קובץ נוכחות, בודקים, ולוחצים "אישור ושמירה". עובדים בשכר קבוע (מנהלים וכד׳) מוסיפים פעם אחת ב"+ עובד בשכר קבוע", והם מופיעים בכל חודש.')); return; }
    const list=has?Object.values(c.months[curMonth].emp).sort((a,b)=>String(a.who).localeCompare(String(b.who),'he')):[];
    const rest=list.some(x=>x.rest>0); const C=[['reg','100%'],['ot125','125%'],['ot150','150%'],...(rest?[['rest','מנוחה']]:[]),['total','סה״כ שעות']];
    box.appendChild(el('p','sub',[list.length?list.length+' עובדים אושרו לחודש הזה, בשעות עשרוניות, מוכנים להזנה בתוכנת השכר':'',fixed.length?fixed.length+' בשכר קבוע':''].filter(Boolean).join(' · ')+'.'));
    const w=el('div','py-tbl'), t=el('table'), hr=el('tr'); ['עובד','ימי עבודה',...C.map(x=>x[1]),'נטו',''].forEach(x=>hr.appendChild(el('th',null,x))); t.appendChild(hr);
    const all={reg:0,ot125:0,ot150:0,rest:0,total:0}; let dd=0;
    list.forEach(x=>{ const tr=el('tr'); tr.appendChild(el('td',null,x.who+(x.own?' · חישוב מיוחד':'')+(x.edited?' · נערך':''))); tr.appendChild(el('td',null,String(x.days)));
      C.forEach(([k])=>tr.appendChild(el('td',null,d2(x[k]||0)))); tr.appendChild(el('td','net',money(netOf(x.who))));
      const op=el('button','py-btn','פירוט יומי ועריכה'); op.type='button'; op.onclick=()=>openSaved(x);
      const rm=el('button','py-btn','הסרה'); rm.type='button'; let armed=false;
      rm.onclick=()=>{ if(!armed){ armed=true; rm.textContent='ללחוץ שוב להסרה'; setTimeout(()=>{ armed=false; rm.textContent='הסרה מהחודש'; },4000); return; }
        delete c.months[curMonth].emp[x.who]; c.gone=c.gone||{}; c.gone[curMonth+'|'+x.who]=new Date().toISOString(); touch(c); drawMonth(); if(results&&results.people&&results.people.some(q=>q.who===x.who)) drawResults(); };
      rm.classList.add('keep','danger'); rm.textContent='הסרה מהחודש';
      const td=el('td'); td.className='acts'; td.appendChild(window.__mhMenu([op,slipBtn(x.who),rm],{label:'אפשרויות · '+x.who})); tr.appendChild(td); tr.classList.add('click'); tr.onclick=e=>{ if(!e.target.closest('.acts')) openSaved(x); }; t.appendChild(tr);
      for(const k in all) all[k]+=x[k]||0; dd+=x.days; });
    if(list.length){ const tot=el('tr','tot'); tot.appendChild(el('td',null,'סה״כ')); tot.appendChild(el('td',null,String(dd))); C.forEach(([k])=>tot.appendChild(el('td',null,d2(all[k])))); tot.append(el('td'),el('td')); t.appendChild(tot); }
    fromSlip.forEach(who=>{ const tr=el('tr','fixed'); tr.appendChild(el('td',null,who+' · מהתלוש')); tr.appendChild(el('td',null,'—')); C.forEach(()=>tr.appendChild(el('td',null,'—'))); tr.appendChild(el('td','net',money(netOf(who))));
      const td=el('td'); td.className='acts'; td.appendChild(window.__mhMenu([slipBtn(who)],{label:'אפשרויות · '+who})); tr.appendChild(td); t.appendChild(tr); });
    fixed.forEach(x=>{ const tr=el('tr','fixed'); tr.appendChild(el('td',null,x.who+' · שכר קבוע'+(x.note?' · '+x.note:''))); tr.appendChild(el('td',null,'—')); C.forEach(()=>tr.appendChild(el('td',null,'—'))); tr.appendChild(el('td','net',money(netOf(x.who))));
      const rm=el('button','py-btn','הסרה'); rm.type='button'; let armed=false;
      rm.onclick=()=>{ if(!armed){ armed=true; rm.textContent='ללחוץ שוב'; setTimeout(()=>{ armed=false; rm.textContent='הסרה'; },4000); return; } delete c.fixed[x.who]; touch(c); drawMonth(); };
      rm.classList.add('keep','danger');
      const td=el('td'); td.className='acts'; td.appendChild(window.__mhMenu([slipBtn(x.who),rm],{label:'אפשרויות · '+x.who})); tr.appendChild(td); t.appendChild(tr); });
    w.appendChild(t); box.appendChild(w);
    const everyone=[...list.map(x=>x.who),...fixed.map(x=>x.who),...fromSlip]; const nets=everyone.map(netOf).filter(v=>v!=null);
    if(nets.length) box.appendChild(el('p','py-net','נטו לחודש, לפי התלושים: '+money(nets.reduce((a,b)=>a+b,0))+' · '+nets.length+' מתוך '+everyone.length+' עובדים'));
    const acts=el('div','py-acts'); const x=el('button','py-btn dark','ייצוא החודש לאקסל'); x.type='button';
    x.onclick=async()=>{ try{ await window.__mhNeed('xlsx'); }catch(_){ return; }
      const nv=w=>{ const v=netOf(w); return v==null?'':v; };
      const rows=[['עובד','ימי עבודה',...C.map(x=>x[1]),'נטו']]; list.forEach(e=>rows.push([e.who,e.days,...C.map(([k])=>dec(e[k]||0)),nv(e.who)])); if(list.length) rows.push(['סה״כ',dd,...C.map(([k])=>dec(all[k])),'']);
      fixed.forEach(e=>rows.push([e.who+' (שכר קבוע)','',...C.map(()=>''),nv(e.who)])); fromSlip.forEach(w=>rows.push([w+' (מהתלוש)','',...C.map(()=>''),nv(w)]));
      const wb=XLSX.utils.book_new(), ws=XLSX.utils.aoa_to_sheet(rows); ws['!views']=[{RTL:true}]; XLSX.utils.book_append_sheet(wb,ws,'שכר '+monthLabel(curMonth).replace('/','-'));
      XLSX.writeFile(wb,'שכר '+monthLabel(curMonth).replace('/','-')+' – '+c.name+'.xlsx'); };
    acts.appendChild(x); box.appendChild(acts);
  }
  /* everyone a payslip can belong to: approved in any month, and the fixed-salary employees */
  let slipMsg='';
  function empNames(c){ const s=new Set([...Object.keys(c.fixed||{}),...Object.keys(c.staff||{})]); Object.values(c.months||{}).forEach(m=>Object.keys((m&&m.emp)||{}).forEach(w=>s.add(w))); return [...s].sort((a,b)=>a.localeCompare(b,'he')); }
  /* one or more payslip files: split per employee, each payslip saved to the archive under its employee and month */
  async function uploadSlips(files,c,mk,forWho){
    const M=window.__mh2, R=window.__mhArc; const st=()=>$('pySlipSt'); let sayT=0; const say=t=>{ slipMsg=t; const s=st(); if(s) s.textContent=t; clearTimeout(sayT); sayT=setTimeout(()=>{ slipMsg=''; const s2=st(); if(s2) s2.textContent=''; },12000); };
    if(!M||!R||!M.slipSplit){ say('המנוע של מהדק לא נטען. רענן ונסה שוב.'); return; }
    const names=empNames(c); let ok=0, none=0; const added=[], months=new Set();
    /* the employee of a payslip: someone already known, or a new name that is added to the company's employees */
    const reg=(name,m)=>{ if(forWho) return forWho; const hit=MA.matchEmp(name,names); if(hit) return hit; const n=MA.safeName(name); if(!n||!/[א-תA-Za-z]{2}/.test(n)) return '';
      c.staff=c.staff||{}; c.staff[n]={who:n,since:m,from:'תלוש',at:new Date().toISOString()}; names.push(n); added.push(n); return n; };
    for(const f of files){
      try{
        if(/^image\//.test(f.type)){ say('קורא את הצילום… (בפעם הראשונה כחצי דקה)'); let info={};
          try{ const det=await M.detect(f,'image'); info=M.slipInfo(det&&det.ev&&det.ev.lines||[]); }catch(_){}
          const m=MA.slipMonth(info.month)||mk, who=reg(info.name,m);
          const nm=who?'תלוש '+who+' '+monthLabel(m):'תלוש ללא שם '+f.name.replace(/\.[^.]+$/,'');
          await R.addFiles([f],{coId:c.id,src:'payroll',cat:'שכר',month:m,name:nm,emp:who,slip:true,net:info.net}); who?ok++:none++; continue; }
        if(forWho){ say('שומר את התלוש של '+forWho+'…'); let net='', m=mk; try{ const g=(await M.slipSplit(f))||[]; const own=g.find(x=>MA.matchEmp(x.name,[forWho]))||g[0]; if(own){ net=own.net; m=MA.slipMonth(own.month)||mk; } }catch(_){}
          const nm='תלוש '+forWho+' '+monthLabel(m); await R.addFiles([f],{coId:c.id,src:'payroll',cat:'שכר',month:m,name:nm,emp:forWho,slip:true,net}); ok++; continue; }
        say('קורא את התלושים ומפצל לפי עובד…');
        const groups=await M.slipSplit(f); const doc=await PDFLib.PDFDocument.load(await f.arrayBuffer(),{ignoreEncryption:true});
        for(const g of groups){
          const out=await PDFLib.PDFDocument.create(); (await out.copyPages(doc,g.pages)).forEach(p=>out.addPage(p));
          const m=MA.slipMonth(g.month)||mk, who=reg(g.name,m);
          const nm=who?'תלוש '+who+' '+monthLabel(m):'תלוש ללא שם '+f.name.replace(/\.[^.]+$/,'')+' עמוד '+(g.pages[0]+1);
          months.add(m); await R.addFiles([new File([await out.save()],nm+'.pdf',{type:'application/pdf'})],{coId:c.id,src:'payroll',cat:'שכר',month:m,name:nm,emp:who,slip:true,net:g.net}); who?ok++:none++; }
      }catch(e){ say('לא הצלחתי לקרוא את '+f.name+' ('+(e&&e.message||'שגיאה')+'). נסה לרענן את מהדק ולהעלות שוב.'); }
    }
    if(added.length) touch(c);
    if(months.size===1){ curMonth=[...months][0]; }
    say((added.length?'נוספו עובדים חדשים מהתלושים: '+added.join(', ')+'. ':'')+(ok?ok+' תלושים שויכו לעובדים':'')+(ok&&none?' · ':'')+(none?none+' בלי עובד מתאים – אפשר לשייך ידנית ברשימת המסמכים':'')+(ok||none?'. הם נשמרים בארכיון של החברה ומופיעים בכל מכשיר.':''));
    drawMonth();
  }
  const H2m=v=>Math.max(0,Math.round((parseFloat(String(v).replace(',','.'))||0)*60));
  function reopen(who){ const d=[...document.querySelectorAll('#pyOut details.py-emp')].find(x=>x.dataset.who===who); if(d){ d.open=true; d.scrollIntoView({block:'nearest'}); } }
  async function exportX(){
    try{ await window.__mhNeed('xlsx'); }catch(_){ return; }
    const c=company(); const C=cols(); const wb=XLSX.utils.book_new();
    const sum=[['עובד','ימי עבודה',...C.map(x=>x[1])]];
    results.people.forEach(p=>sum.push([p.who,p.days.length,...C.map(([k])=>dec(p.sum[k]))]));
    const ws=XLSX.utils.aoa_to_sheet(sum); ws['!views']=[{RTL:true}]; XLSX.utils.book_append_sheet(wb,ws,'סיכום לתוכנת השכר');
    const used=new Set(['סיכום לתוכנת השכר']);
    results.people.forEach(p=>{ const rows=[['תאריך','יום','כניסה','יציאה',...C.map(x=>x[1])]];
      p.days.forEach(day=>rows.push([fmtD(day.date),DAYS[day.date.getDay()],day.shifts.map(s=>fmtT(s.inM)).join(' / '),day.shifts.map(s=>fmtT(s.outM)).join(' / '),...C.map(([k])=>dec(day[k]))]));
      rows.push(['סה״כ',p.days.length+' ימים','','',...C.map(([k])=>dec(p.sum[k]))]);
      let n=String(p.who).replace(/[\\\/?*\[\]:]/g,' ').slice(0,28)||'עובד'; let i=2; while(used.has(n)) n=n.slice(0,25)+' '+(i++); used.add(n);
      const s=XLSX.utils.aoa_to_sheet(rows); s['!views']=[{RTL:true}]; XLSX.utils.book_append_sheet(wb,s,n); });
    XLSX.writeFile(wb,'שכר – '+c.name+'.xlsx');
  }
  $('pyAddOk').onclick=()=>{ const n=$('pyNewName').value.trim(); if(!n){ $('pyNewName').focus(); return; }
    const c={id:'c'+Date.now().toString(36),name:n,hp:$('pyNewId').value.replace(/\D/g,''),rules:null,emp:{},created:new Date().toISOString()}; cos.push(c); cur=c.id; results=null;
    $('pyNewName').value=''; $('pyNewId').value=''; $('pyAdd').hidden=true; touch(c); drawCos(); drawCo(); };
  $('pyAddNo').onclick=()=>{ $('pyAdd').hidden=true; };
  $('pyNewName').addEventListener('keydown',e=>{ if(e.key==='Enter') $('pyAddOk').click(); });
  async function open(){ const st=$('pySync'); if(st&&!st.dataset.on&&V()){ st.dataset.on='1'; V().badge(st); } ensure(); if(!cur&&cos[0]) cur=cos[0].id; drawCos(); drawCo(); await pull(); if(!cur&&cos[0]) cur=cos[0].id; drawCos(); if(!results) drawCo(); else drawMonth();
    const c=company(); if(c&&window.__mhArc){ await window.__mhArc.pull(c.id); drawMonth(); } }
  /* the same companies serve the archive */
  function list(){ ensure(); return cos.map(c=>({id:c.id,name:c.name,hp:c.hp||'',tik:c.tik||''})); }
  /* company details edited from the archive (name, ח.פ, deductions file) */
  function update(id,patch){ ensure(); const c=cos.find(x=>x.id===id); if(!c) return; ['name','hp','tik'].forEach(k=>{ if(patch[k]!=null) c[k]=String(patch[k]).trim(); }); touch(c); if(!$('s-pay').hidden){ drawCos(); drawCo(); } }
  function add(name,hp,tik){ ensure(); const c={id:'c'+Date.now().toString(36),name,hp:hp||'',tik:tik||'',rules:null,emp:{},created:new Date().toISOString()}; cos.push(c); touch(c); if(!cur) cur=c.id; saveLocal(); return c.id; }
  document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible'&&!$('s-pay').hidden&&!results) open(); });
  window.__mhPay={open,pull,list,add,update,docsChanged:id=>{ const c=company(); if(c&&c.id===id&&!$('s-pay').hidden) drawMonth(); },engine:{payShift,payPerson,readSheet}};
  if(location.hash==='#pay') open();
})();
