/* Vault: the owner's private repo (fouadrhail/mahdek-mail) as Mahdek's shared storage, so every device sees the same payroll and archive.
   It uses the same key as the mailbox (kept only in this browser). Without a key everything stays on this device and waits. */
(function(){
  const REPO='fouadrhail/mahdek-mail', TOK='mahdek.mail.token';
  const tok=()=>{ try{ return localStorage.getItem(TOK)||''; }catch(_){ return ''; } };
  const enc=p=>String(p).split('/').map(encodeURIComponent).join('/');
  const url=p=>`https://api.github.com/repos/${REPO}/contents/${enc(p)}`;
  const H=acc=>({Authorization:'Bearer '+tok(),Accept:acc||'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'});
  const dec64=b=>new TextDecoder().decode(Uint8Array.from(atob(String(b).replace(/\n/g,'')),c=>c.charCodeAt(0)));
  const enc64=s=>{ const u=new TextEncoder().encode(s); let b=''; for(let i=0;i<u.length;i+=0x8000) b+=String.fromCharCode(...u.subarray(i,i+0x8000)); return btoa(b); };
  const blob64=b=>new Promise((ok,no)=>{ const r=new FileReader(); r.onload=()=>ok(String(r.result).split(',')[1]||''); r.onerror=()=>no(r.error); r.readAsDataURL(b); });

  /* sync state, shown as a small line in payroll and the archive */
  const S={busy:0,last:0,err:'',pending:0}; const subs=new Set();
  const emit=()=>subs.forEach(f=>{ try{ f(S); }catch(_){} });
  function fail(r){ const e=new Error('http '+r.status); e.status=r.status; return e; }
  function note(e){ if(!e) return; S.err=e.status===401?'המפתח לא התקבל או שפג תוקפו':e.status===403||e.status===404?'למפתח אין הרשאת כתיבה למאגר הפרטי':'אין חיבור כרגע. ננסה שוב'; }
  async function run(fn){ S.busy++; emit(); try{ const r=await fn(); S.err=''; S.last=Date.now(); return r; }catch(e){ note(e); throw e; } finally{ S.busy--; emit(); } }

  async function meta(path){ const r=await fetch(url(path),{headers:H(),cache:'no-store'}); if(r.status===404) return null; if(!r.ok) throw fail(r); return r.json(); }
  async function getJson(path){ return run(async()=>{
    const j=await meta(path); if(!j) return {data:null,sha:null};
    let txt=j.content&&j.encoding==='base64'?dec64(j.content):'';
    if(!txt){ const r=await fetch(url(path),{headers:H('application/vnd.github.raw'),cache:'no-store'}); if(!r.ok) throw fail(r); txt=await r.text(); }  /* files over 1 MB come without content */
    return {data:JSON.parse(txt),sha:j.sha}; }); }
  async function putRaw(path,b64,message,sha){
    const r=await fetch(url(path),{method:'PUT',headers:{...H(),'Content-Type':'application/json'},body:JSON.stringify({message,content:b64,...(sha?{sha}:{})})});
    if(!r.ok) throw fail(r); return (await r.json()).content.sha; }
  const putJson=(path,data,message,sha)=>run(()=>putRaw(path,enc64(JSON.stringify(data,null,1)),message,sha));
  /* read, change, write; when another device wrote in between, read again and redo the change */
  async function updateJson(path,fn,message){
    for(let i=0;i<5;i++){
      const {data,sha}=await getJson(path); const next=fn(data);
      try{ const s=await putJson(path,next,message,sha); return {data:next,sha:s}; }
      catch(e){ if(e.status===409||e.status===422){ await new Promise(r=>setTimeout(r,300+Math.random()*700)); continue; } throw e; }
    }
    throw new Error('conflict');
  }
  async function putFile(path,blob,message){ return run(async()=>{
    const b64=await blob64(blob);
    try{ return await putRaw(path,b64,message); }
    catch(e){ if(e.status!==422&&e.status!==409) throw e; const m=await meta(path); return putRaw(path,b64,message,m&&m.sha); } }); }
  async function getBlob(path){ return run(async()=>{ const r=await fetch(url(path),{headers:H('application/vnd.github.raw'),cache:'no-store'}); if(!r.ok) throw fail(r); return r.blob(); }); }
  async function remove(path,sha,message){ return run(async()=>{
    if(!sha){ const m=await meta(path); sha=m&&m.sha; } if(!sha) return;
    const r=await fetch(url(path),{method:'DELETE',headers:{...H(),'Content-Type':'application/json'},body:JSON.stringify({message,sha})});
    if(!r.ok&&r.status!==404) throw fail(r); }); }

  /* the status line */
  const hhmm=t=>new Date(t).toLocaleTimeString('he-IL',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Jerusalem'});
  /* refresh: fetch the newest version of Mahdek and the newest data, like closing and opening the app */
  async function refresh(btn){ if(btn){ btn.disabled=true; btn.textContent='מרענן…'; }
    try{ const reg=navigator.serviceWorker&&await navigator.serviceWorker.getRegistration(); if(reg){ await Promise.race([reg.update(),new Promise(r=>setTimeout(r,4000))]); } }catch(_){}
    setTimeout(()=>location.reload(),300); }
  const refBtn=()=>{ const b=document.createElement('button'); b.type='button'; b.className='vault-go ref'; b.textContent='↻ רענון'; b.title='טוען את הגרסה והנתונים הכי חדשים'; b.onclick=()=>refresh(b); return b; };
  function badge(box){
    const draw=()=>{ if(!box.isConnected){ subs.delete(draw); return; } box.textContent=''; box.className='vault-st';
      if(!tok()){ box.classList.add('warn'); box.appendChild(document.createTextNode('לא מחובר: מה שתוסיף נשמר רק במכשיר הזה. '));
        const b=document.createElement('button'); b.type='button'; b.className='vault-go'; b.textContent='כניסה'; b.onclick=()=>login();
        box.appendChild(b); if(S.pending) box.appendChild(document.createTextNode(' · '+S.pending+' ממתינים לסנכרון')); box.appendChild(refBtn()); return; }
      if(S.busy){ box.classList.add('busy'); box.textContent='מסנכרן…'+(S.pending?' ('+S.pending+' ממתינים)':''); return; }
      if(S.err){ box.classList.add('bad'); box.textContent=S.err+(S.pending?' · '+S.pending+' ממתינים לסנכרון':''); }
      else{ box.classList.add('ok'); box.textContent=(S.pending?S.pending+' ממתינים לסנכרון':'מסונכרן')+(S.last?' · עודכן '+hhmm(S.last):''); }
      const pb=document.createElement('button'); pb.type='button'; pb.className='vault-go'; pb.textContent='חיבור מכשיר נוסף'; pb.onclick=()=>pair();       const sb=document.createElement('button'); sb.type='button'; sb.className='vault-go'; sb.textContent='שמירת הסיסמה בדפדפן'; sb.title='כדי שהכניסה תחזור לבד גם אחרי מחיקת היסטוריה'; sb.onclick=()=>login(tok(),'לוחצים "שמירת הסיסמה" ומאשרים כשהדפדפן שואל.'); box.appendChild(refBtn()); box.appendChild(window.__mhMenu?window.__mhMenu([pb,sb],{label:'אפשרויות סנכרון'}):(box.append(pb,sb),document.createTextNode(''))); };
    subs.add(draw); draw(); return draw;
  }
  function setPending(n){ S.pending=n; emit(); }

  /* ---- signing in like any app: the key is the password, kept by the phone's / browser's password manager (which clearing history leaves alone) ---- */
  async function check(t){ try{ const r=await fetch('https://api.github.com/repos/'+REPO,{headers:{Authorization:'Bearer '+t,Accept:'application/vnd.github+json'},cache:'no-store'}); return r.ok?'ok':r.status===401?'bad':'noaccess'; }catch(_){ return 'offline'; } }
  function keep(t){ try{ localStorage.setItem(TOK,t); }catch(_){} try{ if(navigator.storage&&navigator.storage.persist) navigator.storage.persist(); }catch(_){} }
  let dlg=null;
  function login(prefill,note){
    if(!dlg){
      dlg=document.createElement('dialog'); dlg.className='vlogin'; dlg.setAttribute('aria-labelledby','vlT');
      dlg.innerHTML='<form id="vlForm" action="#" autocomplete="on"><h2 id="vlT">כניסה למהדק</h2>'+
        '<p>פעם אחת בכל מכשיר, כדי שהשכר, הארכיון, המשימות והדואר יהיו זהים בכל מקום. הכי קל: במחשב לוחצים "חיבור מכשיר נוסף", וכאן סורקים.</p>'+
        '<button type="button" class="py-btn dark vl-scan" id="vlScan">סריקת קוד מהמחשב (בלי סיסמה)</button><div class="vl-cam" id="vlCam" hidden><video id="vlVid" playsinline muted></video></div><p class="vl-msg" id="vlMsg" role="status"></p><p class="vl-or">או עם סיסמה:</p>'+
        '<label>שם משתמש<input name="username" id="vlUser" autocomplete="username" value="מהדק" spellcheck="false"></label>'+
        '<label>סיסמה (מפתח הגישה, github_pat_…)<input name="password" id="vlPass" type="password" autocomplete="current-password" spellcheck="false" required></label>'+
        '<div class="vl-acts"><button type="submit" class="py-btn" id="vlGo">כניסה</button><button type="button" class="py-btn" id="vlNo">המשך בלי כניסה</button></div></form>';
      document.body.appendChild(dlg);
      const f=dlg.querySelector('form'), msg=dlg.querySelector('#vlMsg');
      dlg.querySelector('#vlScan').onclick=()=>scan(msg);
      dlg.addEventListener('close',stopCam);
      dlg.querySelector('#vlNo').onclick=()=>{ try{ sessionStorage.setItem('mahdek.skipLogin','1'); }catch(_){} dlg.close(); };
      f.addEventListener('submit',async e=>{ e.preventDefault(); const t=dlg.querySelector('#vlPass').value.trim(); if(!t) return;
        msg.textContent='בודק…'; const r=await check(t);
        if(r==='bad'){ msg.textContent='הסיסמה לא התקבלה. אולי פג התוקף של המפתח: אפשר ליצור חדש ב־GitHub.'; return; }
        if(r==='noaccess'){ msg.textContent='המפתח תקין, אבל אין לו גישה למאגר הפרטי mahdek-mail.'; return; }
        keep(t); msg.textContent=r==='offline'?'נשמר. אין חיבור כרגע, הסנכרון יתחיל כשיחזור.':'מחובר.';
        try{ if(window.PasswordCredential) await navigator.credentials.store(new PasswordCredential({id:dlg.querySelector('#vlUser').value||'מהדק',password:t,name:'מהדק'})); }catch(_){}
        setTimeout(()=>location.reload(),600); });
    }
    dlg.querySelector('#vlMsg').textContent=note||''; if(prefill) dlg.querySelector('#vlPass').value=prefill;
    dlg.querySelector('#vlGo').textContent=prefill?'שמירת הסיסמה':'כניסה';
    if(!dlg.open) dlg.showModal(); setTimeout(()=>(prefill?dlg.querySelector('#vlGo'):dlg.querySelector('#vlPass')).focus(),50);
  }
  /* connecting another device without typing: this device shows a QR code, the phone's camera opens Mahdek already signed in.
     The key travels only inside the link's # part (never sent to any server) and the code disappears after a minute. */
  let pdlg=null, pT=0;
  async function pair(){
    const t=tok(); if(!t) return login();
    if(!pdlg){ pdlg=document.createElement('dialog'); pdlg.className='vlogin';
      pdlg.innerHTML='<h2>חיבור מכשיר נוסף</h2><p>בטלפון: פותחים את מהדק מהאייקון במסך הבית ← כניסה ← <b>סריקת קוד מהמחשב</b>, ומכוונים לקוד. אפשר גם לסרוק במצלמה הרגילה של הטלפון. הקוד נעלם אחרי דקה.</p><div class="vl-qr" id="vlQr" role="img" aria-label="קוד QR לחיבור הטלפון"></div><p class="vl-msg" id="vlQm"></p><div class="vl-acts"><button type="button" class="py-btn" id="vlQx">סגירה</button></div>';
      document.body.appendChild(pdlg); const close=()=>{ clearTimeout(pT); pdlg.querySelector('#vlQr').textContent=''; pdlg.close(); };
      pdlg.querySelector('#vlQx').onclick=close; pdlg.addEventListener('close',()=>{ clearTimeout(pT); pdlg.querySelector('#vlQr').textContent=''; }); }
    const box=pdlg.querySelector('#vlQr'), m=pdlg.querySelector('#vlQm'); box.textContent=''; m.textContent='';
    if(!pdlg.open) pdlg.showModal();
    const link=location.origin+location.pathname+'#pair='+encodeURIComponent(t);
    try{ await window.__mhNeed('qr'); new window.QRCode(box,{text:link,width:240,height:240,colorDark:'#141413',colorLight:'#ffffff',correctLevel:window.QRCode.CorrectLevel.L}); }
    catch(_){ m.textContent='לא הצלחתי ליצור את הקוד. בדוק חיבור לאינטרנט ונסה שוב.'; return; }
    clearTimeout(pT); pT=setTimeout(()=>{ if(pdlg.open) pdlg.close(); },60000);
  }
  /* scanning the code inside the installed app itself (an iPhone home-screen app does not share Safari's memory) */
  let cam=null, camT=0;
  function stopCam(){ clearTimeout(camT); if(cam){ cam.getTracks().forEach(t=>t.stop()); cam=null; } const b=document.getElementById('vlCam'); if(b) b.hidden=true; }
  async function scan(msg){
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){ msg.textContent='במכשיר הזה אין גישה למצלמה מתוך מהדק.'; return; }
    msg.textContent='פותח מצלמה…';
    try{ await window.__mhNeed('jsqr'); }catch(_){ msg.textContent='לא הצלחתי לטעון את קורא הקודים. בדוק חיבור לאינטרנט.'; return; }
    try{ cam=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false}); }
    catch(_){ msg.textContent='לא התקבלה הרשאה למצלמה. אפשר לאשר אותה בהגדרות של הטלפון ולנסות שוב.'; return; }
    const box=document.getElementById('vlCam'), v=document.getElementById('vlVid'); box.hidden=false; v.srcObject=cam; try{ await v.play(); }catch(_){}
    msg.textContent='מכוונים את המצלמה לקוד שעל מסך המחשב (במחשב: שכר ← חיבור מכשיר נוסף).';
    const c=document.createElement('canvas'), g=c.getContext('2d',{willReadFrequently:true});
    const tick=async()=>{ if(!cam) return;
      if(v.videoWidth){ const w=Math.min(800,v.videoWidth), h=Math.round(v.videoHeight*w/v.videoWidth); c.width=w; c.height=h; g.drawImage(v,0,0,w,h);
        const r=window.jsQR(g.getImageData(0,0,w,h).data,w,h,{inversionAttempts:'dontInvert'});
        const m=r&&/#pair=([^\s]+)/.exec(r.data||'');
        if(m){ stopCam(); const t=decodeURIComponent(m[1]); msg.textContent='בודק…'; const ok=await check(t);
          if(ok==='bad'||ok==='noaccess'){ msg.textContent='הקוד לא תקין או שפג תוקפו. צור קוד חדש במחשב ונסה שוב.'; return; }
          keep(t); try{ if(navigator.storage&&navigator.storage.persist) await navigator.storage.persist(); }catch(_){}
          msg.textContent='מחובר! מהדק נטען מחדש…'; setTimeout(()=>location.reload(),700); return; } }
      camT=setTimeout(tick,180); };
    tick();
  }
  /* arriving from the QR code */
  async function fromPair(){
    const h=location.hash; if(!h.startsWith('#pair=')) return false;
    const t=decodeURIComponent(h.slice(6)); try{ history.replaceState(null,'',location.pathname+'#home'); }catch(_){}
    if(!t) return true; const r=await check(t);
    if(r==='bad'||r==='noaccess'){ login('', 'הקוד לא תקין או שפג תוקפו. נסה לסרוק קוד חדש.'); return true; }
    keep(t); login(t,'מחובר! עכשיו לוחצים "שמירת הסיסמה" ומאשרים כשהטלפון שואל, כדי שיזכור גם אחרי מחיקת היסטוריה.'); return true;
  }
  /* after the browser was cleared: Chrome and Android sign in again from the saved password, without typing */
  async function autoLogin(){
    if(tok()) return;
    if(window.PasswordCredential&&navigator.credentials){
      try{ const c=await navigator.credentials.get({password:true,mediation:'optional'});
        if(c&&c.password&&await check(c.password)!=='bad'){ keep(c.password); location.reload(); return; } }catch(_){} }
    /* not signed in: the sign-in screen opens by itself, once per visit (skipping it keeps working on this device only) */
    let skip=false; try{ skip=sessionStorage.getItem('mahdek.skipLogin')==='1'; }catch(_){}
    if(!skip) login();
  }
  window.addEventListener('load',()=>setTimeout(async()=>{ if(!(await fromPair())) autoLogin(); },400));

  /* ---- mirrors: small things kept in this browser (tasks, mail marks, what Mahdek learned) copied to sync/<name>.json,
     merged item by item with the other devices: the newer change of an item wins, a deletion wins over older edits ---- */
  const MIR=[]; let quiet=false;
  function mirror(name,key,toMap,fromMap){ MIR.push({name,key,toMap,fromMap}); }
  const BASE='mahdek.sync.base.';
  const J=x=>JSON.stringify(x===undefined?null:x);
  async function syncOne(m){
    let local={}; try{ local=m.toMap(JSON.parse(localStorage.getItem(m.key)||'null'))||{}; }catch(_){ local={}; }
    let base=null; try{ base=JSON.parse(localStorage.getItem(BASE+m.name)||'null'); }catch(_){}
    const first=!base; base=base||{}; const now=new Date().toISOString(), old='0';
    const res=await updateJson('sync/'+m.name+'.json',R=>{
      R=R&&R.items?R:{v:1,items:{},gone:{}};
      Object.entries(local).forEach(([id,v])=>{ if(J(v)!==J(base[id])||first){ const at=first?old:now; const r=R.items[id], g=R.gone[id];
        if(first&&(r||g)) return;  /* this device never synced: what the others did is newer than its old copy */
        if(!r||at>=String(r.at||'')) { R.items[id]={v,at}; delete R.gone[id]; } } });
      if(!first) Object.keys(base).forEach(id=>{ if(!(id in local)){ delete R.items[id]; R.gone[id]=now; } });
      Object.entries(R.gone).forEach(([id,t])=>{ if(R.items[id]&&String(R.items[id].at)<=t) delete R.items[id]; });
      return R; },'סנכרון: '+m.name);
    const map={}; Object.entries(res.data.items).forEach(([id,x])=>{ map[id]=x.v; });
    quiet=true; try{ localStorage.setItem(m.key,JSON.stringify(m.fromMap(map))); localStorage.setItem(BASE+m.name,JSON.stringify(map)); }catch(_){} quiet=false;
    if(J(map)!==J(local)) window.dispatchEvent(new CustomEvent('mh:synced',{detail:{name:m.name,key:m.key}}));
  }
  let mirT=0, mirBusy=false;
  async function syncAll(){ if(!tok()||mirBusy) return; mirBusy=true; try{ for(const m of MIR){ try{ await syncOne(m); }catch(_){} } } finally{ mirBusy=false; } }
  const soon=()=>{ clearTimeout(mirT); mirT=setTimeout(syncAll,1500); };
  /* every write to a mirrored key schedules a sync (the modules keep writing to localStorage as before) */
  try{ const set=Storage.prototype.setItem; Storage.prototype.setItem=function(k,v){ set.call(this,k,v); if(!quiet&&this===window.localStorage&&MIR.some(m=>m.key===k)) soon(); }; }catch(_){}
  window.addEventListener('load',()=>setTimeout(syncAll,1200));
  document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible') syncAll(); });
  window.addEventListener('online',syncAll);

  /* what is mirrored */
  const byId=(arr,k)=>Object.fromEntries((Array.isArray(arr)?arr:[]).filter(Boolean).map(x=>[k(x),x]));
  mirror('tasks','mahdek.tasks.v1',a=>byId(a,t=>String(t.id)),m=>Object.values(m).sort((a,b)=>(+a.order||0)-(+b.order||0)));
  mirror('mail-done','mahdek.mail.done.v1',a=>Object.fromEntries((Array.isArray(a)?a:[]).map(k=>[k,1])),m=>Object.keys(m));
  mirror('learned','mahdek.learned.v1',o=>{ o=o||{}; const r={}; Object.entries(o.ids||{}).forEach(([k,v])=>{ r['i:'+k]=v; }); Object.entries(o.domains||{}).forEach(([k,v])=>{ r['d:'+k]=v; }); return r; },
    m=>{ const o={ids:{},domains:{}}; Object.entries(m).forEach(([k,v])=>{ if(k.startsWith('i:')) o.ids[k.slice(2)]=v; else if(k.startsWith('d:')) o.domains[k.slice(2)]=v; }); return o; });
  mirror('lessons','mahdek.lessons.v1',a=>byId(a,x=>String(x.name||'')+'|'+String(x.id||'')),m=>Object.values(m).sort((a,b)=>String(a.at||'').localeCompare(String(b.at||''))).slice(-300));
  window.__mhVault={login,pair,syncAll,hasKey:()=>!!tok(),getJson,putJson,updateJson,putFile,getBlob,remove,badge,setPending,state:()=>S,on:f=>{ subs.add(f); return ()=>subs.delete(f); }};
})();
