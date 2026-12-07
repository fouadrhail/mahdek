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
  function badge(box){
    const draw=()=>{ if(!box.isConnected){ subs.delete(draw); return; } box.textContent=''; box.className='vault-st';
      if(!tok()){ box.classList.add('warn'); box.appendChild(document.createTextNode('לא מחובר: מה שתוסיף נשמר רק במכשיר הזה. '));
        const b=document.createElement('button'); b.type='button'; b.className='vault-go'; b.textContent='כניסה'; b.onclick=()=>login();
        box.appendChild(b); if(S.pending) box.appendChild(document.createTextNode(' · '+S.pending+' ממתינים לסנכרון')); return; }
      if(S.busy){ box.classList.add('busy'); box.textContent='מסנכרן…'+(S.pending?' ('+S.pending+' ממתינים)':''); return; }
      if(S.err){ box.classList.add('bad'); box.textContent=S.err+(S.pending?' · '+S.pending+' ממתינים לסנכרון':''); return; }
      box.classList.add('ok'); box.textContent=(S.pending?S.pending+' ממתינים לסנכרון':'מסונכרן')+(S.last?' · עודכן '+hhmm(S.last):''); };
    subs.add(draw); draw(); return draw;
  }
  function setPending(n){ S.pending=n; emit(); }

  /* ---- signing in like any app: the key is the password, kept by the phone's / browser's password manager (which clearing history leaves alone) ---- */
  async function check(t){ try{ const r=await fetch('https://api.github.com/repos/'+REPO,{headers:{Authorization:'Bearer '+t,Accept:'application/vnd.github+json'},cache:'no-store'}); return r.ok?'ok':r.status===401?'bad':'noaccess'; }catch(_){ return 'offline'; } }
  function keep(t){ try{ localStorage.setItem(TOK,t); }catch(_){} }
  let dlg=null;
  function login(){
    if(!dlg){
      dlg=document.createElement('dialog'); dlg.className='vlogin'; dlg.setAttribute('aria-labelledby','vlT');
      dlg.innerHTML='<form id="vlForm" action="#" autocomplete="on"><h2 id="vlT">כניסה למהדק</h2>'+
        '<p>כדי שהשכר, הארכיון והדואר יהיו זהים בכל מכשיר. אחרי הכניסה הדפדפן יציע לשמור את הסיסמה – כדאי לאשר, ואז הכניסה הבאה אוטומטית, גם אחרי מחיקת היסטוריה.</p>'+
        '<label>שם משתמש<input name="username" id="vlUser" autocomplete="username" value="מהדק" spellcheck="false"></label>'+
        '<label>סיסמה (מפתח הגישה, github_pat_…)<input name="password" id="vlPass" type="password" autocomplete="current-password" spellcheck="false" required></label>'+
        '<p class="vl-msg" id="vlMsg" role="status"></p>'+
        '<div class="vl-acts"><button type="submit" class="py-btn dark" id="vlGo">כניסה</button><button type="button" class="py-btn" id="vlNo">המשך בלי כניסה</button></div></form>';
      document.body.appendChild(dlg);
      const f=dlg.querySelector('form'), msg=dlg.querySelector('#vlMsg');
      dlg.querySelector('#vlNo').onclick=()=>{ try{ sessionStorage.setItem('mahdek.skipLogin','1'); }catch(_){} dlg.close(); };
      f.addEventListener('submit',async e=>{ e.preventDefault(); const t=dlg.querySelector('#vlPass').value.trim(); if(!t) return;
        msg.textContent='בודק…'; const r=await check(t);
        if(r==='bad'){ msg.textContent='הסיסמה לא התקבלה. אולי פג התוקף של המפתח: אפשר ליצור חדש ב־GitHub.'; return; }
        if(r==='noaccess'){ msg.textContent='המפתח תקין, אבל אין לו גישה למאגר הפרטי mahdek-mail.'; return; }
        keep(t); msg.textContent=r==='offline'?'נשמר. אין חיבור כרגע, הסנכרון יתחיל כשיחזור.':'מחובר.';
        try{ if(window.PasswordCredential) await navigator.credentials.store(new PasswordCredential({id:dlg.querySelector('#vlUser').value||'מהדק',password:t,name:'מהדק'})); }catch(_){}
        setTimeout(()=>location.reload(),600); });
    }
    dlg.querySelector('#vlMsg').textContent=''; dlg.showModal(); setTimeout(()=>dlg.querySelector('#vlPass').focus(),50);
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
  window.addEventListener('load',()=>setTimeout(autoLogin,400));
  window.__mhVault={login,hasKey:()=>!!tok(),getJson,putJson,updateJson,putFile,getBlob,remove,badge,setPending,state:()=>S,on:f=>{ subs.add(f); return ()=>subs.delete(f); }};
})();
