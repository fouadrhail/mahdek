(function(){
  /* Email analysis: Claude writes it each morning to a PRIVATE repo (days/<day>/analysis.json + files). Mahdek reads it with the owner's token, kept only in this browser; a copy is cached in IndexedDB. */
  const $=id=>document.getElementById(id);
  const DONE_KEY='mahdek.mail.done.v1';
  let db=null, days=[], cur=null, all=[], openId=null, urls=[], lastSync=0, syncing=false;
  const dayOf=new WeakMap();
  const REPO='fouadrhail/mahdek-mail', TOK='mahdek.mail.token';
  const tok=()=>{ try{ return localStorage.getItem(TOK)||''; }catch(_){ return ''; } };
  const el=(tag,cls,txt)=>{ const e=document.createElement(tag); if(cls) e.className=cls; if(txt!=null) e.textContent=txt; return e; };
  const ICON={
    merge:'<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9V4h12v5"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v6H7z"/></svg>',
    back:'<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>'
  };

  /* storage */
  function openDb(){ return new Promise((res,rej)=>{ try{ const r=indexedDB.open('mahdek-mail',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('days',{keyPath:'day'}); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); }catch(e){ rej(e); } }); }
  function tx(mode,fn){ return new Promise((res,rej)=>{ const t=db.transaction('days',mode), s=t.objectStore('days'); const r=fn(s); t.oncomplete=()=>res(r&&r.result); t.onerror=()=>rej(t.error); }); }
  const getAll=()=>tx('readonly',s=>s.getAll());
  const put=rec=>tx('readwrite',s=>s.put(rec));
  const clearAll=()=>tx('readwrite',s=>s.clear());
  function doneSet(){ try{ return new Set(JSON.parse(localStorage.getItem(DONE_KEY)||'[]')); }catch(_){ return new Set(); } }
  function setDone(key,on){ const s=doneSet(); on?s.add(key):s.delete(key); try{ localStorage.setItem(DONE_KEY,JSON.stringify([...s].slice(-2000))); }catch(_){} }

  function status(msg,bad){ const s=$('mlStatus'); s.hidden=!msg; s.textContent=msg||''; s.classList.toggle('bad',!!bad); }
  const fmtDay=d=>{ const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(d||''); return m?`${+m[3]}.${+m[2]}.${m[1]}`:(d||''); };
  const short=d=>{ const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(d||''); return m?`${+m[3]}.${+m[2]}`:(d||''); };
  const safeUrl=u=>typeof u==='string'&&/^https:\/\/mail\.google\.com\//.test(u)?u:null;

  /* rich text: a string, or a list of strings / [text,"flag"|"ok"] pieces */
  function rich(v){ const f=document.createDocumentFragment();
    (Array.isArray(v)&&!(v.length===2&&typeof v[1]==='string'&&(v[1]==='flag'||v[1]==='ok')&&typeof v[0]==='string')?v:[v]).forEach(p=>{
      if(Array.isArray(p)){ f.appendChild(el('span',p[1]==='flag'?'t-flag':p[1]==='ok'?'t-ok':'',String(p[0]??''))); }
      else f.appendChild(document.createTextNode(String(p??''))); });
    return f; }
  const hasFlag=v=>JSON.stringify(v||'').includes('"flag"');
  function flagCount(m){ let n=0; (m.facts||[]).forEach(f=>{ if(hasFlag(f[1])) n++; });
    (m.tables||[]).forEach(t=>(t.rows||[]).forEach(r=>{ if(!Array.isArray(r)&&r.bad) n++; })); return n; }

  /* A classic key (ghp_…) opens every repository of the account; a fine-grained one (github_pat_…) only the ones chosen for it */
  function tokNote(){ const n=$('mlTokNote'); if(!n) return; const t=tok(); const classic=/^(ghp|gho|ghu)_/.test(t);
    n.hidden=!classic; n.textContent=classic?'המפתח המחובר הוא מפתח קלאסי (ghp_), והוא פותח את כל המאגרים בחשבון ה־GitHub, לא רק את mahdek-mail. מומלץ ליצור מפתח Fine-grained רק למאגר mahdek-mail, עם תאריך תפוגה, לנתק את המחשב הזה ולחבר אותו עם המפתח החדש.':''; }
  /* private repo */
  async function gh(path,json){
    const r=await fetch(`https://api.github.com/repos/${REPO}/contents/${path.split('/').map(encodeURIComponent).join('/')}`,
      {headers:{Authorization:'Bearer '+tok(),Accept:'application/vnd.github.raw','X-GitHub-Api-Version':'2022-11-28'},cache:'no-store'});
    if(r.status===404) return null;
    if(r.status===401){ const e=new Error('auth'); e.auth=1; throw e; }
    if(!r.ok) throw new Error('http '+r.status);
    return json?r.json():r.blob();
  }
  const hhmm=t=>new Date(t).toLocaleTimeString('he-IL',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Jerusalem'});
  async function sync(){
    if(!tok()||syncing||!db) return; syncing=true; $('mlSync').hidden=false; $('mlSync').textContent='מתעדכן…';
    try{
      const idx=await gh('days/index.json',true);
      lastSync=Date.now();
      if(!idx){ status(days.length?'':'המאגר מחובר. הניתוח הראשון יופיע כאן אחרי הריצה של הבוקר.'); }
      else{
        const have=new Map((await getAll()).map(d=>[d.day,d])); let newest=null;
        for(const d of (idx.days||[]).slice().sort((x,y)=>y.day.localeCompare(x.day)).slice(0,30)){
          if(!/^\d{4}-\d{2}-\d{2}$/.test(d.day||'')) continue;
          const h=have.get(d.day); if(h&&h.updated===d.updated) continue;
          const a=await gh(`days/${d.day}/analysis.json`,true); if(!a||!Array.isArray(a.mails)) continue;
          await put({day:d.day,range:a.range||'',mailbox:a.mailbox||'',mails:a.mails,files:{},updated:d.updated||'',loaded:Date.now()});
          if(!newest||d.day>newest) newest=d.day;
        }
        try{ const recs=(await getAll()).sort((x,y)=>y.day.localeCompare(x.day)).slice(0,3);
          for(const r of recs){ const a=await gh(`days/${r.day}/actions.json`,true);
            if(a&&Array.isArray(a.actions)&&(a.at||'')!==(r.actAt||'')){ r.actions=Object.fromEntries(a.actions.filter(x=>x&&x.id).map(x=>[x.id,x])); r.actAt=a.at||''; await put(r); newest=newest||r.day; } }
        }catch(e){ if(e.auth) throw e; }
        if(newest){ await refresh(newest); status(''); } else if(!days.length) await refresh();
      }
      $('mlSync').textContent=`עודכן ${hhmm(lastSync)}`;
    }catch(e){
      console.warn(e);
      if(e.auth){ try{ localStorage.removeItem(TOK); }catch(_){} status('מפתח הגישה לא התקבל או שפג תוקפו. צריך לחבר מחדש.',true); render(); }
      else status(days.length?'אין חיבור כרגע. מוצג הניתוח האחרון שנשמר במחשב.':'לא הצלחתי להתחבר למאגר. כדאי לבדוק את מפתח הגישה ואת החיבור לאינטרנט.',true);
      $('mlSync').textContent=lastSync?`עודכן ${hhmm(lastSync)}`:'';
    }finally{ syncing=false; }
  }
  const mime=n=>/\.pdf$/i.test(n)?'application/pdf':/\.jpe?g$/i.test(n)?'image/jpeg':/\.png$/i.test(n)?'image/png':/\.webp$/i.test(n)?'image/webp':'';
  async function getBlob(x,m){
    const rec=m&&dayOf.get(m); if(!rec||!x.path) return null;
    if(rec.files&&rec.files[x.path]) return rec.files[x.path];
    const b=await gh(`days/${rec.day}/${x.path}`); if(!b) return null;
    const typed=new Blob([b],{type:mime(x.name)||b.type||''});
    rec.files=rec.files||{}; rec.files[x.path]=typed; put(rec).catch(()=>{});
    return typed;
  }

  async function refresh(pick,keep){
    days=(await getAll()).sort((x,y)=>y.day.localeCompare(x.day));
    const sel=$('mlDay'); sel.textContent='';
    days.forEach(d=>{ const o=el('option',null,`ניתוח ${fmtDay(d.day)}${d.range?` (${d.range})`:''}`); o.value=d.day; sel.appendChild(o); });
    sel.hidden=true;
    cur=days.find(d=>d.day===pick)||days[0]||null; if(cur) sel.value=cur.day;
    const seen=new Set(); all=[];
    days.forEach(d=>(d.mails||[]).forEach(m=>{ if(!m||!m.id||seen.has(m.id)) return; seen.add(m.id); dayOf.set(m,d); m.act=(d.actions&&d.actions[m.id])||null; all.push(m); }));
    all.sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||String(b.time||'').localeCompare(String(a.time||'')));
    if(!keep) openId=null; render();
  }

  /* views */
  const wide=()=>window.matchMedia('(min-width:1100px)').matches;
  const todayIso=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem'}).format(new Date());
  const whenOf=m=>{ if(m.date===todayIso()) return m.time||'היום'; const y=new Date(); y.setDate(y.getDate()-1); const yi=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem'}).format(y); return m.date===yi?'אתמול'+(m.time?' '+m.time:''):short(m.date)+(m.time?' '+m.time:''); };
  const initial=m=>[...(m.client||m.sender||'?').replace(/^[^\p{L}\p{N}]+/u,'')][0]||'?';
  const hue=m=>{ let h=0; for(const ch of (m.client||m.id||'')) h=(h*31+ch.charCodeAt(0))%360; return h; };
  const brief=m=>{ if(m.brief) return m.brief; const w=typeof m.want==='string'?m.want:''; const t=w.replace(/\s+/g,' ').trim(); return t.length>110?t.slice(0,107).trimEnd()+'…':t; };
  const ACTL={reply:'לענות','ask-client':'לבקש מהלקוח',print:'להדפסה',report:'לדוח',check:'לבדיקה',wait:'ממתין'};
  const CLIP='<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11.5l-8 8a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7L9.7 17.2a1.7 1.7 0 0 1-2.4-2.4L15 7"/></svg>';
  function render(){ renderInner(); try{ window.dispatchEvent(new Event('mh:mail')); }catch(_){} }
  window.addEventListener('mh:synced',e=>{ if(e.detail&&e.detail.name==='mail-done'){ try{ render(); }catch(_){} } });
  function renderInner(){
    urls.forEach(u=>URL.revokeObjectURL(u)); urls=[];
    tokNote();
    const has=all.length>0, t=!!tok(); $('mlEmpty').hidden=has; $('mlConn').hidden=t; $('mlRefresh').hidden=!t; if(!t) $('mlSync').hidden=true;
    $('mlEmptyH').textContent=t?'עדיין אין מיילים':'חיבור לתיבת הדואר הפרטית';
    $('mlEmptyP').textContent=t?'המאגר מחובר. המיילים של היום יופיעו כאן אוטומטית אחרי הריצה של הבוקר (ראשון–חמישי, 07:06).':'כל בוקר Claude קורא את המיילים ושומר את הסיכום והקבצים במאגר פרטי שרק לך יש גישה אליו. מהדק מציג אותם כאן.';
    $('mlStats').hidden=!has; $('mlBox').hidden=!has; $('mlFoot').hidden=!has;
    if(!has){ $('mlSub').textContent='המיילים של היום, עם סיכום קצר לכל אחד.'; return; }
    const done=doneSet(), order=all.map((m,i)=>({m,i,d:done.has(dayOf.get(m).day+'/'+m.id)}));
    if(!openId&&wide()&&order.length) openId=order[0].m.id;
    if(openId&&!all.some(x=>x.id===openId)) openId=wide()&&order.length?order[0].m.id:null;
    $('mlSub').textContent=[cur&&cur.mailbox,'כל המיילים, החדש למעלה'].filter(Boolean).join(' · ');
    const nFlag=all.reduce((s,m)=>s+(flagCount(m)?1:0),0), nDone=order.filter(x=>x.d).length;
    $('mlStats').textContent=`${all.length} מיילים · ${nFlag} עם נקודות לבדיקה · ${nDone} טופלו`;
    const list=$('mlList'); list.textContent='';
    order.forEach(({m,d})=>{
      const b=el('button','ml-row'+(d?' done':'')+(m.id===openId?' sel':'')); b.type='button'; b.setAttribute('role','listitem');
      const av=el('span','ml-av',initial(m)); av.style.background=`hsl(${hue(m)} 38% 42%)`; b.appendChild(av);
      const rb=el('span','ml-rb'), r1=el('span','ml-r1');
      r1.appendChild(el('span','ml-who',m.client||m.sender||'ללא שם')); r1.appendChild(el('span','ml-when',whenOf(m))); rb.appendChild(r1);
      rb.appendChild(el('span','ml-sj',m.subject||'')); rb.appendChild(el('span','ml-sn',brief(m)));
      const nf=(m.files||[]).length, fl=flagCount(m), al=m.act&&ACTL[m.act.do];
      if(nf||fl||d||al){ const r3=el('span','ml-r3'); if(al&&!d) r3.appendChild(el('span','ac',al)); if(nf){ const f=el('span'); f.innerHTML=CLIP+' '+nf; r3.appendChild(f); } if(fl) r3.appendChild(el('span','fl',`${fl} לבדיקה`)); if(d) r3.appendChild(el('span','t-ok','טופל ✓')); rb.appendChild(r3); }
      b.appendChild(rb);
      b.addEventListener('click',()=>{ openId=m.id; render(); if(!wide()) $('s-mail').scrollIntoView({block:'start'}); });
      list.appendChild(b);
    });
    $('mlBox').classList.toggle('open',!!openId);
    const m=openId&&all.find(x=>x.id===openId);
    if(m) detail(m); else { const v=$('mlView'); v.textContent=''; v.appendChild(el('p','ml-pick','בוחרים מייל מהרשימה')); }
  }

  const isDup=x=>/כפול/.test(x.flag||'');
  async function fileObjs(m,all){ const out=[];
    for(const x of (m.files||[])){ if(!x.path||(!all&&isDup(x))) continue; const b=await getBlob(x,m); if(b) out.push(new File([b],x.name,{type:b.type||mime(x.name)})); }
    return out; }

  function actionCard(m){
    const a=m.act, c=el('div','ml-act'); c.appendChild(el('small',null,'מה לעשות'));
    c.appendChild(el('div','ml-act-t',a.title||ACTL[a.do]||''));
    if(Array.isArray(a.steps)&&a.steps.length){ const ol=el('ol','ml-act-s'); a.steps.slice(0,5).forEach(s=>ol.appendChild(el('li',null,s))); c.appendChild(ol); }
    const row=el('div','ml-act-r'), nf=(m.files||[]).filter(x=>x.path).length;
    if(a.print&&a.print.ready&&nf){ const b=el('button','go'); b.type='button'; b.innerHTML=ICON.merge; b.appendChild(document.createTextNode('הידוק להדפסה')); b.addEventListener('click',()=>toMerge(m,false,true,b)); row.appendChild(b); }
    if(row.childNodes.length) c.appendChild(row);
    if(a.print&&a.print.note) c.appendChild(el('p','ml-act-n',a.print.note));
    if(a.reply&&a.reply.body){ const d=el('details','ml-det'); d.appendChild(el('summary',null,'טיוטת תשובה'+(a.reply.to?' ל־'+a.reply.to:''))); const inn=el('div','inner'); const pre=el('pre','ml-draft',a.reply.body); inn.appendChild(pre);
      const cb=el('button','ml-btn','העתקת הנוסח'); cb.type='button'; cb.addEventListener('click',async()=>{ try{ await navigator.clipboard.writeText(a.reply.body); cb.textContent='הועתק ✓'; }catch(_){ const r=document.createRange(); r.selectNodeContents(pre); const s=getSelection(); s.removeAllRanges(); s.addRange(r); cb.textContent='סמנתי, אפשר להעתיק'; } setTimeout(()=>{ cb.textContent='העתקת הנוסח'; },2500); });
      inn.appendChild(cb); d.appendChild(inn); c.appendChild(d); }
    return c;
  }

  function detail(m){
    const v=$('mlView'); v.textContent='';
    const bar=el('div','ml-tb'), back=el('button','ml-back'); back.type='button'; back.innerHTML=ICON.back; back.appendChild(document.createTextNode('חזרה'));
    back.addEventListener('click',()=>{ openId=null; render(); }); bar.appendChild(back);
    const acts=el('div','ml-acts'); const nf=(m.files||[]).filter(x=>x.path).length;
    if(nf){
      const go=el('button','go'); go.type='button'; go.innerHTML=ICON.merge; go.appendChild(document.createTextNode('הידוק להדפסה'));
      go.title='כל הקבצים של המייל הזה בקובץ PDF אחד'; go.addEventListener('click',()=>toMerge(m,false,true,go)); acts.appendChild(go);
      const mv=el('button','ml-btn','במסך ההידוק'); mv.type='button'; mv.title='לסדר, להוריד קבצים או לשנות שם לפני ההידוק'; mv.addEventListener('click',()=>toMerge(m,true,false,mv)); acts.appendChild(mv);
      if(window.__mhArc){ const ar=el('button','ml-btn','לארכיון'); ar.type='button'; ar.title='לשמור את הקבצים של המייל בארכיון של החברה';
        ar.addEventListener('click',async()=>{ ar.disabled=true; ar.textContent='מכין…'; let files=[]; try{ files=await fileObjs(m,true); }catch(_){}
          ar.disabled=false; ar.textContent='לארכיון'; if(!files.length){ status('לא הצלחתי להוריד את הקבצים של המייל. אולי אין חיבור כרגע.',true); return; }
          window.__mhArc.fromMail(files,m.client||''); });
        acts.appendChild(ar); }
    }
    const g=safeUrl(m.gmail); if(g){ const a=el('a','ml-btn','Gmail'); a.href=g; a.target='_blank'; a.rel='noopener'; a.title='פתיחה ב־Gmail'; acts.appendChild(a); }
    const key=dayOf.get(m).day+'/'+m.id, isDone=doneSet().has(key), dn=el('button','ml-btn'+(isDone?' on':''),isDone?'טופל ✓':'סימון כטופל'); dn.type='button';
    dn.addEventListener('click',()=>{ setDone(key,!doneSet().has(key)); render(); }); acts.appendChild(dn);
    bar.appendChild(acts); v.appendChild(bar);

    const body=el('div','ml-body'); v.appendChild(body);
    body.appendChild(el('h3','ml-h',m.subject||m.client||''));
    const fr=el('div','ml-from'), av=el('span','ml-av',initial(m)); av.style.background=`hsl(${hue(m)} 38% 42%)`; fr.appendChild(av);
    const fx=el('div'); fx.appendChild(el('b',null,m.client||m.sender||'')); fx.appendChild(el('span',null,[m.sender&&m.sender!==m.client?m.sender:'',fmtDay(m.date)+(m.time?' '+m.time:'')].filter(Boolean).join(' · '))); fr.appendChild(fx); body.appendChild(fr);

    if(m.act&&m.act.do&&m.act.do!=='none') body.appendChild(actionCard(m));
    const br=brief(m); if(br){ const bx=el('div','ml-brief'); bx.appendChild(el('small',null,'בקצרה')); bx.appendChild(document.createTextNode(br)); body.appendChild(bx); }
    const pts=el('ul','ml-pts');
    (m.facts||[]).forEach(f=>{ const li=el('li',hasFlag(f[1])?'f':''); const sp=el('span'); sp.appendChild(el('b',null,String(f[0]??'')+': ')); sp.appendChild(rich(f[1])); li.appendChild(sp); pts.appendChild(li); });
    if(pts.childNodes.length) body.appendChild(pts);
    if(m.want&&m.want!==br&&m.brief){ const d=el('details','ml-det'); d.appendChild(el('summary',null,'הבקשה במלואה')); const inn=el('div','inner'); inn.appendChild(rich(m.want)); d.appendChild(inn); body.appendChild(d); }

    (m.tables||[]).forEach(t=>{
      const d=el('details','ml-det'); d.appendChild(el('summary',null,`${t.title||'טבלה'} (${(t.rows||[]).length})`));
      const w=el('div','ml-tw'), tb=el('table'), num=new Set(t.num||[]);
      const th=el('thead'), hr=el('tr'); (t.head||[]).forEach(h=>hr.appendChild(el('th',null,h))); th.appendChild(hr); tb.appendChild(th);
      const tbd=el('tbody');
      (t.rows||[]).forEach(r=>{ const cells=Array.isArray(r)?r:r.c||[], tr=el('tr',!Array.isArray(r)&&r.bad?'bad':'');
        cells.forEach((c,i)=>{ const td=el('td',num.has(i)?'n':''); td.appendChild(rich(c)); tr.appendChild(td); }); tbd.appendChild(tr); });
      tb.appendChild(tbd);
      if(t.foot&&t.foot.length){ const tf=el('tfoot'); t.foot.forEach(r=>{ const tr=el('tr'); let span=1; while(span<r.length&&r[span]===''&&!num.has(span)) span++;
        const td0=el('td',null,String(r[0])); td0.colSpan=span; tr.appendChild(td0); for(let i=span;i<r.length;i++) tr.appendChild(el('td',num.has(i)?'n':'',String(r[i]??''))); tf.appendChild(tr); }); tb.appendChild(tf); }
      w.appendChild(tb); d.appendChild(w); if(m.note&&t===(m.tables||[])[m.tables.length-1]){ d.appendChild(el('p','ml-note',m.note)); } body.appendChild(d);
    });
    if(m.note&&!(m.tables||[]).length) body.appendChild(el('p','ml-note',m.note));

    const withFiles=(m.files||[]).filter(x=>x.path);
    if(withFiles.length){
      body.appendChild(el('div','ml-attl',`${withFiles.length} קבצים מצורפים`));
      const box=el('div','ml-att');
      withFiles.forEach(x=>{ const b=el('button','ml-chipf'+(isDup(x)?' skip':'')); b.type='button'; b.title=x.name;
        b.appendChild(el('span','ic',(x.name.split('.').pop()||'').slice(0,4).toUpperCase()));
        const tx=el('span'); tx.style.minWidth='0'; tx.appendChild(el('span','nm',x.name)); tx.lastChild.style.display='block';
        const nt=el('span','nt',[x.flag?(isDup(x)?'כפול – לא ייכלל בהידוק':x.flag):'',x.note||''].filter(Boolean).join(' · ')); nt.style.display='block'; tx.appendChild(nt); b.appendChild(tx);
        b.addEventListener('click',async()=>{ const w=window.open('about:blank','_blank'); b.disabled=true;
          try{ const bl=await getBlob(x,m); if(!bl) throw 0; const u=URL.createObjectURL(bl); urls.push(u);
            if(w) w.location.href=u; else { const l=document.createElement('a'); l.href=u; l.target='_blank'; l.rel='noopener'; document.body.appendChild(l); l.click(); l.remove(); } }
          catch(_){ if(w) w.close(); status('לא הצלחתי לפתוח את הקובץ. אולי אין חיבור כרגע.',true); }
          b.disabled=false; });
        box.appendChild(b); });
      body.appendChild(box);
    }
    v.scrollTop=0;
  }

  async function toMerge(m,all,auto,btn){
    const M=window.__mhMerge; if(!M) return;
    const keep=btn.innerHTML; btn.disabled=true; btn.textContent='מכין את הקבצים…';
    let files=[]; try{ files=await fileObjs(m,all); }catch(_){}
    btn.disabled=false; btn.innerHTML=keep;
    if(!files.length){ status('לא הצלחתי להוריד את הקבצים של המייל. אולי אין חיבור כרגע.',true); return; }
    M.clear(); M.setName([m.client,m.subject].filter(Boolean).join(' – ').replace(/[\\/:*?"<>|]/g,'-').slice(0,90));
    location.hash='join';
    await M.add(files);
    if(!auto) return;
    const t0=Date.now(); while(!M.ready()&&Date.now()-t0<90000) await new Promise(r=>setTimeout(r,250));
    if(M.ready()) M.run();
  }

  /* for the dashboard */
  window.__mhMail={ get:(p,j)=>gh(p,j), hasToken:()=>!!tok(), mails:()=>all, lastSync:()=>lastSync,
    isDone:m=>{ const d=dayOf.get(m); return !!d&&doneSet().has(d.day+'/'+m.id); }, flags:m=>flagCount(m),
    open:id=>{ openId=id; location.hash='mail'; render(); },
    print:id=>{ const m=all.find(x=>x.id===id); if(m) return toMerge(m,false,true,document.createElement('button')); },
    setDone:(m,on)=>{ const d=dayOf.get(m); if(d){ setDone(d.day+'/'+m.id,on); render(); } } };
  const ping=()=>{ try{ window.dispatchEvent(new Event('mh:mail')); }catch(_){} };

  /* wiring */
  $('mlDay').addEventListener('change',()=>{ cur=days.find(d=>d.day===$('mlDay').value)||cur; openId=null; render(); });
  let wasWide=wide(); window.addEventListener('resize',()=>{ const w=wide(); if(w!==wasWide){ wasWide=w; if(!$('s-mail').hidden) render(); } });
  $('mlRefresh').addEventListener('click',()=>sync());
  $('mlConn').addEventListener('submit',async e=>{ e.preventDefault(); const v=$('mlToken').value.trim(); if(!v) return $('mlToken').focus();
    try{ localStorage.setItem(TOK,v); }catch(_){ status('הדפדפן הזה לא מאפשר לשמור את המפתח.',true); return; }
    $('mlToken').value=''; render(); await sync(); });
  let armed=false;
  $('mlOut').addEventListener('click',async()=>{ const b=$('mlOut');
    if(!armed){ armed=true; b.textContent='לנתק ולמחוק את הניתוח מהמחשב הזה? לחיצה נוספת'; setTimeout(()=>{ armed=false; b.textContent='ניתוק המחשב הזה'; },4000); return; }
    armed=false; b.textContent='ניתוק המחשב הזה'; try{ localStorage.removeItem(TOK); }catch(_){} await clearAll(); lastSync=0; await refresh(); status('המחשב הזה נותק והניתוח נמחק ממנו.'); setTimeout(()=>status(''),4000); });
  $('m-mail').addEventListener('click',()=>{ if(Date.now()-lastSync>120000) sync(); });
  setInterval(()=>{ if(!document.hidden&&!$('s-mail').hidden&&Date.now()-lastSync>600000) sync(); },60000);

  openDb().then(d=>{ db=d; return refresh(); }).then(()=>sync()).catch(()=>{ status('הדפדפן הזה לא מאפשר לשמור את הניתוח (אולי חלון גלישה בסתר).',true); render(); });
})();
