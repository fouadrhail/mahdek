/* Archive: documents for every company, from any device (camera, files, the mailbox, payroll).
   Each document is read on this device (text, or OCR for photos and scans), named by what it is, and kept in the private repo:
   archive/<company>/<year>/<month>/<name>.<ext> plus archive/<company>/index.json. Until it reaches the repo it waits on this device. */
(function(){
  const A=window.MhArc, V=()=>window.__mhVault;
  const $=id=>document.getElementById(id);
  const el=(t,c,x)=>{ const e=document.createElement(t); if(c) e.className=c; if(x!=null) e.textContent=x; return e; };
  const CUR='mahdek.arc.cur', IDX='mahdek.arc.idx.';
  const ls={get:k=>{ try{ return localStorage.getItem(k); }catch(_){ return null; } },set:(k,v)=>{ try{ localStorage.setItem(k,v); }catch(_){} }};
  const nowIso=()=>new Date().toISOString();
  const thisMonth=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit'}).format(new Date()).slice(0,7);
  const device=()=>/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent||'')?'טלפון':'מחשב';
  const monthLabel=k=>{ const [y,m]=String(k||'').split('-'); return m?['ינואר','פברואר','מרץ','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'][+m-1]+' '+y:'ללא תאריך'; };
  const size=b=>b>1048576?(b/1048576).toFixed(1)+' MB':Math.max(1,Math.round(b/1024))+' KB';
  const dmy=iso=>/^\d{4}-\d{2}-\d{2}$/.test(iso||'')?iso.split('-').reverse().join('.'):'';

  /* ---- the waiting queue on this device (IndexedDB): documents not yet in the repo ---- */
  let dbp=null;
  function db(){ if(dbp) return dbp; dbp=new Promise((ok,no)=>{ const r=indexedDB.open('mahdek-archive',1); r.onupgradeneeded=()=>r.result.createObjectStore('q',{keyPath:'id'}); r.onsuccess=()=>ok(r.result); r.onerror=()=>no(r.error); }); return dbp; }
  async function q(mode,fn){ const d=await db(); return new Promise((ok,no)=>{ const t=d.transaction('q',mode); const s=t.objectStore('q'); const r=fn(s); t.oncomplete=()=>ok(r&&r.result); t.onerror=()=>no(t.error); }); }
  const qAll=()=>q('readonly',s=>s.getAll()).catch(()=>[]);
  const qPut=x=>q('readwrite',s=>s.put(x));
  const qDel=id=>q('readwrite',s=>s.delete(id));

  /* ---- companies: the same list as payroll ---- */
  const cos=()=>window.__mhPay&&window.__mhPay.list?window.__mhPay.list():[];
  let cur=ls.get(CUR)||null; let working=[]; let idxCache={}; let filt={q:'',cat:'',mk:''}; let inbox=null;
  const local=id=>{ if(idxCache[id]) return idxCache[id]; try{ idxCache[id]=JSON.parse(ls.get(IDX+id)||'null')||{v:1,items:[],deleted:{}}; }catch(_){ idxCache[id]={v:1,items:[],deleted:{}}; } return idxCache[id]; };
  const keep=(id,ix)=>{ idxCache[id]=ix; ls.set(IDX+id,JSON.stringify(ix)); };
  const idxPath=id=>'archive/'+id+'/index.json';
  async function pull(id){ if(!V()||!V().hasKey()) return; try{ const {data}=await V().getJson(idxPath(id)); keep(id,A.mergeIndex(local(id),data)); }catch(_){} }

  /* ---- reading a document: what it is, from whom, when, how much ---- */
  async function compress(f){
    if(!/^image\//.test(f.type)||/gif|svg/.test(f.type)||f.size<450000) return f;
    try{ const bm=await createImageBitmap(f); const s=Math.min(1,2200/Math.max(bm.width,bm.height)); const c=document.createElement('canvas'); c.width=Math.round(bm.width*s); c.height=Math.round(bm.height*s);
      const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height); g.drawImage(bm,0,0,c.width,c.height);
      const b=await new Promise(r=>c.toBlob(r,'image/jpeg',0.85)); if(!b||b.size>=f.size) return f;
      return new File([b],A.stemOf(f.name)+'.jpg',{type:'image/jpeg'}); }catch(_){ return f; }
  }
  const kindOf=f=>/pdf$/i.test(f.type)||/\.pdf$/i.test(f.name)?'pdf':/^image\//.test(f.type)?'image':'';
  async function read(f){
    const M=window.__mh2, kind=kindOf(f); if(!M||!kind) return null;
    const job=(async()=>{ const det=await M.detect(f,kind); if(!det) return null;
      const o=M.labelBatch([det])[0]||{}; const sid=o.res&&o.res.id||'';
      let a={}; try{ a=M.analyzeLines(det.ev.lines,{type:det.type||'',ids:[sid].filter(Boolean)})||{}; }catch(_){}
      return {label:o.label||'',sup:o.res&&o.res.name||'',type:det.type||'',num:det.num?String(det.num):'',date:a.date||'',total:a.total==null?'':a.total,low:!o.label||(o.conf&&o.conf.level==='low')}; })();
    return Promise.race([job,new Promise(r=>setTimeout(()=>r(null),120000))]).catch(()=>null);
  }

  /* ---- adding documents ---- */
  async function addFiles(files,opt){
    opt=opt||{}; const coId=opt.coId||cur; if(!coId){ inbox={files:[...files],opt}; drawCo(); return; }
    for(const f0 of files){
      const w={id:'d'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),orig:f0.name||'מסמך',status:'קורא את המסמך…',coId};
      working.push(w); draw();
      const f=await compress(f0);
      const r=opt.name?null:await read(f);
      const ext=A.extOf(f.name)||(f.type==='image/jpeg'?'jpg':f.type==='application/pdf'?'pdf':'')||'bin';
      const date=r&&r.date||'', mk=opt.month||A.monthOf(date,thisMonth());
      const name=opt.name?A.safeName(opt.name):A.docName({date,label:r&&r.label,total:r&&r.total,orig:f0.name});
      const meta={id:w.id,coId,name,ext,size:f.size,mime:f.type||'',type:r&&r.type||'',cat:opt.cat||A.category(r&&r.type,opt.src),date,total:r&&r.total!==''&&r?String(A.amountTxt(r.total)):'',
        sup:r&&r.sup||'',num:r&&r.num||'',month:mk,src:opt.src||'upload',dev:device(),at:nowIso(),check:opt.name||!kindOf(f)?false:(!r||!!r.low),orig:f0.name||'',emp:opt.emp||'',slip:!!opt.slip,net:opt.net===''||opt.net==null?'':String(opt.net)};
      try{ await qPut({id:w.id,coId,blob:f,meta}); }catch(_){ w.status='לא הצלחתי לשמור במכשיר הזה'; draw(); continue; }
      working=working.filter(x=>x!==w);
    }
    await refreshPending(); draw(); flush();
  }
  let flushing=false, again=false;
  async function flush(){
    if(flushing){ again=true; return; } const list=await qAll(); await refreshPending(list);
    if(!list.length||!V()||!V().hasKey()) return; flushing=true;
    try{ if(window.__mhPay&&window.__mhPay.pull) await window.__mhPay.pull(); }catch(_){}  /* a company added before the key was connected reaches the repo too */
    try{
      for(const x of list){
        const m=x.meta, ix=local(m.coId);
        const taken=ix.items.filter(i=>i.month===m.month).map(i=>i.path.split('/').pop().replace(/\.[^.]+$/,''));
        const nm=A.uniqueName(A.safeName(m.name)||'מסמך',taken); const path=A.pathFor(m.coId,m.month,nm,m.ext);
        let sha; try{ sha=await V().putFile(path,x.blob,'ארכיון: '+nm); }catch(_){ break; }
        const item={...m,name:nm,path,sha,upd:nowIso()};
        try{ const res=await V().updateJson(idxPath(m.coId),d=>A.mergeIndex(d,{items:[item]}),'ארכיון: '+nm); keep(m.coId,A.mergeIndex(local(m.coId),res.data)); }
        catch(_){ keep(m.coId,A.mergeIndex(local(m.coId),{items:[item]})); break; }
        await qDel(x.id); await refreshPending(); draw();
        if(window.__mhPay&&window.__mhPay.docsChanged) window.__mhPay.docsChanged(m.coId);
      }
    } finally{ flushing=false; await refreshPending(); draw(); if(again){ again=false; setTimeout(flush,50); } }
  }
  let pendingList=[];
  async function refreshPending(list){ pendingList=list||await qAll(); if(V()) V().setPending(pendingList.length); }

  /* ---- changes to a saved document ---- */
  async function change(coId,item,patch,msg){
    const upd={...item,...patch,upd:nowIso()}; keep(coId,A.mergeIndex(local(coId),{items:[upd]})); draw();
    if(!V().hasKey()) return; try{ const res=await V().updateJson(idxPath(coId),d=>A.mergeIndex(d,{items:[upd]}),msg); keep(coId,A.mergeIndex(local(coId),res.data)); }catch(_){} draw();
  }
  async function removeItem(coId,item){
    const t=nowIso(); keep(coId,A.mergeIndex(local(coId),{deleted:{[item.id]:t}})); draw();
    if(!V().hasKey()) return;
    try{ await V().updateJson(idxPath(coId),d=>A.mergeIndex(d,{deleted:{[item.id]:t}}),'ארכיון: מחיקה '+item.name); await V().remove(item.path,item.sha,'ארכיון: מחיקה '+item.name); }catch(_){}
    draw();
  }
  async function blobOf(item){ return V().getBlob(item.path); }
  /* viewing inside Mahdek (PDF and images), with the same viewer as the files tab */
  async function viewItem(item){
    const M=window.__mh2; const kind=/pdf/i.test(item.mime||'')||item.ext==='pdf'?'pdf':/^image\//.test(item.mime||'')||/^(jpe?g|png|webp|gif)$/.test(item.ext||'')?'image':'';
    if(!M||!M.view||!kind) return openItem(item);
    try{ const b=await blobOf(item); M.view(new File([b],item.name+'.'+item.ext,{type:item.mime||b.type}),item.name,kind); }
    catch(_){ status('לא הצלחתי להביא את הקובץ מהמאגר. בדוק חיבור ונסה שוב.',true); }
  }
  async function openItem(item,dl){
    const w=dl?null:window.open('about:blank','_blank');
    try{ const b=await blobOf(item); const u=URL.createObjectURL(new Blob([b],{type:item.mime||b.type}));
      if(dl){ const a=document.createElement('a'); a.href=u; a.download=item.name+'.'+item.ext; document.body.appendChild(a); a.click(); a.remove(); }
      else if(w) w.location.href=u; setTimeout(()=>URL.revokeObjectURL(u),60000); }
    catch(_){ if(w) w.close(); status('לא הצלחתי להביא את הקובץ מהמאגר. בדוק חיבור ונסה שוב.',true); }
  }

  /* ---- screen ---- */
  function status(t,bad){ const s=$('arStatus'); if(!s) return; s.hidden=!t; s.textContent=t||''; s.classList.toggle('bad',!!bad); }
  /* home: one folder per company; inside a company: its details and folders by kind of document */
  let view='home';
  const FOLDER='<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4.2l2 2h8.8A1.5 1.5 0 0 1 21 9.5v8A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5z"/></svg>';
  const count=id=>local(id).items.length+pendingList.filter(x=>x.coId===id).length;
  function enter(id){ cur=id; ls.set(CUR,cur); view='co'; filt={q:'',cat:'',mk:''}; draw(); pull(cur).then(draw); }
  function drawCos(){
    const box=$('arCos'); if(!box) return; box.textContent=''; box.className='ar-home'; const list=cos();
    if(cur&&!list.some(c=>c.id===cur)){ cur=null; view='home'; }
    if(view==='co'&&cur){ const c=list.find(x=>x.id===cur); const bc=el('nav','ar-crumb'); bc.setAttribute('aria-label','מיקום בארכיון');
      const back=el('button','py-btn','‹ כל החברות'); back.type='button'; back.onclick=()=>{ view='home'; draw(); }; bc.append(back,el('b',null,c.name)); box.appendChild(bc); return; }
    const g=el('div','ar-folders');
    list.forEach(c=>{ const b=el('button','ar-folder'); b.type='button'; b.setAttribute('aria-label','תיקיית '+c.name);
      const ic=el('span','ar-fi'); ic.innerHTML=FOLDER; b.appendChild(ic); b.appendChild(el('b',null,c.name));
      const n=count(c.id); b.appendChild(el('small',null,[c.hp?'ח.פ '+c.hp:'',c.tik?'תיק ניכויים '+c.tik:''].filter(Boolean).join(' · ')||'בלי ח.פ ותיק ניכויים'));
      b.appendChild(el('small','n',n?(n===1?'מסמך אחד':n+' מסמכים'):'ריקה'));
      b.onclick=()=>enter(c.id); g.appendChild(b); });
    const a=el('button','ar-folder add'); a.type='button'; a.appendChild(el('b',null,'+ חברה חדשה')); a.onclick=()=>{ $('arAdd').hidden=false; $('arNewName').focus(); }; g.appendChild(a);
    box.appendChild(g);
  }
  /* the company's details: name, ח.פ and deductions file, editable, kept with the company everywhere */
  function details(c){
    const k=el('div','py-card ar-det'); k.appendChild(el('h3',null,'פרטי החברה'));
    const g=el('div','ar-dg'); const f=(label,val,ph,num)=>{ const l=el('label','py-f'); l.appendChild(el('span',null,label)); const i=el('input'); i.value=val||''; i.placeholder=ph; if(num) i.inputMode='numeric'; l.appendChild(i); g.appendChild(l); return i; };
    const nm=f('שם החברה',c.name,'שם החברה'), hp=f('ח.פ',c.hp,'9 ספרות',true), tk=f('תיק ניכויים',c.tik,'9 ספרות',true);
    const note=el('p','sub'); note.setAttribute('role','status');
    const save=()=>{ const v={name:nm.value.trim()||c.name,hp:hp.value.replace(/\D/g,''),tik:tk.value.replace(/\D/g,'')}; hp.value=v.hp; tk.value=v.tik;
      const warn=[v.hp&&v.hp.length!==9?'ח.פ צריך 9 ספרות':'',v.tik&&v.tik.length!==9?'תיק ניכויים בדרך כלל 9 ספרות':''].filter(Boolean).join(' · ');
      if(v.name===c.name&&v.hp===(c.hp||'')&&v.tik===(c.tik||'')){ note.textContent=warn; return; }
      window.__mhPay.update(c.id,v); note.textContent=(warn?warn+' · ':'')+'נשמר'; drawCos(); };
    [nm,hp,tk].forEach(i=>{ i.addEventListener('change',save); i.addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); i.blur(); } }); });
    k.append(g,note); return k;
  }
  function folders(c){
    const all=pendingList.filter(x=>x.coId===c.id).map(x=>x.meta).concat(local(c.id).items);
    const cats=['שכר','חשבוניות וקבלות','בנק','רשויות','חוזים','אחר'];
    const g=el('div','ar-folders sub');
    const tile=(label,val,n)=>{ const b=el('button','ar-folder'+(filt.cat===val?' on':'')); b.type='button'; b.setAttribute('aria-pressed',String(filt.cat===val));
      const ic=el('span','ar-fi'); ic.innerHTML=FOLDER; b.append(ic,el('b',null,label),el('small','n',n===1?'מסמך אחד':n+' מסמכים')); b.onclick=()=>{ filt.cat=val; draw(); }; return b; };
    g.appendChild(tile('הכול','',all.length));
    cats.forEach(k=>{ const n=all.filter(x=>x.cat===k).length; if(n||k==='שכר'||k==='חשבוניות וקבלות') g.appendChild(tile(k,k,n)); });
    return g;
  }
  function picker(label,accept,cap,cls){
    const l=el('label','ar-pick'+(cls?' '+cls:'')); const i=el('input'); i.type='file'; i.hidden=true; if(accept) i.accept=accept; if(cap) i.setAttribute('capture','environment'); else i.multiple=true;
    i.onchange=()=>{ if(i.files.length) addFiles([...i.files],{src:cap?'camera':'upload'}); i.value=''; };
    l.appendChild(i); l.appendChild(el('span',null,label)); return l;
  }
  function drawCo(){
    const box=$('arCo'); if(!box) return; box.textContent='';
    if(inbox){ const k=el('div','py-card ar-inbox'); k.appendChild(el('h3',null,inbox.files.length+' קבצים ממתינים לארכיון'));
      k.appendChild(el('p','sub','בחר לאיזו חברה לשמור אותם:')); const row=el('div','py-cos');
      cos().forEach(c=>{ const b=el('button','py-chip'+(inbox.opt.guess===c.id?' guess':'')); b.type='button'; b.textContent=c.name; b.onclick=()=>{ const x=inbox; inbox=null; cur=c.id; ls.set(CUR,cur); view='co'; addFiles(x.files,{...x.opt,coId:c.id}); draw(); }; row.appendChild(b); });
      const no=el('button','py-btn','ביטול'); no.type='button'; no.onclick=()=>{ inbox=null; draw(); }; row.appendChild(no); k.appendChild(row); box.appendChild(k); }
    const c=cos().find(x=>x.id===cur);
    if(view!=='co'||!c){ if(!cos().length&&!inbox) box.appendChild(el('p','sub','מוסיפים חברה, ולכל חברה נפתחת תיקייה. אפשר להעלות אליה מסמכים מכל מכשיר.')); return; }
    box.appendChild(details(c)); box.appendChild(folders(c));
    const up=el('div','py-card ar-up'); up.appendChild(el('h3',null,'הוספת מסמכים ל'+c.name));
    up.appendChild(el('p','sub','מצלמים, בוחרים קבצים, גוררים או מדביקים. מהדק קורא כל מסמך, נותן לו שם לפי מה שמצא (תאריך, ספק, סוג, סכום) ושומר במאגר הפרטי.'));
    const row=el('div','ar-btns'); row.append(picker('צילום מסמך','image/*',true,'cam'),picker('בחירת קבצים','',false)); up.appendChild(row);
    const drop=el('div','lb-drop ar-drop'); drop.tabIndex=0; drop.setAttribute('role','note'); drop.textContent='אפשר גם לגרור לכאן קבצים, או להדביק (Ctrl+V) צילום מסך';
    drop.addEventListener('dragover',e=>{ e.preventDefault(); drop.classList.add('drag'); }); drop.addEventListener('dragleave',()=>drop.classList.remove('drag'));
    drop.addEventListener('drop',e=>{ e.preventDefault(); drop.classList.remove('drag'); if(e.dataTransfer.files.length) addFiles([...e.dataTransfer.files],{src:'upload'}); });
    up.appendChild(drop); box.appendChild(up);
    const lst=el('div','py-card'); lst.id='arList'; box.appendChild(lst); drawList();
  }
  const SRC={camera:'צולם',upload:'הועלה',mail:'מהמייל',payroll:'משכר'};
  function drawList(){
    const box=$('arList'); if(!box) return; box.textContent=''; const c=cos().find(x=>x.id===cur); if(!c) return;
    const ix=local(c.id), pend=pendingList.filter(x=>x.coId===c.id).map(x=>({...x.meta,pending:true})), work=working.filter(x=>x.coId===c.id);
    const all=pend.concat(ix.items);
    const head=el('div','py-acts'); head.style.marginTop='0'; head.appendChild(el('h3',null,'מסמכים · '+all.length)); head.appendChild(el('span','sp')); box.appendChild(head);
    const f=el('div','ar-filt');
    const qi=el('input'); qi.type='search'; qi.placeholder='חיפוש לפי שם, ספק או סכום'; qi.setAttribute('aria-label','חיפוש מסמכים'); qi.value=filt.q; qi.oninput=()=>{ filt.q=qi.value; drawRows(); };
    const cs=el('select'); cs.setAttribute('aria-label','סוג מסמך'); [['','כל הסוגים'],...[...new Set(all.map(x=>x.cat).filter(Boolean))].sort().map(x=>[x,x])].forEach(([v,t])=>{ const o=el('option',null,t); o.value=v; if(filt.cat===v) o.selected=true; cs.appendChild(o); }); cs.onchange=()=>{ filt.cat=cs.value; drawRows(); };
    const ms=el('select'); ms.setAttribute('aria-label','חודש'); [['','כל החודשים'],...[...new Set(all.map(x=>x.month).filter(Boolean))].sort().reverse().map(x=>[x,monthLabel(x)])].forEach(([v,t])=>{ const o=el('option',null,t); o.value=v; if(filt.mk===v) o.selected=true; ms.appendChild(o); }); ms.onchange=()=>{ filt.mk=ms.value; drawRows(); };
    f.append(qi,cs,ms); box.appendChild(f);
    const rows=el('div','ar-rows'); box.appendChild(rows);
    function drawRows(){
      rows.textContent='';
      work.forEach(w=>{ const r=el('div','ar-row busy'); r.appendChild(el('span','ar-ic','…')); const t=el('div','ar-t'); t.appendChild(el('b',null,w.orig)); t.appendChild(el('small',null,w.status)); r.appendChild(t); rows.appendChild(r); });
      const qq=filt.q.trim().toLowerCase();
      const list=all.filter(x=>(!filt.cat||x.cat===filt.cat)&&(!filt.mk||x.month===filt.mk)&&(!qq||[x.name,x.sup,x.total,x.num,x.orig].join(' ').toLowerCase().includes(qq)));
      if(!list.length&&!work.length){ rows.appendChild(el('p','sub',all.length?'אין מסמכים שמתאימים לחיפוש.':'עוד אין מסמכים לחברה הזו.')); return; }
      let lastM=null;
      list.forEach(x=>{ if(x.month!==lastM){ lastM=x.month; rows.appendChild(el('div','ar-m',monthLabel(x.month))); }
        const r=el('div','ar-row'+(x.pending?' pend':'')+(x.check?' chk':'')); r.appendChild(el('span','ar-ic',(x.ext||'').slice(0,4).toUpperCase()));
        const t=el('div','ar-t'); const tb=el('b',x.pending?null:'go',x.name); if(!x.pending){ tb.onclick=()=>viewItem(x); tb.title='צפייה'; } t.appendChild(tb);
        t.appendChild(el('small',null,[x.cat,dmy(x.date),x.total?Number(x.total).toLocaleString('he-IL',{minimumFractionDigits:2})+' ₪':'',SRC[x.src]||'',x.dev,size(x.size||0),x.pending?'ממתין לסנכרון':'',x.check?'כדאי לבדוק את השם':''].filter(Boolean).join(' · ')));
        r.appendChild(t);
        const acts=el('div','ar-acts');
        if(!x.pending){ const o=el('button','py-btn','צפייה'); o.type='button'; o.onclick=()=>viewItem(x); const d=el('button','py-btn','הורדה'); d.type='button'; d.onclick=()=>openItem(x,true); acts.append(o,d); }
        const rn=el('button','py-btn','שינוי שם'); rn.type='button'; rn.onclick=()=>{ t.textContent=''; const i=el('input','py-nmi'); i.value=x.name; i.setAttribute('aria-label','שם המסמך');
          const ok=el('button','py-btn dark','שמירה'); ok.type='button'; const go=async()=>{ const n=A.safeName(i.value); if(!n){ drawRows(); return; }
            if(x.pending){ const all=await qAll(); const it=all.find(y=>y.id===x.id); if(it){ it.meta.name=n; it.meta.check=false; await qPut(it); await refreshPending(); } draw(); return; }
            change(c.id,x,{name:n,check:false},'ארכיון: שם חדש '+n); };
          ok.onclick=go; i.onkeydown=e=>{ if(e.key==='Enter') go(); if(e.key==='Escape') drawRows(); }; t.append(i,ok); i.focus(); i.select(); };
        acts.appendChild(rn);
        const del=el('button','py-btn','מחיקה'); del.type='button'; let armed=false;
        del.onclick=async()=>{ if(!armed){ armed=true; del.textContent='ללחוץ שוב'; setTimeout(()=>{ armed=false; del.textContent='מחיקה'; },4000); return; }
          if(x.pending){ await qDel(x.id); await refreshPending(); draw(); return; } removeItem(c.id,x); };
        del.classList.add('keep','danger'); acts.append(window.__mhMenu([...acts.children,del],{label:'אפשרויות המסמך'})); r.appendChild(acts); rows.appendChild(r); });
    }
    drawRows();
  }
  function draw(){ if(!$('arCo')) return; const st=$('arSync'); if(st&&!st.dataset.on&&V()){ st.dataset.on='1'; V().badge(st); } drawCos(); drawCo(); }

  $('arAddOk').onclick=()=>{ const n=$('arNewName').value.trim(); if(!n){ $('arNewName').focus(); return; } const id=window.__mhPay.add(n,$('arNewId').value.replace(/\D/g,''),$('arNewTik').value.replace(/\D/g,''));
    $('arNewName').value=''; $('arNewId').value=''; $('arNewTik').value=''; $('arAdd').hidden=true; enter(id); };
  $('arAddNo').onclick=()=>{ $('arAdd').hidden=true; };
  $('arNewName').addEventListener('keydown',e=>{ if(e.key==='Enter') $('arAddOk').click(); });
  document.addEventListener('paste',e=>{ if($('s-arc').hidden) return; const fs=[...(e.clipboardData&&e.clipboardData.files||[])]; if(fs.length){ e.preventDefault(); if(view==='co'&&cur) addFiles(fs,{src:'upload',coId:cur}); else { inbox={files:fs,opt:{src:'upload'}}; draw(); } } });
  async function open(){ await refreshPending(); draw(); if(window.__mhPay&&window.__mhPay.pull) await window.__mhPay.pull();
    const list=cos(); if(cur&&!list.some(c=>c.id===cur)){ cur=null; view='home'; } draw(); for(const c of list){ await pull(c.id); } draw(); flush(); }
  document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible'&&!$('s-arc').hidden) open(); });
  window.addEventListener('online',()=>flush());
  /* from the mailbox: the files wait here until a company is chosen (the sender's name picks one when it matches) */
  function fromMail(files,client){ const g=cos().find(c=>client&&(String(client).includes(c.name)||c.name.includes(String(client)))); inbox={files,opt:{src:'mail',guess:g&&g.id}}; location.hash='arc'; open(); }
  { const b=$('toArc'); if(b) b.onclick=()=>{ const fs=window.__mhMerge&&window.__mhMerge.files?window.__mhMerge.files():[]; if(!fs.length) return; inbox={files:fs,opt:{src:'upload'}}; location.hash='arc'; open(); }; }
  /* payroll assigns a payslip to an employee after it was saved */
  async function setMeta(coId,item,patch){ if(item.pending){ const all=await qAll(); const it=all.find(y=>y.id===item.id); if(it){ Object.assign(it.meta,patch); await qPut(it); await refreshPending(); } draw(); return; } return change(coId,item,patch,'ארכיון: '+(patch.name||item.name)); }
  window.__mhArc={open,addFiles,fromMail,flush,itemsOf:id=>local(id).items,pending:()=>pendingList,pull,openItem,viewItem,setMeta,remove:async(coId,item)=>{ if(item.pending){ await qDel(item.id); await refreshPending(); draw(); return; } await removeItem(coId,item); }};
  refreshPending().then(()=>{ if(pendingList.length) flush(); });
  if(location.hash==='#arc') open();
})();
