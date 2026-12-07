/* Tasks: daily, weekly and monthly, kept in this browser (localStorage).
   A task belongs to a day, a week (Sunday–Saturday) or a month. If it is not done in its period it moves on
   to the next one and is marked as postponed (a lit lamp), with how long it has been postponed.
   Any task can repeat every day / workday, every week or every month. Notes, sub-tasks, drag to reorder,
   undo, backup and restore. */
(function(){
  const $=id=>document.getElementById(id), KEY='mahdek.tasks.v1', TZ='Asia/Jerusalem';
  const todayIso=()=>new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const addDays=(iso,n)=>{ const d=new Date(iso+'T12:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10); };
  const addMonths=(iso,n)=>{ let [y,m]=iso.split('-').map(Number); m+=n; while(m>12){m-=12;y++;} while(m<1){m+=12;y--;} return `${y}-${String(m).padStart(2,'0')}-01`; };
  const wd=iso=>new Date(iso+'T12:00:00Z').getUTCDay();
  const diff=(a,b)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/864e5);
  const weekStart=iso=>addDays(iso,-wd(iso)), monthStart=iso=>iso.slice(0,8)+'01';
  const keyOf=(scope,iso)=>scope==='week'?weekStart(iso):scope==='month'?iso.slice(0,7):iso;
  const cur=scope=>keyOf(scope,todayIso());
  const DAYS=['ראשון','שני','שלישי','רביעי','חמישי','שישי','שבת'];
  const MONTHS=['ינואר','פברואר','מרץ','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'];
  const SC={day:'יומית',week:'שבועית',month:'חודשית'};
  const REP={daily:'כל יום',workdays:'ימי עבודה',weekly:'כל שבוע',monthly:'כל חודש'};
  const PRIO=['רגילה','חשובה','דחופה'];
  const rid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
  const short=iso=>{ const [y,m,d]=iso.split('-'); return `${+d}.${+m}`+(y!==todayIso().slice(0,4)?'.'+y.slice(2):''); };
  const monthName=iso=>MONTHS[+iso.slice(5,7)-1]+(iso.slice(0,4)!==todayIso().slice(0,4)?' '+iso.slice(0,4):'');
  const weekLabel=ws=>`${short(ws)}–${short(addDays(ws,6))}`;
  function rel(iso){ const n=diff(todayIso(),iso); if(n===0) return 'היום'; if(n===1) return 'מחר'; if(n<7&&n>1) return `יום ${DAYS[wd(iso)]}`; return short(iso); }
  const LAMP='<svg class="lamp" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M9 18h6M10 21h4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3z" fill="currentColor"/></svg>';

  /* ---------- data */
  let T=[]; try{ T=JSON.parse(localStorage.getItem(KEY)||'[]')||[]; }catch(_){ T=[]; }
  function norm(t){
    let repeat=t.repeat===true?'daily':(t.repeat||null);
    let scope=t.scope||(repeat==='weekly'?'week':repeat==='monthly'?'month':'day');
    let due=t.due||null;
    if(!due&&!repeat) due=new Date(t.created||Date.now()).toISOString().slice(0,10);
    if(due) due=scope==='week'?weekStart(due):scope==='month'?monthStart(due):due;
    if(repeat==='weekly'&&scope!=='week') repeat=null; if(repeat==='monthly'&&scope!=='month') repeat=null;
    if((repeat==='daily'||repeat==='workdays')&&scope!=='day') repeat=null;
    return {id:t.id||rid(),title:String(t.title||t.text||'').trim(),note:t.note||'',client:t.client||'',prio:Math.max(0,Math.min(2,+t.prio||0)),
      scope,due,repeat,done:!!t.done,doneOn:t.doneOn||null,doneDays:Array.isArray(t.doneDays)?t.doneDays:[],subs:Array.isArray(t.subs)?t.subs:[],
      order:t.order!=null?+t.order:(t.created||Date.now()),created:t.created||Date.now()};
  }
  T=T.map(norm).filter(t=>t.title);
  window.addEventListener('mh:synced',e=>{ if(e.detail&&e.detail.name==='tasks'){ try{ T=(JSON.parse(localStorage.getItem(KEY)||'[]')||[]).map(norm).filter(t=>t.title); }catch(_){} try{ render(); }catch(_){} try{ window.dispatchEvent(new Event('mh:tasks')); }catch(_){} } });
  const save=()=>{ try{ localStorage.setItem(KEY,JSON.stringify(T)); }catch(_){ toast('לא הצלחתי לשמור בדפדפן הזה'); } try{ window.dispatchEvent(new Event('mh:tasks')); }catch(_){} };

  const tKey=t=>t.due?keyOf(t.scope,t.due):cur(t.scope);
  /* repeating tasks: do they come up in the current period? */
  function repNow(t){ if(!t.repeat) return false; if(t.due&&tKey(t)>cur(t.scope)) return false; if(t.repeat==='workdays') return wd(todayIso())<=4; return true; }
  const repDone=t=>t.doneDays.includes(cur(t.scope));
  /* how many periods a task has been carried over */
  function postponed(t){
    if(t.repeat||t.done||!t.due) return 0; const k=tKey(t), c=cur(t.scope); if(k>=c) return 0;
    if(t.scope==='day') return diff(t.due,todayIso());
    if(t.scope==='week') return Math.round(diff(t.due,weekStart(todayIso()))/7);
    const [y1,m1]=k.split('-').map(Number), [y2,m2]=c.split('-').map(Number); return (y2-y1)*12+(m2-m1);
  }
  function postText(t,n){
    if(t.scope==='day') return `עברה מ־${short(t.due)} · נדחתה ${n===1?'יום אחד':n+' ימים'}`;
    if(t.scope==='week') return `עברה מהשבוע של ${short(t.due)} · נדחתה ${n===1?'שבוע':n+' שבועות'}`;
    return `עברה מ${monthName(t.due)} · נדחתה ${n===1?'חודש':n+' חודשים'}`;
  }
  const doneInPeriod=(t,scope)=>!t.repeat&&t.done&&t.doneOn&&keyOf(scope,t.doneOn)===cur(scope);

  let view='day', openId=null, q='', clientF='', lastDeleted=null, addScope=null;
  try{ const v=sessionStorage.getItem('mahdek.tasks.view'); if(['day','week','month','all','done'].includes(v)) view=v; }catch(_){}

  /* ---------- what each view shows */
  function groups(){
    const d=todayIso(), match=t=>(!clientF||t.client===clientF)&&(!q||(t.title+' '+t.client+' '+t.note).toLowerCase().includes(q));
    const ord=(a,b)=>a.t.order-b.t.order, byDate=(a,b)=>(a.t.due||'').localeCompare(b.t.due||'')||ord(a,b);
    const G=[], push=(key,title,items,opts={})=>{ items=items.filter(e=>match(e.t)); if(items.length||opts.always) G.push({key,title,items,...opts}); };
    const scopeGroups=(sc,labels)=>{
      const mine=T.filter(t=>t.scope===sc), c=cur(sc);
      push('post',labels.post,mine.filter(t=>postponed(t)>0).map(t=>({t,post:postponed(t)})).sort(byDate),{lamp:true});
      push('now',labels.now,mine.filter(t=>(!t.repeat&&!t.done&&tKey(t)===c)||(repNow(t)&&!repDone(t))).map(t=>({t})).sort(ord),{always:true,drag:true,empty:labels.empty});
      push('next',labels.next,mine.filter(t=>!t.repeat&&!t.done&&tKey(t)>c).map(t=>({t,future:true})).sort(byDate),{muted:true});
      push('done',labels.done,mine.filter(t=>doneInPeriod(t,sc)||(repNow(t)&&repDone(t))).map(t=>({t,done:true})).sort(ord),{muted:true});
    };
    if(view==='day') scopeGroups('day',{post:'נדחו – עברו מיום קודם',now:'להיום',next:'בימים הבאים',done:'בוצעו היום',empty:'אין משימות יומיות להיום. הוסיפו משימה למעלה.'});
    else if(view==='week') scopeGroups('week',{post:'נדחו – עברו משבוע קודם',now:`השבוע · ${weekLabel(cur('week'))}`,next:'בשבועות הבאים',done:'בוצעו השבוע',empty:'אין משימות שבועיות לשבוע הזה.'});
    else if(view==='month') scopeGroups('month',{post:'נדחו – עברו מחודש קודם',now:`החודש · ${monthName(d)}`,next:'בחודשים הבאים',done:'בוצעו החודש',empty:'אין משימות חודשיות לחודש הזה.'});
    else if(view==='all'){
      ['day','week','month'].forEach(sc=>{ const mine=T.filter(t=>t.scope===sc&&((!t.repeat&&!t.done)||t.repeat));
        push('all-'+sc,{day:'יומיות',week:'שבועיות',month:'חודשיות'}[sc],mine.map(t=>({t,post:postponed(t),future:!t.repeat&&tKey(t)>cur(sc)})).sort((a,b)=>(b.post-a.post)||byDate(a,b))); });
      if(!G.length) G.push({key:'none',title:'',items:[],empty:'אין משימות פתוחות.'});
    } else {
      const done=T.filter(t=>!t.repeat&&t.done).sort((a,b)=>(b.doneOn||'').localeCompare(a.doneOn||''));
      [...new Set(done.map(t=>t.doneOn||''))].forEach(day=>push('x'+day,day?(day===d?'היום':diff(day,d)===1?'אתמול':short(day)):'',done.filter(t=>(t.doneOn||'')===day).map(t=>({t,done:true})),{muted:true}));
      if(!G.length) G.push({key:'none',title:'',items:[],empty:'עוד אין משימות שהושלמו.'});
    }
    return G;
  }

  /* ---------- one task row */
  function chip(cls,txt,title){ const c=document.createElement('span'); c.className='chip '+cls; c.textContent=txt; if(title) c.title=title; return c; }
  function mainBlock(t,e){
    const m=document.createElement('div'); m.className='tk-main';
    const h=document.createElement('div'); h.className='tk-name'; h.textContent=t.title; m.appendChild(h);
    const meta=document.createElement('div'); meta.className='tk-meta';
    if(e.post){ const c=document.createElement('span'); c.className='chip post'; c.innerHTML=LAMP; c.appendChild(document.createTextNode(postText(t,e.post))); meta.appendChild(c); }
    if(view==='all'||view==='done') meta.appendChild(chip('scope',SC[t.scope]));
    if(t.client) meta.appendChild(chip('client',t.client));
    if(e.future||(view==='all'&&!t.repeat&&!e.post)) meta.appendChild(chip('date',t.scope==='day'?rel(t.due):t.scope==='week'?'שבוע '+weekLabel(t.due):monthName(t.due)));
    if(t.repeat) meta.appendChild(chip('rep','↻ '+REP[t.repeat]));
    if(t.subs.length){ const n=t.subs.filter(x=>x.done).length; meta.appendChild(chip('subs',`☑ ${n}/${t.subs.length}`,'תת־משימות')); }
    if(t.note) meta.appendChild(chip('note','📝 הערה',t.note.slice(0,200)));
    if(meta.childNodes.length) m.appendChild(meta);
    return m;
  }
  function row(e,g){
    const t=e.t, li=document.createElement('li'), isDone=!!e.done;
    li.className='tk-item prio-'+t.prio+(isDone?' done':'')+(e.post?' post':'')+(openId===t.id?' open':''); li.dataset.id=t.id;
    const gr=document.createElement('span'); gr.className='grip'+(g.drag&&!q&&!clientF?'':' off'); gr.setAttribute('aria-hidden','true'); if(g.drag&&!q&&!clientF){ gr.textContent='⋮⋮'; gr.title='גררו כדי לשנות סדר'; li.draggable=true; }
    const cb=document.createElement('button'); cb.type='button'; cb.className='tk-check'; cb.setAttribute('aria-pressed',String(isDone));
    cb.setAttribute('aria-label',(isDone?'החזרה לפתוחות: ':'סימון כבוצעה: ')+t.title);
    cb.innerHTML='<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    cb.addEventListener('click',()=>toggle(t,li));
    const main=mainBlock(t,e); main.tabIndex=0; main.setAttribute('role','button'); main.setAttribute('aria-expanded',String(openId===t.id)); main.title='לחיצה לעריכה';
    main.addEventListener('click',()=>{ openId=openId===t.id?null:t.id; render(); });
    main.addEventListener('keydown',ev=>{ if(ev.key==='Enter'||ev.key===' '){ ev.preventDefault(); main.click(); } });
    const flag=document.createElement('span'); flag.className='tk-prio'; flag.textContent=t.prio?PRIO[t.prio]:'';
    const del=document.createElement('button'); del.type='button'; del.className='tk-del'; del.textContent='×'; del.setAttribute('aria-label','מחיקה: '+t.title);
    del.addEventListener('click',()=>remove(t));
    li.append(gr,cb,main,flag,del);
    if(openId===t.id) li.appendChild(editor(t,li,e));
    if(li.draggable){
      li.addEventListener('dragstart',ev=>{ ev.dataTransfer.effectAllowed='move'; ev.dataTransfer.setData('text/plain',t.id); li.classList.add('dragging'); });
      li.addEventListener('dragend',()=>li.classList.remove('dragging'));
      li.addEventListener('dragover',ev=>{ ev.preventDefault(); li.classList.add('dropto'); });
      li.addEventListener('dragleave',()=>li.classList.remove('dropto'));
      li.addEventListener('drop',ev=>{ ev.preventDefault(); li.classList.remove('dropto'); const id=ev.dataTransfer.getData('text/plain'); if(id&&id!==t.id) reorder(g,id,t.id); });
    }
    return li;
  }

  /* ---------- period controls shared by "add" and the editor */
  function periodOptions(scope){
    const d=todayIso();
    if(scope==='week') return [0,1,2,3].map(i=>{ const ws=addDays(weekStart(d),7*i); return [ws,(i===0?'השבוע':i===1?'שבוע הבא':`בעוד ${i} שבועות`)+' · '+weekLabel(ws)]; });
    if(scope==='month') return [0,1,2,3].map(i=>{ const ms=addMonths(d,i); return [ms,(i===0?'החודש':i===1?'חודש הבא':'')+(i<2?' · ':'')+monthName(ms)]; });
    return [];
  }
  function repOptions(scope){ return scope==='day'?[['','לא חוזרת'],['daily','כל יום'],['workdays','ימי עבודה (א׳–ה׳)']]:scope==='week'?[['','לא חוזרת'],['weekly','כל שבוע']]:[['','לא חוזרת'],['monthly','כל חודש']]; }
  function fillSelect(sel,opts,val){ sel.innerHTML=''; opts.forEach(([v,l])=>{ const o=document.createElement('option'); o.value=v; o.textContent=l; sel.appendChild(o); }); if(val!=null&&opts.some(o=>o[0]===val)) sel.value=val; }

  function field(label,el){ const w=document.createElement('label'); w.className='ed-f'; const s=document.createElement('span'); s.textContent=label; w.append(s,el); return w; }
  function editor(t,li,e){
    const ed=document.createElement('div'); ed.className='tk-editor';
    const refresh=()=>{ save(); const old=li.querySelector('.tk-main'); const nm=mainBlock(t,{...e,post:postponed(t)}); nm.className=old.className; nm.tabIndex=0; nm.title=old.title; nm.setAttribute('role','button'); nm.setAttribute('aria-expanded','true');
      nm.addEventListener('click',()=>{ openId=null; render(); }); old.replaceWith(nm); li.className=li.className.replace(/prio-\d/,'prio-'+t.prio); li.querySelector('.tk-prio').textContent=t.prio?PRIO[t.prio]:''; stats(); };
    const ti=document.createElement('input'); ti.className='ed-title'; ti.value=t.title; ti.maxLength=300; ti.setAttribute('aria-label','כותרת המשימה');
    ti.addEventListener('input',()=>{ if(ti.value.trim()){ t.title=ti.value.trim(); refresh(); } });
    const no=document.createElement('textarea'); no.rows=3; no.value=t.note; no.placeholder='הערות, פרטים, טלפון של איש קשר…';
    no.addEventListener('input',()=>{ t.note=no.value; refresh(); });
    const sc=document.createElement('div'); sc.className='seg';
    const per=document.createElement('div'); per.className='per';
    const rp=document.createElement('select');
    const drawPeriod=()=>{ per.textContent='';
      if(t.scope==='day'){ const du=document.createElement('input'); du.type='date'; du.value=t.due||todayIso(); du.addEventListener('change',()=>{ t.due=du.value||todayIso(); refresh(); }); per.appendChild(du); }
      else { const s=document.createElement('select'); const opts=periodOptions(t.scope); if(t.due&&!opts.some(o=>o[0]===t.due)) opts.unshift([t.due,t.scope==='week'?'שבוע '+weekLabel(t.due):monthName(t.due)]);
        fillSelect(s,opts,t.due); s.addEventListener('change',()=>{ t.due=s.value; refresh(); }); per.appendChild(s); }
      fillSelect(rp,repOptions(t.scope),t.repeat||''); };
    ['day','week','month'].forEach(k=>{ const b=document.createElement('button'); b.type='button'; b.textContent=SC[k]; b.setAttribute('aria-pressed',String(t.scope===k));
      b.addEventListener('click',()=>{ if(t.scope===k) return; t.scope=k; t.due=k==='week'?weekStart(todayIso()):k==='month'?monthStart(todayIso()):todayIso(); t.repeat=null;
        sc.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b))); drawPeriod(); refresh(); }); sc.appendChild(b); });
    rp.addEventListener('change',()=>{ t.repeat=rp.value||null; if(t.repeat){ t.done=false; t.doneOn=null; } refresh(); });
    drawPeriod();
    const cl=document.createElement('input'); cl.value=t.client; cl.setAttribute('list','tkClients'); cl.placeholder='לקוח';
    cl.addEventListener('input',()=>{ t.client=cl.value.trim(); refresh(); });
    const pr=document.createElement('div'); pr.className='seg'; PRIO.forEach((p,i)=>{ const b=document.createElement('button'); b.type='button'; b.textContent=p; b.className='p'+i; b.setAttribute('aria-pressed',String(t.prio===i));
      b.addEventListener('click',()=>{ t.prio=i; pr.querySelectorAll('button').forEach((x,k)=>x.setAttribute('aria-pressed',String(k===i))); refresh(); }); pr.appendChild(b); });
    const grid=document.createElement('div'); grid.className='ed-grid';
    grid.append(field('סוג המשימה',sc),field('מתי',per),field('חזרה',rp),field('לקוח',cl),field('עדיפות',pr));
    const sb=document.createElement('div'); sb.className='ed-subs';
    const sh=document.createElement('div'); sh.className='ed-sh'; sh.textContent='תת־משימות';
    const ul=document.createElement('ul');
    const drawSubs=()=>{ ul.textContent=''; t.subs.forEach(x=>{ const l=document.createElement('li'); const c=document.createElement('input'); c.type='checkbox'; c.checked=!!x.done; c.setAttribute('aria-label',x.text);
        c.addEventListener('change',()=>{ x.done=c.checked; l.classList.toggle('ok',x.done); refresh(); });
        const tx=document.createElement('input'); tx.value=x.text; tx.className='sub-t'; tx.addEventListener('input',()=>{ x.text=tx.value; refresh(); });
        const rm=document.createElement('button'); rm.type='button'; rm.textContent='×'; rm.setAttribute('aria-label','מחיקת תת־משימה'); rm.addEventListener('click',()=>{ t.subs=t.subs.filter(y=>y!==x); drawSubs(); refresh(); });
        l.className=x.done?'ok':''; l.append(c,tx,rm); ul.appendChild(l); }); };
    drawSubs();
    const add=document.createElement('input'); add.className='sub-add'; add.placeholder='+ תת־משימה חדשה (Enter)';
    add.addEventListener('keydown',ev=>{ if(ev.key==='Enter'){ ev.preventDefault(); const v=add.value.trim(); if(!v) return; t.subs.push({id:rid(),text:v,done:false}); add.value=''; drawSubs(); refresh(); } });
    sb.append(sh,ul,add);
    const ft=document.createElement('div'); ft.className='ed-foot';
    const sp=document.createElement('span'); sp.className='ed-saved'; sp.textContent='נשמר אוטומטית';
    const mv=document.createElement('button'); mv.type='button'; mv.textContent=t.scope==='day'?'העברה למחר':t.scope==='week'?'העברה לשבוע הבא':'העברה לחודש הבא';
    mv.addEventListener('click',()=>{ const base=postponed(t)?todayIso():(t.due||todayIso()); t.due=t.scope==='day'?addDays(base,1):t.scope==='week'?addDays(weekStart(base),7):addMonths(base,1); save(); openId=null; render(); toast('המשימה הועברה'); });
    const dup=document.createElement('button'); dup.type='button'; dup.textContent='שכפול'; dup.addEventListener('click',()=>{ const c=norm({...JSON.parse(JSON.stringify(t)),id:rid(),done:false,doneOn:null,doneDays:[],created:Date.now(),order:t.order+0.5}); T.push(c); save(); openId=c.id; render(); toast('המשימה שוכפלה'); });
    const dl=document.createElement('button'); dl.type='button'; dl.className='danger'; dl.textContent='מחיקה'; dl.addEventListener('click',()=>remove(t));
    const cls=document.createElement('button'); cls.type='button'; cls.className='go'; cls.textContent='סגירה'; cls.addEventListener('click',()=>{ openId=null; render(); });
    if(!t.repeat) ft.append(sp,mv,dup,dl,cls); else ft.append(sp,dup,dl,cls);
    ed.append(ti,no,grid,sb,ft);
    ed.addEventListener('keydown',ev=>{ if(ev.key==='Escape'){ openId=null; render(); } });
    setTimeout(()=>{ if(!ed.contains(document.activeElement)) ti.focus(); },0);
    return ed;
  }

  /* ---------- actions */
  function toggle(t,li){
    if(t.repeat){ const k=cur(t.scope), i=t.doneDays.indexOf(k); i<0?t.doneDays.push(k):t.doneDays.splice(i,1); t.doneDays=t.doneDays.slice(-90); }
    else { t.done=!t.done; t.doneOn=t.done?todayIso():null; }
    save(); li.classList.add('flash'); setTimeout(render,180);
  }
  function remove(t){ const i=T.indexOf(t); if(i<0) return; T.splice(i,1); lastDeleted={t,i}; if(openId===t.id) openId=null; save(); render(); toast('המשימה נמחקה',true); }
  function reorder(g,fromId,toId){
    const ids=g.items.map(e=>e.t.id), a=ids.indexOf(fromId), b=ids.indexOf(toId); if(a<0||b<0) return;
    ids.splice(b,0,ids.splice(a,1)[0]); const base=Math.min(...g.items.map(e=>e.t.order));
    ids.forEach((id,k)=>{ const t=T.find(x=>x.id===id); if(t) t.order=base+k; }); save(); render();
  }
  let tmr=null;
  function toast(msg,undo){ $('tkToastMsg').textContent=msg; $('tkUndo').hidden=!undo; $('tkToast').hidden=false; clearTimeout(tmr); tmr=setTimeout(()=>{ $('tkToast').hidden=true; lastDeleted=null; },5000); }
  $('tkUndo').addEventListener('click',()=>{ if(lastDeleted){ T.splice(Math.min(lastDeleted.i,T.length),0,lastDeleted.t); lastDeleted=null; save(); render(); } $('tkToast').hidden=true; });

  /* ---------- summary: one tile per kind, postponed lamp, progress ring for today */
  function count(sc){
    const mine=T.filter(t=>t.scope===sc), c=cur(sc);
    const open=mine.filter(t=>(!t.repeat&&!t.done&&tKey(t)<=c)||(repNow(t)&&!repDone(t))).length;
    const done=mine.filter(t=>doneInPeriod(t,sc)||(repNow(t)&&repDone(t))).length;
    return {open,done,post:mine.filter(t=>postponed(t)>0).length};
  }
  function stats(){
    const C={day:count('day'),week:count('week'),month:count('month')}, post=C.day.post+C.week.post+C.month.post;
    [['day','stDay'],['week','stWeek'],['month','stMonth']].forEach(([k,id])=>{ const c=C[k], tot=c.open+c.done;
      $(id).textContent=tot?`${c.done}/${tot}`:'0'; $(id+'Bar').style.width=tot?Math.round(c.done/tot*100)+'%':'0';
      $(id+'Sub').textContent=c.open?`${c.open} פתוחות`+(c.post?(c.post===1?' · אחת נדחתה':` · ${c.post} נדחו`):''):tot?'הכול בוצע ✓':'אין משימות'; });
    $('stPost').textContent=post; document.querySelector('.st-post').classList.toggle('alert',post>0);
    const tot=C.day.open+C.day.done, pct=tot?Math.round(C.day.done/tot*100):0; $('tkPct').textContent=pct+'%';
    const R=2*Math.PI*20; $('tkRing').style.strokeDasharray=R; $('tkRing').style.strokeDashoffset=R*(1-pct/100);
    const nb=$('mTasksBadge'); if(nb){ nb.hidden=!post; nb.querySelector('b').textContent=post; nb.title=post?`${post} משימות נדחו`:''; }
    const bn=$('tkNotice'); if(post){ bn.hidden=false;
      const ph=(n,one,many,tail)=>n===1?`${one} ${tail[0]}`:`${n} ${many} ${tail[1]}`;
      const parts=[C.day.post&&ph(C.day.post,'משימה יומית אחת','משימות יומיות',['עברה מיום ליום','עברו מיום ליום']),C.week.post&&ph(C.week.post,'משימה שבועית אחת','משימות שבועיות',['עברה משבוע קודם','עברו משבוע קודם']),C.month.post&&ph(C.month.post,'משימה חודשית אחת','משימות חודשיות',['עברה מחודש קודם','עברו מחודש קודם'])].filter(Boolean);
      $('tkNoticeTxt').textContent=(parts.length>1?`${post} משימות נדחו ולא בוצעו: `:'')+parts.join(', ')+(parts.length>1?'.':' ולא בוצעה'+(post>1?'ו':'')+'.');
    } else bn.hidden=true;
    document.querySelectorAll('.tk-views button').forEach(b=>{ const k=b.dataset.view, c=C[k]; const n=b.querySelector('.n'); if(n) n.textContent=c&&c.open?c.open:''; const l=b.querySelector('.lampdot'); if(l) l.hidden=!(c&&c.post); });
  }

  /* ---------- the add form follows the chosen kind */
  function setAddScope(sc){
    addScope=sc; document.querySelectorAll('#tkScope button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.scope===sc)));
    $('tkDue').hidden=sc!=='day'; $('tkPer').hidden=sc==='day';
    if(sc!=='day') fillSelect($('tkPer'),periodOptions(sc));
    fillSelect($('tkRep'),repOptions(sc));
    $('tkTitle').placeholder=sc==='day'?'משימה יומית, למשל: להגיש דוח מע״מ ללקוח כהן':sc==='week'?'משימה לשבוע הזה, למשל: לסגור התאמות בנק':'משימה לחודש הזה, למשל: דוחות שנתיים ללקוחות';
  }
  function render(){
    try{ sessionStorage.setItem('mahdek.tasks.view',view); }catch(_){}
    $('tkDate').textContent=new Intl.DateTimeFormat('he-IL',{timeZone:TZ,weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date());
    document.querySelectorAll('.tk-views button').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.view===view)));
    if(['day','week','month'].includes(view)&&addScope!==view&&!$('tkTitle').value) setAddScope(view);
    const clients=[...new Set(T.map(t=>t.client).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'he'));
    $('tkClients').innerHTML=''; clients.forEach(c=>{ const o=document.createElement('option'); o.value=c; $('tkClients').appendChild(o); });
    const cf=$('tkClientF'), keep=clientF; cf.innerHTML='<option value="">כל הלקוחות</option>'; clients.forEach(c=>{ const o=document.createElement('option'); o.value=c; o.textContent=c; cf.appendChild(o); });
    cf.value=clients.includes(keep)?keep:''; clientF=cf.value; cf.hidden=!clients.length;
    const box=$('tkList'); box.textContent='';
    groups().forEach(g=>{
      const sec=document.createElement('section'); sec.className='tk-group '+g.key+(g.muted?' muted':'');
      if(g.title){ const h=document.createElement('h3'); if(g.lamp) h.innerHTML=LAMP; h.appendChild(document.createTextNode(g.title)); const n=document.createElement('span'); n.className='cnt'; n.textContent=g.items.length; h.appendChild(n); sec.appendChild(h); }
      const ul=document.createElement('ul'); ul.className='tk-ul';
      if(!g.items.length){ const li=document.createElement('li'); li.className='tk-empty'; li.textContent=(q||clientF)?'אין משימות שמתאימות לחיפוש.':(g.empty||'אין משימות'); ul.appendChild(li); }
      g.items.forEach(e=>ul.appendChild(row(e,g)));
      sec.appendChild(ul); box.appendChild(sec);
    });
    stats();
  }

  $('tkDue').value=todayIso();
  document.querySelectorAll('#tkScope button').forEach(b=>b.addEventListener('click',()=>setAddScope(b.dataset.scope)));
  $('tkForm').addEventListener('submit',ev=>{ ev.preventDefault(); const title=$('tkTitle').value.trim(); if(!title){ $('tkTitle').focus(); return; }
    const sc=addScope||'day', due=sc==='day'?($('tkDue').value||todayIso()):$('tkPer').value;
    T.push(norm({id:rid(),title,client:$('tkClient').value.trim(),prio:+$('tkPrio').value,scope:sc,due,repeat:$('tkRep').value||null,created:Date.now(),order:Date.now()}));
    save(); $('tkTitle').value=''; $('tkClient').value=''; $('tkPrio').value='0'; $('tkRep').value=''; $('tkDue').value=todayIso();
    if(view!==sc&&view!=='all'){ view=sc; } render(); $('tkTitle').focus(); toast(`נוספה משימה ${SC[sc]}`); });
  document.querySelectorAll('.tk-views button').forEach(b=>b.addEventListener('click',()=>{ view=b.dataset.view; openId=null; render(); }));
  document.querySelectorAll('.tk-stats .st').forEach(b=>b.addEventListener('click',()=>{ view=b.dataset.go; openId=null; render(); $('tkList').scrollIntoView({behavior:'smooth',block:'start'}); }));
  $('tkNoticeGo').addEventListener('click',()=>{ const C={day:count('day'),week:count('week'),month:count('month')}; view=C.day.post?'day':C.week.post?'week':'month'; render(); const p=document.querySelector('.tk-group.post'); if(p) p.scrollIntoView({behavior:'smooth',block:'center'}); });
  $('tkSearch').addEventListener('input',()=>{ q=$('tkSearch').value.trim().toLowerCase(); render(); });
  $('tkClientF').addEventListener('change',()=>{ clientF=$('tkClientF').value; render(); });
  $('tkDeadlines').addEventListener('click',()=>{ const up=window.__mhUpcoming||[]; let n=0;
    up.forEach(x=>{ if(!T.some(t=>t.title===x.what&&t.due===x.date)){ T.push(norm({id:rid(),title:x.what,scope:'day',due:x.date,prio:1,created:Date.now(),order:Date.now()+n})); n++; } });
    save(); render(); toast(n?`נוספו ${n} מועדי דיווח כמשימות יומיות`:'מועדי הדיווח כבר ברשימה'); });
  $('tkExport').addEventListener('click',()=>{ const blob=new Blob([JSON.stringify({app:'mahdek',kind:'tasks',saved:new Date().toISOString(),tasks:T},null,2)],{type:'application/json'});
    const u=URL.createObjectURL(blob), a=document.createElement('a'); a.href=u; a.download=`משימות מהדק ${todayIso()}.json`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(u),4000); toast('קובץ הגיבוי נשמר בתיקיית ההורדות'); });
  $('tkImport').addEventListener('change',async()=>{ const f=$('tkImport').files[0]; $('tkImport').value=''; if(!f) return;
    try{ const j=JSON.parse(await f.text()); const arr=Array.isArray(j)?j:j.tasks; if(!Array.isArray(arr)) throw 0; let n=0;
      arr.map(norm).forEach(t=>{ if(t.title&&!T.some(x=>x.id===t.id)){ T.push(t); n++; } }); save(); render(); toast(n?`שוחזרו ${n} משימות`:'כל המשימות מהגיבוי כבר קיימות'); }
    catch(_){ toast('הקובץ הזה לא נראה כמו גיבוי של משימות מהדק'); } });
  save(); render();
  window.__mhTasks={ counts:()=>({day:count('day'),week:count('week'),month:count('month')}),
    has:title=>T.some(t=>t.title===String(title||'').trim()),
    add:o=>{ const t=norm({...o,id:rid(),created:Date.now(),order:Date.now()}); if(!t.title||T.some(x=>x.title===t.title&&!x.done)) return false; T.push(t); save(); render(); toast(`נוספה משימה ${SC[t.scope]}`); return true; } };
  let last=todayIso(); setInterval(()=>{ if(todayIso()!==last){ last=todayIso(); $('tkDue').value=last; if(addScope) setAddScope(addScope); render(); } },60000);
})();

