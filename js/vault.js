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
      if(!tok()){ box.classList.add('warn'); box.appendChild(document.createTextNode('נשמר רק במכשיר הזה. כדי שיופיע בכל מכשיר, צריך לחבר את המפתח פעם אחת במכשיר הזה. '));
        const b=document.createElement('button'); b.type='button'; b.className='vault-go'; b.textContent='חיבור המפתח'; b.onclick=()=>{ location.hash='mail'; setTimeout(()=>{ const i=document.getElementById('mlToken'); if(i){ i.scrollIntoView({block:'center'}); i.focus(); } },200); };
        box.appendChild(b); if(S.pending) box.appendChild(document.createTextNode(' · '+S.pending+' ממתינים לסנכרון')); return; }
      if(S.busy){ box.classList.add('busy'); box.textContent='מסנכרן…'+(S.pending?' ('+S.pending+' ממתינים)':''); return; }
      if(S.err){ box.classList.add('bad'); box.textContent=S.err+(S.pending?' · '+S.pending+' ממתינים לסנכרון':''); return; }
      box.classList.add('ok'); box.textContent=(S.pending?S.pending+' ממתינים לסנכרון':'מסונכרן')+(S.last?' · עודכן '+hhmm(S.last):''); };
    subs.add(draw); draw(); return draw;
  }
  function setPending(n){ S.pending=n; emit(); }
  window.__mhVault={hasKey:()=>!!tok(),getJson,putJson,updateJson,putFile,getBlob,remove,badge,setPending,state:()=>S,on:f=>{ subs.add(f); return ()=>subs.delete(f); }};
})();
