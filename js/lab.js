(function(){
  /* Lab: try documents and ideas; the lab clerk (איתי) checks them each morning and tests every Mahdek update.
     Writes go to the PRIVATE repo with the owner's key (needs Contents: read and write on fouadrhail/mahdek-mail). */
  const $=id=>document.getElementById(id);
  const el=(t,c,x)=>{ const e=document.createElement(t); if(c) e.className=c; if(x!=null) e.textContent=x; return e; };
  const REPO='fouadrhail/mahdek-mail', TOK='mahdek.mail.token';
  const tok=()=>{ try{ return localStorage.getItem(TOK)||''; }catch(_){ return ''; } };
  const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem'}).format(new Date());
  const fmt=(d,o)=>new Intl.DateTimeFormat('he-IL',{timeZone:'Asia/Jerusalem',...o}).format(d);
  const api=p=>`https://api.github.com/repos/${REPO}/contents/${p.split('/').map(encodeURIComponent).join('/')}`;
  const H=()=>({Authorization:'Bearer '+tok(),Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'});
  function status(msg,bad){ const s=$('lbStatus'); s.hidden=!msg; s.textContent=msg||''; s.classList.toggle('bad',!!bad); }
  const WRITE_HELP='המפתח במחשב הזה מאפשר רק קריאה. כדי לשלוח למעבדה צריך מפתח עם הרשאת כתיבה: ב־GitHub ‏‹ Settings ‹ Developer settings ‹ Fine-grained tokens, עורכים את המפתח של mahdek-mail ומשנים את Contents ל־Read and write (רק למאגר הפרטי). אחר כך מדביקים אותו מחדש במסך "תיבת דואר".';
  async function getJson(path){ const r=await fetch(api(path),{headers:H(),cache:'no-store'}); if(r.status===404) return {data:null,sha:null}; if(!r.ok) throw new Error('get '+r.status);
    const j=await r.json(); const txt=new TextDecoder().decode(Uint8Array.from(atob(j.content.replace(/\n/g,'')),c=>c.charCodeAt(0))); return {data:JSON.parse(txt),sha:j.sha}; }
  const b64text=s=>{ const u=new TextEncoder().encode(s); let b=''; for(let i=0;i<u.length;i+=0x8000) b+=String.fromCharCode(...u.subarray(i,i+0x8000)); return btoa(b); };
  const b64file=f=>new Promise((res,rej)=>{ const r=new FileReader(); r.onload=()=>res(String(r.result).split(',')[1]||''); r.onerror=rej; r.readAsDataURL(f); });
  async function put(path,b64,message,sha){
    const r=await fetch(api(path),{method:'PUT',headers:{...H(),'Content-Type':'application/json'},body:JSON.stringify({message,content:b64,...(sha?{sha}:{})})});
    if(r.status===403||r.status===404){ const e=new Error('write'); e.write=1; throw e; }
    if(r.status===409||r.status===422){ const e=new Error('conflict'); e.conflict=1; throw e; }
    if(!r.ok) throw new Error('put '+r.status); return r.json();
  }
  async function updateJson(path,fn,message){
    for(let i=0;i<3;i++){ const {data,sha}=await getJson(path); const next=fn(data); try{ return await put(path,b64text(JSON.stringify(next,null,1)),message,sha); }catch(e){ if(!e.conflict) throw e; } }
    throw new Error('conflict');
  }
  function writeHelp(){ const s=$('lbStatus'); s.hidden=false; s.classList.add('bad'); s.textContent='';
    s.appendChild(el('b',null,'המפתח במחשב הזה מאפשר רק לקרוא. כדי לשלוח למעבדה צריך לתת לו גם הרשאת כתיבה, פעם אחת:'));
    const ol=el('ol','lb-steps'); const a=el('a',null,'דף המפתחות ב־GitHub'); a.href='https://github.com/settings/personal-access-tokens'; a.target='_blank'; a.rel='noopener';
    const l1=el('li'); l1.appendChild(document.createTextNode('פותחים את ')); l1.appendChild(a); l1.appendChild(document.createTextNode(' ולוחצים על המפתח של mahdek-mail.')); ol.appendChild(l1);
    ol.appendChild(el('li',null,'בחלק Repository permissions, בשורה Contents, בוחרים Read and write.'));
    ol.appendChild(el('li',null,'לוחצים Update בתחתית הדף.'));
    ol.appendChild(el('li',null,'חוזרים לכאן ולוחצים שוב על השליחה. לא צריך להדביק את המפתח מחדש.'));
    s.appendChild(ol); }
  function fail(e,what){ console.warn(e); if(e&&e.write) writeHelp(); else status(`לא הצלחתי ${what}. אולי אין חיבור כרגע.`,true); }
  function needKey(){ if(tok()) return false; status('קודם צריך לחבר את המאגר הפרטי במסך "תיבת דואר".',true); return true; }

  /* when the quick lab check runs next: :12 past each hour, 08–19, Sunday–Thursday (Israel time) */
  function nextCheck(){
    const parts=d=>Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jerusalem',hour:'numeric',minute:'numeric',weekday:'short',year:'numeric',month:'2-digit',day:'2-digit',hourCycle:'h23'}).formatToParts(d).map(x=>[x.type,x.value]));
    const now=new Date(), p0=parts(now), day0=p0.year+p0.month+p0.day, tom=parts(new Date(now.getTime()+864e5)), day1=tom.year+tom.month+tom.day;
    const DN={Sun:'ביום ראשון',Mon:'ביום שני',Tue:'ביום שלישי',Wed:'ביום רביעי',Thu:'ביום חמישי'};
    for(let i=0;i<24*8;i++){ const p=parts(new Date(now.getTime()+i*36e5)), hr=+p.hour;
      if(!DN[p.weekday]||hr<8||hr>19) continue; if(i===0&&+p.minute>=12) continue;
      const d=p.year+p.month+p.day, at=`${String(hr).padStart(2,'0')}:12`;
      return d===day0?`היום ב־${at}`:d===day1?`מחר ב־${at}`:`${DN[p.weekday]} ב־${at}`; }
    return 'בבדיקה הבאה';
  }
  const norm=s=>String(s||'').replace(/["'״׳\-.,()]/g,'').replace(/\s+/g,' ').trim();
  /* ---- the team: one corner per worker ---- */
  const WORKERS=[
    {id:'mail',name:'מאיה',role:'אחראית המיילים מקצה לקצה: פותחת כל מייל וכל קובץ, מנתחת לעומק, מכינה טיוטות תשובה וחבילות הידוק.',color:'#3f6fb5'},
    {id:'files',name:'איתי',role:'בדיקת קבצים ומעבדת הזיהוי: בודק מסמכים ומלמד את מהדק לזהות אותם.',color:'#c0576a'},
    {id:'reports',name:'דנה',role:'דיווחים: מועדים, מה חסר מכל לקוח, עדכונים מרשות המסים.',color:'#3a9266'},
    {id:'payroll',name:'עומר',role:'חשב שכר: תעריפים, חוקים וחישובי שכר, בדיקת תלושים ושעות.',color:'#c58b1f'},
    {id:'manager',name:'נועם',role:'מנהל המשרד: מסדר את היום שלך ומחלק עבודה לצוות.',color:'#2c3a57'}];
  const WHO_KEY='mahdek.lab.who'; let who='files'; try{ who=localStorage.getItem(WHO_KEY)||'files'; }catch(_){}
  let reqs=[], teachQ=[];
  const whoOf=r=>r.to||'files';
  function drawWho(){
    const box=$('lbWho'); box.textContent='';
    WORKERS.forEach(w=>{ const b=el('button'); b.type='button'; b.setAttribute('role','tab'); b.setAttribute('aria-selected',String(w.id===who));
      const av=el('i',null,w.name[0]); av.style.background=w.color; b.appendChild(av); b.appendChild(document.createTextNode(w.name));
      const open=reqs.filter(r=>whoOf(r)===w.id&&r.status!=='done').length; if(open) b.appendChild(el('b',null,`(${open})`));
      b.onclick=()=>{ who=w.id; try{ localStorage.setItem(WHO_KEY,who); }catch(_){} drawWho(); drawCorner(); }; box.appendChild(b); });
  }
  function drawCorner(){
    const w=WORKERS.find(x=>x.id===who)||WORKERS[1], c=$('lbCorner'); c.textContent='';
    c.appendChild(el('p','role',w.role));
    const ta=el('textarea'); ta.rows=2; ta.placeholder=`מה לבקש מ${w.name}?`; ta.setAttribute('aria-label',`בקשה ל${w.name}`); c.appendChild(ta);
    const row=el('div','lb-row'), b=el('button','hm-link pri',`שליחה ל${w.name}`); b.type='button'; row.appendChild(b); row.appendChild(el('span','hm-hint',server?'עונה מיד':`${w.name} תענה/יענה ${nextCheck()}`)); c.appendChild(row);
    b.onclick=()=>sendReq(w,ta,b);
    const mine=reqs.filter(r=>whoOf(r)===w.id).slice().reverse().slice(0,6);
    if(mine.length){ const ul=el('ul','lb-list'); mine.forEach(r=>{ const li=el('li'); li.appendChild(document.createTextNode(r.text));
      li.appendChild(el('small',null,(r.status==='done'?'✓ ':'⏳ ')+fmt(new Date(r.at),{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'})+(r.status==='done'?'':' · מחכה לבדיקה')));
      if(r.result) li.appendChild(el('span','ans',`${w.name}: ${r.result}`)); ul.appendChild(li); }); c.appendChild(ul); }
  }
  /* instant answer through the office server (cheap model), with the worker's own data as context */
  const israelDay=(d)=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem'}).format(d||new Date());
  const CTX={payroll:['team/payroll.json','agents/payroll.json','team/clients.json'],mail:['agents/mail.json','@analysis','@actions','team/clients.json'],files:['agents/files.json','agents/lab.json','team/lab.json','@analysis'],prep:['agents/mail.json','@actions','@analysis'],reports:['agents/reports.json','team/clients.json','team/ledger.json'],manager:['agent/brief.json','team/board.json','agents/mail.json','agents/prep.json','agents/reports.json']};
  async function contextFor(id){
    const M=window.__mhMail, out=[]; let left=56000;
    const add=(name,obj)=>{ if(!obj||left<=0) return; const s=JSON.stringify(obj).slice(0,Math.min(16000,left)); left-=s.length; out.push(`### ${name}\n${s}`); };
    const dayFile=async kind=>{ for(let i=0;i<4;i++){ const d=israelDay(new Date(Date.now()-i*864e5)); const j=await M.get(`days/${d}/${kind}.json`,true).catch(()=>null); if(j) return [d,j]; } return [null,null]; };
    for(const p of CTX[id]||CTX.files){
      if(p[0]==='@'){ const [d,j]=await dayFile(p.slice(1)); add(`days/${d}/${p.slice(1)}.json`,j); }
      else add(p,await M.get(p,true).catch(()=>null)); }
    if(id==='reports'){ try{ const r=await fetch('data/rates.json',{cache:'no-store'}); const j=r.ok?await r.json():null; if(j) add('מועדי דיווח',j.deadlines); }catch(_){} }
    add('בקשות קודמות',reqs.filter(r=>whoOf(r)===id).slice(-6).map(r=>({text:r.text,result:r.result})));
    return out.join('\n\n');
  }
  async function askNow(w,text){
    const url=await serverUrl(); if(!url) return null;
    try{ const ctx=await contextFor(w.id);
      const r=await fetch(url+'/ask',{method:'POST',headers:{Authorization:'Bearer '+tok(),'Content-Type':'application/json'},body:JSON.stringify({to:w.id,text,context:ctx,day:israelDay()})});
      const j=await r.json().catch(()=>({})); return r.ok&&j.answer?j.answer:null; }
    catch(_){ return null; }
  }
  async function sendReq(w,ta,b){
    const v=ta.value.trim(); if(!v||needKey()) return; b.disabled=true;
    try{ const r={id:'r-'+Date.now(),at:new Date().toISOString(),to:w.id,text:v.slice(0,2000),status:'open',result:''};
      reqs.push(r); ta.value=''; drawCorner();
      status(`${w.name} עונה…`);
      const ans=await askNow(w,r.text);
      if(ans){ r.result=ans; r.quick=true; if(!/להמשך בריצה המלאה/.test(ans)) r.status='done'; }
      await updateJson('lab/requests.json',d=>{ d=d&&Array.isArray(d.items)?d:{app:'mahdek',kind:'lab-requests',v:1,items:[]}; d.items.push(r); d.items=d.items.slice(-120); return d; },`מעבדה: בקשה ל${w.name}`);
      drawWho(); drawCorner();
      status(ans?(r.status==='done'?`${w.name} ענה/תה.`:`${w.name} ענה/תה, והמשך העבודה ייעשה ${nextCheck()}.`):`הבקשה נשלחה ל${w.name}. התשובה תופיע כאן ${nextCheck()}.`); }
    catch(e){ fail(e,'לשלוח את הבקשה'); }
    b.disabled=false;
  }

  /* ---- documents: check and teach ---- */
  let items=[];
  const TYPES=['','חשבונית מס','חשבונית מס קבלה','קבלה','חשבונית זיכוי','חשבון עסקה','דרישת תשלום','אחר'];
  function guessOf(det){ const D=window.__mh2; if(!det) return {label:'',sup:'',how:'',by:''}; const o=D.labelBatch([det])[0]; return {label:o.label,sup:o.res&&o.res.name||'',how:o.res&&o.res.how||'',by:o.res&&o.res.by||''}; }
  function addFiles(list){
    [...list].forEach(f=>{ if(!/\.pdf$/i.test(f.name)&&!/^image\//.test(f.type)) return; if(items.length>=25) return;
      const it={f,kind:/^image\//.test(f.type)?'image':'pdf',det:null,guess:null,busy:true}; items.push(it);
      const D=window.__mh2; if(D&&D.detect){ D.detect(f,it.kind).then(r=>{ it.busy=false; it.det=r; it.guess=guessOf(r); draw(); }).catch(()=>{ it.busy=false; it.guess={label:''}; draw(); }); } else it.busy=false; });
    draw(); $('lbDocsAcc').open=true;
  }
  function draw(){
    const ol=$('lbFiles'); ol.textContent=''; $('lbFileAct').hidden=!items.length; $('lbDocsN').textContent=items.length||'';
    items.forEach((it,i)=>{ const li=el('li','lb-f'); li.appendChild(el('div','nm',it.f.name));
      const gs=el('div','gs'); gs.appendChild(document.createTextNode('מהדק זיהה: ')); gs.appendChild(el('b',null,it.busy?'מזהה…':(it.guess&&it.guess.label)||'לא זוהה'));
      if(it.guess&&it.guess.by) gs.appendChild(document.createTextNode(` (לפי ${it.guess.by})`)); li.appendChild(gs);
      if(it.taught) li.appendChild(el('div','gs','✓ לימדת: '+it.taught));
      if(it.claude){ const cl=el('div','gs'); if(it.claude.busy) cl.textContent='Claude בודק…'; else if(it.claude.err) cl.textContent='Claude: '+it.claude.err; else { const c=it.claude.res; cl.appendChild(document.createTextNode('Claude קרא: ')); cl.appendChild(el('b',null,[c.supplier,c.type,c.number4].filter(Boolean).join(' · ')||'לא הצליח לקרוא')); } li.appendChild(cl); }
      const act=el('div','act'), t=el('button','hm-link'+(it.guess&&it.guess.sup?'':' pri'),'ללמד'); t.type='button'; t.disabled=it.busy; t.onclick=()=>openTeach({file:it.f,kind:it.kind,det:it.det,guess:it.guess,doc:it}); act.appendChild(t); li.appendChild(act);
      ol.appendChild(li); });
  }
  async function uploadFile(f,set){
    const safe=f.name.replace(/[\\/:*?"<>|#%]/g,'-'), path=`lab/${set}/files/${safe}`;
    const ex=await getJson(path).catch(()=>({sha:null})); if(!ex.sha) await put(path,await b64file(f),'מעבדה: מסמך'); return path;
  }
  async function sendDocs(){
    if(needKey()||!items.length) return; const b=$('lbSend'); b.disabled=true; status(`שולח ${items.length} קבצים לאיתי…`);
    const set='set-'+today(); const sent=[];
    try{ for(const it of items){ const p=await uploadFile(it.f,set); sent.push({p,it}); status(`נשלחו ${sent.length} מתוך ${items.length}…`); }
      await updateJson(`lab/${set}/labels.json`,d=>{ d=d&&Array.isArray(d.items)?d:{app:'mahdek',kind:'lab-set',v:1,note:'מסמכים שפואד העלה במסך המעבדה',items:[]};
        sent.forEach(({p,it})=>{ const file=p.replace(`lab/${set}/`,''); d.items=d.items.filter(x=>x.file!==file); d.items.push({file,by:'fouad',at:new Date().toISOString(),mahdek:it.guess&&it.guess.label||'',label:null,taught:it.taught||null,claude:it.claude&&it.claude.res||null}); });
        return d; },'מעבדה: תוויות');
      status(`נשלחו ${sent.length} קבצים. איתי יבדוק אותם ${nextCheck()}.`); }
    catch(e){ fail(e,'לשלוח את הקבצים'); }
    b.disabled=false;
  }

  /* ---- teach Mahdek, with the document open in front of you ---- */
  let teachCtx=null;
  const splitList=s=>String(s||'').split(/[,\n;]+/).map(x=>x.trim()).filter(Boolean);
  async function openTeach(ctx){
    teachCtx=ctx; const box=$('lbTeach'); box.hidden=false; box.textContent='';
    box.appendChild(el('h3',null,'ללמד את מהדק: '+(ctx.file?ctx.file.name:'')));
    if(ctx.question) box.appendChild(el('p','hm-hint','איתי: '+ctx.question));
    const g=el('div','lb-tg'), prev=el('div','lb-prev'), form=el('div','lb-form'); g.appendChild(prev); g.appendChild(form); box.appendChild(g);
    prev.appendChild(el('p','hm-empty','פותח את המסמך…'));
    const D=window.__mh2;
    let canvas=null; try{ canvas=ctx.kind==='image'?await D.imageCanvas(ctx.file):await D.pdfCanvas(ctx.file); prev.textContent=''; prev.appendChild(canvas); }catch(e){ prev.textContent=''; prev.appendChild(el('p','hm-empty','לא הצלחתי לפתוח את המסמך כאן.')); }
    ctx.canvas=canvas;
    const ev=ctx.det&&ctx.det.ev||{ids:[],phones:[],emails:[],domains:[]};
    const ids=ev.ids.filter(x=>!x.recip&&!x.cust).map(x=>x.id), phones=ev.phones||[], emails=ev.emails||[], domains=(ev.domains||[]).filter(d=>!emails.some(e=>e.includes(d)));
    const field=(label,val,ph)=>{ const l=el('label'); l.appendChild(document.createTextNode(label)); const i=el('input'); i.value=val||''; if(ph) i.placeholder=ph; l.appendChild(i); form.appendChild(l); return i; };
    form.appendChild(el('p','hm-hint',`מהדק זיהה: ${ctx.guess&&ctx.guess.label||'לא זוהה'}`));
    const fName=field('שם הספק (כמו שאתה רוצה לראות אותו)',ctx.guess&&ctx.guess.sup||'','חובה');
    form.appendChild(el('p','hm-hint','לפי מה לזהות אותו? כל מה שתמלא כאן מהדק יבדוק בכל מסמך:'));
    if(ids.length+phones.length+emails.length+domains.length){ const s=el('div','lb-seen'); form.appendChild(el('span','hm-hint','מה מהדק מצא במסמך (לחיצה מוסיפה):'));
      const add=(inp,v)=>{ const cur=splitList(inp.value); if(!cur.includes(v)){ cur.push(v); inp.value=cur.join(', '); } };
      ids.forEach(v=>{ const b=el('button',null,v); b.type='button'; b.onclick=()=>{ fId.value=v; }; s.appendChild(b); });
      phones.forEach(v=>{ const b=el('button',null,v); b.type='button'; b.onclick=()=>add(fPh,v); s.appendChild(b); });
      emails.concat(domains).forEach(v=>{ const b=el('button',null,v); b.type='button'; b.onclick=()=>add(fMail,v); s.appendChild(b); });
      form.appendChild(s); }
    const fId=field('ע.מ / ח.פ של הספק',ids[0]||'','9 ספרות'); fId.inputMode='numeric';
    const fPh=field('טלפונים של הספק',phones.join(', '),'מופרדים בפסיק');
    const fMail=field('מייל או אתר',emails.concat(domains).join(', '),'למשל office@peerpharm.com');
    const fKey=field('מילים שמופיעות רק אצלו','','למשל: גידול כבשים, אלמסררה');
    const lg=el('label','ck'), cb=el('input'); cb.type='checkbox'; cb.checked=!!canvas; cb.disabled=!canvas; lg.appendChild(cb); lg.appendChild(document.createTextNode('לזכור את הלוגו ואת מבנה הדף')); form.appendChild(lg);
    const lr=el('label'); lr.appendChild(document.createTextNode('איך לזהות אותו, במילים שלך')); const fRule=el('textarea'); fRule.rows=2; fRule.placeholder='למשל: השם באנגלית מעל "עוסק מורשה". הלקוח כתוב למעלה, לא הספק.'; lr.appendChild(fRule); form.appendChild(lr);
    const r2=el('div','lb-in'); const fType=el('select'); TYPES.forEach(v=>{ const o=el('option',null,v||'סוג המסמך'); o.value=v; fType.appendChild(o); }); fType.value=(ctx.det&&ctx.det.type)||''; const fNum=el('input'); fNum.placeholder='4 ספרות אחרונות'; fNum.inputMode='numeric'; fNum.maxLength=4; fNum.value=ctx.det&&ctx.det.num?String(ctx.det.num).slice(-4):''; r2.appendChild(fType); r2.appendChild(fNum); form.appendChild(r2);
    const row=el('div','lb-row'), save=el('button','hm-link pri','שמירה ולימוד'), cancel=el('button','hm-link','סגירה'); save.type='button'; cancel.type='button'; row.appendChild(save); row.appendChild(cancel); form.appendChild(row);
    const out=el('p','hm-hint'); form.appendChild(out);
    cancel.onclick=()=>{ box.hidden=true; teachCtx=null; };
    save.onclick=async()=>{
      const name=fName.value.trim(); if(!name){ fName.focus(); out.textContent='צריך לכתוב את שם הספק.'; return; }
      const idv=fId.value.replace(/\D/g,''); const mails=splitList(fMail.value);
      const lesson={name,id:idv.length===9?idv:'',phones:splitList(fPh.value).map(p=>p.replace(/\D/g,'')).filter(p=>p.length>=9),emails:mails.filter(x=>x.includes('@')).map(x=>x.toLowerCase()),domains:mails.filter(x=>!x.includes('@')).map(x=>x.toLowerCase()),keywords:splitList(fKey.value),logos:cb.checked&&canvas?[D.logoHash(canvas)]:[],layouts:cb.checked&&canvas?[D.layoutHash(canvas)]:[],rule:fRule.value.trim(),type:fType.value,number4:fNum.value.replace(/\D/g,''),at:new Date().toISOString(),by:'fouad'};
      D.addLesson(lesson);
      const by=[lesson.id&&'ח.פ',lesson.phones.length&&'טלפון',(lesson.emails.length||lesson.domains.length)&&'מייל/אתר',lesson.keywords.length&&'מילים',lesson.logos.length&&'לוגו ומבנה הדף'].filter(Boolean).join(', ');
      let now='';
      if(ctx.det){ if(lesson.logos.length){ ctx.det.ev.logo=lesson.logos[0]; ctx.det.ev.layout=lesson.layouts[0]; } const g=guessOf(ctx.det); now=g.label; if(ctx.doc){ ctx.doc.guess=g; ctx.doc.taught=`${name} (לפי ${by||'השם'})`; draw(); } }
      out.textContent=`מהדק למד את ${name}${by?` לפי ${by}`:''}. ${now?'עכשיו הוא מזהה: '+now+'.':''}`;
      save.disabled=true;
      if(tok()){ try{
        const path=ctx.path||await uploadFile(ctx.file,'set-'+today());
        await updateJson('lab/teach.json',d=>{ d=d&&Array.isArray(d.items)?d:{app:'mahdek',kind:'lab-teach',v:1,items:[]};
          const ex=ctx.q&&d.items.find(x=>x.id===ctx.q.id);
          if(ex){ ex.status='taught'; ex.lesson=lesson; ex.taughtAt=lesson.at; } else d.items.push({id:'t-'+Date.now(),file:path,from:'fouad',status:'taught',mahdek:ctx.guess&&ctx.guess.label||'',lesson,at:lesson.at});
          d.items=d.items.slice(-200); return d; },'מעבדה: פואד לימד ספק');
        out.textContent+=` איתי יבדוק את השיעור ויכניס אותו לספר הספקים של כל הצוות ${nextCheck()}.`;
        teachQ=teachQ.filter(x=>!ctx.q||x.id!==ctx.q.id); drawNeed(); drawKnow();
      }catch(e){ fail(e,'לשלוח את השיעור לאיתי'); out.textContent+=' (נשמר במחשב הזה בלבד.)'; } }
    };
    box.scrollIntoView({block:'start',behavior:'smooth'});
  }

  /* ---- documents Itai could not identify: he opens them in front of you ---- */
  function drawNeed(){
    const w=teachQ.filter(x=>x.status==='waiting'); $('lbNeed').hidden=!w.length; $('lbNeedN').textContent=w.length?`${w.length} מסמכים`:'';
    const ul=$('lbNeedList'); ul.textContent='';
    w.slice(0,10).forEach(q=>{ const li=el('li'), r=el('div','rowb'), t=el('div'); t.appendChild(el('b',null,String(q.file||'').split('/').pop())); if(q.question||q.tried) t.appendChild(el('small',null,[q.question,q.tried&&('ניסיתי: '+q.tried)].filter(Boolean).join(' · ')));
      const b=el('button','hm-link pri','פתיחה ולימוד'); b.type='button'; b.onclick=()=>openQueued(q,b); r.appendChild(t); r.appendChild(b); li.appendChild(r); ul.appendChild(li); });
  }
  async function openQueued(q,b){
    const M=window.__mhMail; if(!M) return; b.disabled=true; b.textContent='פותח…';
    try{ const blob=await M.get(q.file,false); if(!blob) throw new Error('missing'); const name=String(q.file).split('/').pop();
      const kind=/\.(jpe?g|png|webp|heic)$/i.test(name)?'image':'pdf'; const f=new File([blob],name,{type:kind==='image'?(blob.type||'image/jpeg'):'application/pdf'});
      const det=await Promise.race([window.__mh2.detect(f,kind),new Promise((_,j)=>setTimeout(()=>j(new Error('slow')),40000))]).catch(()=>null); await openTeach({file:f,kind,det,guess:guessOf(det),q,path:q.file,question:q.question}); }
    catch(e){ status('לא הצלחתי לפתוח את המסמך מהמאגר.',true); }
    b.disabled=false; b.textContent='פתיחה ולימוד';
  }

  /* ---- what Mahdek already knows ---- */
  let bookN=0;
  function drawKnow(){
    const D=window.__mh2, L=D&&D.lessons?D.lessons():[], ul=$('lbKnowList'); ul.textContent='';
    $('lbKnowN').textContent=(bookN+L.length)||'';
    $('lbKnowTxt').textContent=`בספר הספקים של הצוות: ${bookN} ספקים. מה שלימדת במחשב הזה: ${L.length}. מהדק בודק בכל מסמך: ע.מ/ח.פ, מייל, אתר, טלפון, מילים ייחודיות ולוגו.`;
    L.slice().reverse().slice(0,12).forEach(s=>{ const li=el('li'); li.appendChild(el('b',null,s.name)); li.appendChild(el('small',null,[s.id&&('ח.פ '+s.id),s.phones&&s.phones.length&&('טלפון '+s.phones.join(', ')),(s.emails||[]).concat(s.domains||[]).join(', '),s.keywords&&s.keywords.length&&('מילים: '+s.keywords.join(', ')),s.logos&&s.logos.length&&'לוגו',s.rule].filter(Boolean).join(' · '))); ul.appendChild(li); });
  }
  async function sendCorr(){
    if(needKey()) return; const D=window.__mh2, L=D.learned?D.learned():{ids:{},domains:{}}, les=D.lessons?D.lessons():[]; const b=$('lbCorrSend'); b.disabled=true;
    try{ await updateJson('lab/corrections.json',d=>{ d=d&&d.kind==='lab-corrections'?d:{app:'mahdek',kind:'lab-corrections',v:1,ids:{},domains:{}}; Object.assign(d.ids,L.ids||{}); Object.assign(d.domains,L.domains||{}); d.lessons=les; d.at=new Date().toISOString(); d.status='open'; return d; },'מעבדה: מה שפואד לימד במחשב שלו');
      status(`נשלח לאיתי. אחרי בדיקה זה ייכנס לספר הספקים של כל הצוות ${nextCheck()}.`); }
    catch(e){ fail(e,'לשלוח'); }
    b.disabled=false;
  }

  /* ---- instant check with Claude, through Mahdek's own server ---- */
  let server=null;
  async function serverUrl(){ if(server!==null) return server; try{ const r=await fetch('data/server.json',{cache:'no-store'}); const j=r.ok?await r.json():null; server=j&&/^https:\/\/[a-z0-9.-]+\.workers\.dev$/.test(j.url)?j.url:''; }catch(_){ server=''; } return server; }
  async function pageImage(it){
    let src;
    if(it.kind==='pdf'){ await window.__mhNeed('pdfjs'); const pdf=await window.pdfjsLib.getDocument({data:new Uint8Array(await it.f.arrayBuffer())}).promise; const pg=await pdf.getPage(1);
      const v0=pg.getViewport({scale:1}), sc=Math.min(2.2,1700/Math.max(v0.width,v0.height)), v=pg.getViewport({scale:sc}); src=document.createElement('canvas'); src.width=Math.round(v.width); src.height=Math.round(v.height);
      const cx=src.getContext('2d'); cx.fillStyle='#fff'; cx.fillRect(0,0,src.width,src.height); await pg.render({canvasContext:cx,viewport:v}).promise; }
    else { const bmp=await createImageBitmap(it.f); const sc=Math.min(1,1800/Math.max(bmp.width,bmp.height)); src=document.createElement('canvas'); src.width=Math.round(bmp.width*sc); src.height=Math.round(bmp.height*sc); const cx=src.getContext('2d'); cx.fillStyle='#fff'; cx.fillRect(0,0,src.width,src.height); cx.drawImage(bmp,0,0,src.width,src.height); }
    return src.toDataURL('image/jpeg',0.85).split(',')[1];
  }
  const ERR={auth:'השרת לא אישר את המפתח של המחשב הזה.',no_key:'לשרת עוד אין מפתח של Claude.',too_big:'הקובץ גדול מדי.',type:'סוג הקובץ לא נתמך.'};
  async function askClaude(it){
    const url=await serverUrl(); if(!url) return;
    it.claude={busy:true}; draw();
    try{ const b64=await pageImage(it);
      const r=await fetch(url+'/check',{method:'POST',headers:{Authorization:'Bearer '+tok(),'X-Mime':'image/jpeg','Content-Type':'text/plain'},body:b64});
      const j=await r.json().catch(()=>({}));
      if(!r.ok||!j.result){ it.claude={err:ERR[j.error]||(j.error==='claude'?'Claude לא ענה'+(j.status?` (${j.status})`:'')+'. אולי נגמר הקרדיט בחשבון ה־API.':'לא הצלחתי לבדוק את הקובץ.')}; }
      else { const c=j.result; it.claude={res:c}; }
    }catch(e){ it.claude={err:'השרת לא זמין כרגע.'}; }
    draw();
  }
  async function claudeAll(){ const b=$('lbClaude'); b.disabled=true; for(const it of items) if(!it.claude||it.claude.err) await askClaude(it); b.disabled=false;
    const n=items.filter(x=>x.claude&&x.claude.res).length; if(n) status(`Claude בדק ${n} קבצים. אם מהדק טעה, אפשר ללמד אותו לפי מה ש־Claude קרא.`); }
  serverUrl().then(u=>{ $('lbClaude').hidden=!u; drawCorner(); });

  /* ---- results ---- */
  async function approve(branch,btn){
    if(needKey()) return; btn.disabled=true;
    try{ await updateJson('lab/approvals.json',d=>{ d=d&&Array.isArray(d.items)?d:{app:'mahdek',kind:'lab-approvals',v:1,items:[]}; if(!d.items.some(x=>x.branch===branch)) d.items.push({branch,at:new Date().toISOString(),status:'approved'}); return d; },'מעבדה: אישור שיפור');
      btn.textContent='אושר ✓'; status(`אישרת. איתי יבדוק שוב ${nextCheck()}, יכניס את השיפור למהדק ויוודא שהגרסה החדשה עובדת.`); }
    catch(e){ btn.disabled=false; fail(e,'לשמור את האישור'); }
  }
  const pct=a=>Array.isArray(a)&&a[1]?Math.round(a[0]/a[1]*100)+'%':'–';
  function drawRes(rep,appr){
    const box=$('lbResBody'); if(!rep) return; box.textContent='';
    $('lbResAt').textContent=rep.at?'עודכן '+fmt(new Date(rep.at),{weekday:'short',day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'}):'';
    const v=rep.version; if(v&&v.app){ const ok=!v.regression; box.appendChild(el('p','lb-ver '+(ok?'ok':'bad'),(ok?'✓ ':'✗ ')+(v.note||`גרסה ${v.app} נבדקה`))); }
    const fs=(rep.sets||[]).find(s=>s.set==='set-2026-11-16'), sc=el('div','lb-score');
    const add=(k,val)=>{ const s=el('span'); s.appendChild(document.createTextNode(k+' ')); s.appendChild(el('b',null,val)); sc.appendChild(s); };
    if(fs){ add('ספק נכון',pct(fs.supplier)); add('מספר נכון',pct(fs.number)); if(fs.type) add('סוג נכון',pct(fs.type)); }
    if(rep.daily&&rep.daily.files) add('מסמכי מייל',pct(rep.daily.supplier));
    if(sc.childNodes.length){ box.appendChild(el('p','hm-hint','35 המסמכים הקבועים מ־16.11 (ההתחלה: 29 מתוך 35, ‏83%):')); box.appendChild(sc); }
    const p=rep.proposal; if(p&&p.branch){ const d=el('div','lb-prop'); d.appendChild(el('b',null,'שיפור שנבדק ומחכה לאישור שלך'));
      d.appendChild(el('span',null,p.what||'')); if(p.before&&p.after) d.appendChild(el('small',null,`לפני: ${JSON.stringify(p.before).replace(/[{}"]/g,'')} · אחרי: ${JSON.stringify(p.after).replace(/[{}"]/g,'')}`));
      const done=(appr||[]).some(x=>x.branch===p.branch); const bt=el('button','hm-link pri',done?'אושר ✓':'מאשר להכניס למהדק'); bt.type='button'; bt.disabled=done; bt.onclick=()=>approve(p.branch,bt); d.appendChild(bt); box.appendChild(d); }
    const rec=Array.isArray(rep.recent)?rep.recent:[];
    [...new Set(rec.map(x=>x.set))].slice(0,3).forEach(sn=>{ const rows=rec.filter(x=>x.set===sn), ok=rows.filter(x=>x.ok).length; const d=el('details');
      d.appendChild(el('summary',null,`המסמכים מ־${String(sn).replace('set-','').split('-').reverse().join('.')}: מהדק זיהה ${ok} מתוך ${rows.length}`));
      const ul=el('ul','lb-list'); rows.forEach(x=>{ const li=el('li'); li.appendChild(el('b',null,(x.ok?'✓ ':'✗ ')+(x.file||''))); li.appendChild(el('small',null,`נכון: ${x.truth||''} · מהדק: ${x.mahdek||'–'}`+(x.book&&x.book!==x.mahdek?` · עם ספר הספקים: ${x.book}`:'')+(x.why?` · ${x.why}`:''))); ul.appendChild(li); }); d.appendChild(ul); box.appendChild(d); });
    const cz=rep.causes||[]; if(cz.length){ const d=el('details'); d.appendChild(el('summary',null,'למה מהדק טועה')); const ul=el('ul','lb-list'); cz.forEach(c=>{ const li=el('li'); li.appendChild(document.createTextNode(`${c.cause} (${c.count})`)); ul.appendChild(li); }); d.appendChild(ul); box.appendChild(d); }
    const rs=rep.research||[]; if(rs.length){ const d=el('details'); d.appendChild(el('summary',null,'מה איתי למד מאחרים')); const ul=el('ul','lb-list'); rs.forEach(r=>{ const li=el('li'); li.appendChild(el('b',null,r.title||'')); li.appendChild(el('small',null,[r.how,r.fit,r.source].filter(Boolean).join(' · '))); ul.appendChild(li); }); d.appendChild(ul); box.appendChild(d); }
  }
  let loadedAt=0;
  async function load(force){
    const M=window.__mhMail; drawWho(); drawCorner(); drawKnow();
    if(!M||!M.hasToken()){ const b=$('lbResBody'); b.textContent=''; b.appendChild(el('p','hm-empty','כדי לראות תשובות צריך לחבר את המאגר הפרטי במסך "תיבת דואר".')); return; }
    if(!force&&Date.now()-loadedAt<60000) return; loadedAt=Date.now();
    try{ const [rep,rq,ap,tq,bk]=await Promise.all(['team/lab.json','lab/requests.json','lab/approvals.json','lab/teach.json','team/suppliers.json'].map(p=>M.get(p,true).catch(()=>null)));
      if(rq&&Array.isArray(rq.items)) reqs=rq.items;
      if(tq&&Array.isArray(tq.items)) teachQ=tq.items;
      if(bk&&Array.isArray(bk.suppliers)) bookN=bk.suppliers.length;
      if(rep&&rep.kind==='ocr-lab') drawRes(rep,ap&&ap.items);
    }catch(_){}
    drawWho(); drawCorner(); drawNeed(); drawKnow();
    $('lbSub').textContent=`נותנים עבודה לעובד, והוא עונה בבדיקה הקרובה (${nextCheck()}). מסמך שמהדק לא מזהה מלמדים במקום.`;
  }

  /* wiring */
  const drop=$('lbDrop');
  $('lbFile').addEventListener('change',e=>{ addFiles(e.target.files); e.target.value=''; });
  ['dragenter','dragover'].forEach(t=>drop.addEventListener(t,e=>{ e.preventDefault(); drop.classList.add('drag'); }));
  ['dragleave','drop'].forEach(t=>drop.addEventListener(t,e=>{ e.preventDefault(); drop.classList.remove('drag'); }));
  drop.addEventListener('drop',e=>addFiles(e.dataTransfer.files));
  $('lbSend').addEventListener('click',sendDocs);
  $('lbClear').addEventListener('click',()=>{ items=[]; draw(); status(''); });
  $('lbClaude').addEventListener('click',claudeAll);
  $('lbCorrSend').addEventListener('click',sendCorr);
  window.addEventListener('hashchange',()=>{ if(location.hash==='#lab') load(false); });
  window.addEventListener('mh:mail',()=>{ if(!$('s-lab').hidden) load(false); });
  setInterval(()=>{ if(!document.hidden&&!$('s-lab').hidden) load(true); },120000);
  drawWho(); drawCorner();
  if(location.hash==='#lab') setTimeout(()=>load(true),1500);
  window.__mhLab={load};
})();
