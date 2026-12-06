(function(){
  /* Document analysis: every file read in depth on this computer; Claude reads the ones Mahdek is not sure about (when the office server is set up) */
  const $=id=>document.getElementById(id);
  const el=(t,c,x)=>{ const e=document.createElement(t); if(c) e.className=c; if(x!=null) e.textContent=x; return e; };
  const TOK='mahdek.mail.token'; const tok=()=>{ try{ return localStorage.getItem(TOK)||''; }catch(_){ return ''; } };
  const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem'}).format(new Date());
  const D=()=>window.__mh2;
  const fmt=x=>x==null||x===''?'':Number(x).toLocaleString('he-IL',{minimumFractionDigits:2,maximumFractionDigits:2});
  const num=s=>{ if(s==null) return null; const v=parseFloat(String(s).replace(/[^\d.\-]/g,'')); return isFinite(v)?v:null; };
  const isoOf=s=>{ s=String(s||'').trim(); let m=s.match(/^(\d{4})-(\d{2})-(\d{2})$/); if(m) return s; m=s.match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{2,4})$/); if(!m) return ''; let y=+m[3]; if(y<100) y+=2000; return `${y}-${String(+m[2]).padStart(2,'0')}-${String(+m[1]).padStart(2,'0')}`; };
  const dmy=iso=>iso?iso.split('-').reverse().join('.'):'';
  let docs=[];
  const FIELDS=[['sup','ספק'],['id','ח.פ / ע.מ'],['type','סוג המסמך'],['no','מספר'],['date','תאריך'],['before','לפני מע"מ'],['vat','מע"מ'],['rate','שיעור מע"מ %'],['zero','פטור / 0%'],['total','סה"כ לתשלום'],['alloc','מספר הקצאה'],['recip','לכבוד']];

  /* the office server (Claude) – optional */
  let server=null;
  async function serverUrl(){ if(server!==null) return server; try{ const r=await fetch('data/server.json',{cache:'no-store'}); const j=r.ok?await r.json():null; server=j&&/^https:\/\/[a-z0-9.-]+\.workers\.dev$/.test(j.url)?j.url:''; }catch(_){ server=''; } return server; }
  async function askClaude(d){
    const url=await serverUrl(); if(!url||!tok()||!d.canvas) return null;
    try{ const c=d.canvas, s=Math.min(1,1800/Math.max(c.width,c.height)), t=document.createElement('canvas'); t.width=Math.round(c.width*s); t.height=Math.round(c.height*s); t.getContext('2d').drawImage(c,0,0,t.width,t.height);
      const b64=t.toDataURL('image/jpeg',0.86).split(',')[1];
      const r=await fetch(url+'/check',{method:'POST',headers:{Authorization:'Bearer '+tok(),'X-Mime':'image/jpeg','Content-Type':'text/plain'},body:b64});
      const j=await r.json().catch(()=>({})); return r.ok&&j.result?j.result:null; }catch(_){ return null; }
  }

  function checksOf(d){
    const f=d.f, a={total:num(f.total),vat:num(f.vat),before:num(f.before),rate:num(f.rate),zero:num(f.zero)||0,date:isoOf(f.date),alloc:String(f.alloc||'').replace(/\D/g,''),amountsHow:d.how};
    if(d.edited){ const t=a.total,v=a.vat,b=a.before; a.amountsHow=(t!=null&&v!=null&&b!=null&&Math.abs(b+v+(a.zero||0)-t)<=0.05)?'consistent':(t!=null?'partial':''); }
    const dup=docs.find(x=>x!==d&&x.f.id&&x.f.id===f.id&&x.f.no&&x.f.no===f.no);
    let list=D().docChecks(a,{type:f.type,today:today(),supplierId:String(f.id||'').replace(/\D/g,''),dupOf:dup?dup.file.name:'',reg:d.reg});
    if(d.claudeNote) list=list.concat([{level:'warn',text:'Claude: '+d.claudeNote}]);
    if(D().personal&&D().personal(f.type)) list=[{level:'ok',text:'מסמך אישי – נבדק במחשב הזה בלבד'}];
    const lvl=list.some(x=>x.level==='bad')?'bad':list.some(x=>x.level==='warn')?'warn':'ok';
    return {list,lvl,a};
  }

  async function analyze(d){
    const M=D(); if(!M){ d.err='המנוע של מהדק לא נטען'; draw(); return; }
    try{
      if(!d.det) d.det=await M.detect(d.file,d.kind);
      try{ d.canvas=d.kind==='image'?await M.imageCanvas(d.file):await M.pdfCanvas(d.file); }catch(_){}
    }catch(e){ d.err='לא הצלחתי לקרוא את הקובץ'; d.busy=false; draw(); return; }
    if(!d.det){ d.err='לא נמצא טקסט במסמך'; d.busy=false; draw(); return; }
    relabel(); applyGiven(d); d.busy=false; draw();
    const good=d.how==='consistent'||d.how==='exempt';
    if(!(good&&d.f.date&&d.f.type&&d.conf!=='low')){ d.claudeBusy=true; draw(); const c=await askClaude(d); d.claudeBusy=false;
      if(c) mergeClaude(d,c); draw(); }
    const id=String(d.f.id||'').replace(/\D/g,''); if(id){ const r=await M.regInfo(id).catch(()=>null); if(r){ d.reg=r; if(!d.f.sup&&r.n) d.f.sup=r.n; } draw(); }
  }
  function relabel(){
    const M=D(), ready=docs.filter(x=>x.det&&!x.err); if(!ready.length) return;
    const out=M.labelBatch(ready.map(x=>x.det));
    ready.forEach((d,k)=>{ if(d.edited) return; const o=out[k], ev=d.det.ev, type=d.det.type||'';
      const recip=ev.ids.filter(x=>x.recip||x.cust).map(x=>x.id), sid=o.res&&o.res.id||'';
      const a=M.analyzeLines(ev.lines,{type,ids:[sid].concat(recip).filter(Boolean)});
      const keep=d.src||{};
      d.how=a.amountsHow; d.conf=o.conf&&o.conf.level;
      d.f=Object.assign({sup:o.res&&o.res.name||'',id:sid,type,no:d.det.num?String(d.det.num):'',date:dmy(a.date),before:fmt(a.before),vat:fmt(a.vat),rate:a.rate==null?'':String(a.rate),zero:a.zero?fmt(a.zero):'',total:fmt(a.total),alloc:a.alloc||'',recip:a.recipient||''},
        Object.fromEntries(Object.entries(d.f||{}).filter(([k])=>keep[k]==='claude')));
      d.src=Object.assign({},keep); });
  }
  /* a name you typed in the files screen wins */
  function applyGiven(d){ if(!d.given) return; const sup=String(d.given).split(' - ')[0].trim(); if(sup){ d.f.sup=sup; d.src.sup='me'; } }
  function mergeClaude(d,c){
    const set=(k,v)=>{ if(v==null||v==='') return; const cur=d.f[k]; if(!cur||d.conf==='low'||(['before','vat','total'].includes(k)&&!(d.how==='consistent'))){ d.f[k]=v; d.src[k]='claude'; } };
    set('sup',c.supplier); set('id',String(c.id||'').replace(/\D/g,'')); set('type',c.type); set('no',c.number); set('date',dmy(isoOf(c.date)));
    if(c.before_vat!=null) set('before',fmt(c.before_vat)); if(c.vat!=null) set('vat',fmt(c.vat)); if(c.total!=null) set('total',fmt(c.total));
    if(c.vat_rate!=null) set('rate',String(c.vat_rate)); if(c.zero_rated) set('zero',fmt(c.zero_rated)); set('alloc',String(c.allocation||'').replace(/\D/g,'')); set('recip',c.recipient);
    const b=num(d.f.before),v=num(d.f.vat),t=num(d.f.total); if(b!=null&&v!=null&&t!=null&&Math.abs(b+v+(num(d.f.zero)||0)-t)<=0.05) d.how='consistent';
    if(c.note) d.claudeNote=String(c.note).slice(0,160);
    d.claude=true;
  }

  function addFiles(list){
    [...list].forEach(file=>{ const n=file.name.toLowerCase(); const kind=/^image\//.test(file.type)||/\.(jpe?g|png|webp)$/.test(n)?'image':/\.pdf$/.test(n)||file.type==='application/pdf'?'pdf':''; if(!kind) return;
      const d={file,kind,busy:true,f:{},src:{}}; docs.push(d); });
    draw();
    (async()=>{ for(const d of docs.filter(x=>x.busy&&!x.started)){ d.started=true; await analyze(d); } })();
  }

  /* search: every word must match. Numbers match amounts (2620 = 2,620.00), document/ID/allocation numbers and dates;
     >5000, <1000, 1000-5000 filter by total; words match supplier, type, date, recipient, file name, checks and status */
  let query='';
  const digits=s=>String(s||'').replace(/[^\d]/g,'');
  /* search ignores quotes, gershayim, dashes and extra spaces: בע"מ = בעמ, ארצי finds "בזק ארצי בע"מ" */
  const sq=s=>String(s||'').toLowerCase().replace(/["'״׳`]/g,'').replace(/[‐-―\-_/\\|]+/g,' ').replace(/\s+/g,' ').trim();
  function docText(d){ if(d._txt!=null) return d._txt; const ev=d.det&&d.det.ev; const L=ev&&Array.isArray(ev.lines)?ev.lines:[];
    d._txtRaw=L.map(x=>String(x||'').replace(/\s+/g,' ').trim()).filter(Boolean); d._txt=d._txtRaw.map(sq); return d._txt; }
  function hay(d){ if(d.busy||d.err) return {text:sq(d.file.name+' '+(d.err||'')),doc:[],nums:[],ids:[],lvl:''};
    const ch=checksOf(d), f=d.f;
    const lvlWords={ok:'תקין תקינים',warn:'לבדיקה בדיקה',bad:'בעיה בעיות שגוי'}[ch.lvl];
    const text=sq([f.sup,f.id,f.type,f.no,f.date,f.recip,f.alloc,d.file.name,lvlWords,Object.values(d.src).includes('claude')?'claude':'',ch.list.map(x=>x.text).join(' '),d.reg&&d.reg.n,d.claudeNote].join(' '));
    return {text,doc:docText(d),nums:['total','before','vat','zero'].map(k=>num(f[k])).filter(x=>x!=null),ids:[f.no,f.id,f.alloc].map(digits).filter(Boolean),total:num(f.total)!=null?num(f.total):num(f.before)};
  }
  function matches(d){
    const words=qWords(); if(!words.length) return true; const H=hay(d); d._hit='';
    const inDoc=w=>{ const i=H.doc.findIndex(l=>l.includes(w)); if(i<0) return false; if(!d._hit) d._hit=d._txtRaw[i]; return true; };
    return words.every(w=>{
      const plain=!/[<>]/.test(w)&&!/^[\d,.]+(-[\d,.]+)?$/.test(w);
      if(plain) return H.text.includes(w)||inDoc(w);
      let m=w.match(/^([<>])=?([\d,.]+)$/); if(m){ const v=parseFloat(m[2].replace(/,/g,'')); return H.total!=null&&(m[1]==='>'?H.total>=v:H.total<=v); }
      m=w.match(/^([\d,.]+)-([\d,.]+)$/); if(m&&!/^\d{1,2}[.\/-]\d{1,2}/.test(w)){ const a=parseFloat(m[1].replace(/,/g,'')), b=parseFloat(m[2].replace(/,/g,'')); return H.total!=null&&H.total>=Math.min(a,b)&&H.total<=Math.max(a,b); }
      if(/^[\d,.]+$/.test(w)&&/\d/.test(w)){
        const v=parseFloat(w.replace(/,/g,'')), hasDec=/\.\d/.test(w);
        if(H.nums&&H.nums.some(x=>hasDec?Math.abs(x-v)<0.005:Math.floor(x)===v||Math.abs(x-v)<0.005)) return true;
        const dg=digits(w); if(dg.length>=3&&H.ids&&H.ids.some(x=>x.includes(dg))) return true;
        return H.text.includes(w)||inDoc(w);
      }
      return H.text.includes(w)||inDoc(w);
    });
  }
  function qWords(){ return sq(query).split(' ').filter(Boolean); }
  function shown(){ return docs.filter(matches); }
  function draw(){
    const box=$('anCards'); box.textContent='';
    const list=shown();
    list.forEach((d,i)=>box.appendChild(card(d,i)));
    if(docs.length&&!list.length) box.appendChild(el('p','an-none','לא נמצאו מסמכים שמתאימים לחיפוש.'));
    $('anSearch').hidden=!docs.length;
    $('anQn').textContent=query.trim()?`נמצאו ${list.length} מתוך ${docs.length}`:'';
    summary();
  }
  function card(d,i){
    const c=el('article','an-card'); const prev=el('div','an-prev'); c.appendChild(prev);
    if(d.canvas){ const s=Math.min(1,300/d.canvas.width), t=document.createElement('canvas'); t.width=Math.round(d.canvas.width*s); t.height=Math.round(d.canvas.height*s); t.getContext('2d').drawImage(d.canvas,0,0,t.width,t.height); prev.appendChild(t);
      prev.title='פתיחת המסמך'; prev.onclick=()=>{ const M=D(); if(M&&M.view) M.view(d.file,d.f.sup||d.file.name,d.kind); }; }
    const main=el('div','an-main'); c.appendChild(main);
    const top=el('div','an-top'); main.appendChild(top);
    if(d.busy){ top.appendChild(el('h3',null,d.file.name)); main.appendChild(el('p','an-busy','קורא את המסמך…')); return c; }
    if(query.trim()&&d._hit){ const p=el('p','an-hit'); p.appendChild(document.createTextNode('נמצא בתוך המסמך: '));
      const ws=qWords().filter(w=>!/^[<>]/.test(w)).map(w=>[...w].map(ch=>ch.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('["\'״׳]?'));
      const raw=d._hit.length>140?d._hit.slice(0,140)+'…':d._hit;
      if(ws.length){ const re=new RegExp('('+ws.join('|')+')','gi'); raw.split(re).forEach((part,k)=>{ p.appendChild(k%2?el('mark',null,part):document.createTextNode(part)); }); }
      else p.appendChild(document.createTextNode(raw));
      main.appendChild(p); }
    if(d.err){ top.appendChild(el('h3',null,d.file.name)); main.appendChild(el('p','an-busy',d.err)); return c; }
    const ch=checksOf(d); c.classList.add('st-'+ch.lvl);
    top.appendChild(el('h3',null,[d.f.sup,[d.f.type,d.f.no].filter(Boolean).join(' ')].filter(Boolean).join(' – ')||d.file.name));
    top.appendChild(el('span','an-pill '+ch.lvl,ch.lvl==='ok'?'✓ תקין':ch.lvl==='warn'?'⚠ לבדיקה':'✗ יש בעיה'));
    if(d.claudeBusy) top.appendChild(el('span','an-pill','Claude קורא…'));
    top.appendChild(el('small',null,d.file.name+(d.fromFiles?' · מהקבצים':'')));
    const g=el('div','an-grid'); main.appendChild(g);
    FIELDS.forEach(([k,label])=>{ if(k==='zero'&&!d.f.zero) return; const f=el('label','an-f'+(k==='total'?' an-tot':'')+(!d.f[k]&&['sup','type','date','total'].includes(k)?' miss':'')); const s=el('span',null,label); if(d.src[k]==='claude'){ s.appendChild(el('i',null,'Claude')); } f.appendChild(s);
      const inp=el('input'); inp.value=d.f[k]||''; if(['before','vat','total','zero','rate','id','alloc','no'].includes(k)) inp.inputMode='decimal';
      inp.onchange=()=>{ d.f[k]=inp.value.trim(); d.src[k]='me'; d.edited=true; draw(); }; f.appendChild(inp); g.appendChild(f); });
    const ul=el('ul','an-chk'); ch.list.forEach(x=>{ const li=el('li',x.level); li.appendChild(el('i',null,x.level==='ok'?'✓':x.level==='warn'?'!':'✗')); li.appendChild(el('span',null,x.text)); ul.appendChild(li); }); main.appendChild(ul);
    return c;
  }
  function summary(){
    const s=$('anSum'); s.hidden=!docs.length; s.textContent=''; if(!docs.length) return;
    const list=shown(), done=list.filter(d=>!d.busy&&!d.err), ch=done.map(checksOf), sum=k=>done.reduce((a,d)=>a+(num(d.f[k])||0),0);
    const add=(t,cls)=>{ const x=el('span',cls||null); x.innerHTML=t; s.appendChild(x); };
    add(`<b>${list.length}</b> מסמכים`+(query.trim()?' בחיפוש':'')+(list.length>done.length?` · ${list.length-done.length} בקריאה`:''));
    add(`לפני מע"מ <b>${fmt(sum('before'))}</b>`); add(`מע"מ <b>${fmt(sum('vat'))}</b>`); add(`סה"כ <b>${fmt(sum('total'))}</b>`);
    add(`<b>${ch.filter(x=>x.lvl==='ok').length}</b> תקינים`,'ok'); add(`<b>${ch.filter(x=>x.lvl==='warn').length}</b> לבדיקה`); add(`<b>${ch.filter(x=>x.lvl==='bad').length}</b> עם בעיה`,'bad');
    s.appendChild(el('span','sp'));
    const x=el('button','hm-link pri',query.trim()?`ייצוא לאקסל (${done.length})`:'ייצוא לאקסל'); x.type='button'; x.onclick=exportXlsx; s.appendChild(x);
    const c=el('button','hm-link','ניקוי'); c.type='button'; c.onclick=()=>{ docs=[]; query=''; $('anQ').value=''; draw(); }; s.appendChild(c);
  }
  async function exportXlsx(){
    try{ await window.__mhNeed('xlsx'); }catch(_){ return; }
    const rows=shown().filter(d=>!d.busy&&!d.err).map(d=>{ const ch=checksOf(d), f=d.f;
      const deduct=/חשבונית/.test(f.type||'')&&!ch.list.some(x=>x.level==='bad'&&/ניכוי|הקצאה|6 חודשים|כפול/.test(x.text));
      return {'קובץ':d.file.name,'ספק':f.sup,'ח.פ / ע.מ':f.id,'סוג':f.type,'מספר':f.no,'תאריך':f.date,'לפני מע"מ':num(f.before),'מע"מ':num(f.vat),'שיעור %':num(f.rate),'פטור / 0%':num(f.zero),'סה"כ':num(f.total),'מספר הקצאה':f.alloc,'לכבוד':f.recip,'ניתן לנכות מע"מ':deduct?'כן':'לא',
        'מצב':ch.lvl==='ok'?'תקין':ch.lvl==='warn'?'לבדיקה':'יש בעיה','הערות':ch.list.filter(x=>x.level!=='ok').map(x=>x.text).join(' · '),'מקור':Object.values(d.src).includes('claude')?'מהדק + Claude':'מהדק'}; });
    const ws=XLSX.utils.json_to_sheet(rows); ws['!cols']=[22,22,12,16,12,11,12,11,8,10,12,12,22,10,10,50,12].map(w=>({wch:w}));
    const wb=XLSX.utils.book_new(); wb.Workbook={Views:[{RTL:true}]}; XLSX.utils.book_append_sheet(wb,ws,'ניתוח');
    XLSX.writeFile(wb,`ניתוח מסמכים ${today()}.xlsx`);
  }
  let qt=0; $('anQ').addEventListener('input',e=>{ clearTimeout(qt); qt=setTimeout(()=>{ query=e.target.value; draw(); },120); });
  const drop=$('anDrop');
  $('anFile').addEventListener('change',e=>{ addFiles(e.target.files); e.target.value=''; });
  ['dragenter','dragover'].forEach(t=>drop.addEventListener(t,e=>{ e.preventDefault(); drop.classList.add('drag'); }));
  ['dragleave','drop'].forEach(t=>drop.addEventListener(t,e=>{ e.preventDefault(); drop.classList.remove('drag'); }));
  drop.addEventListener('drop',e=>addFiles(e.dataTransfer.files));
  serverUrl().then(u=>{ if(u) $('anSub').textContent+=' מסמך שמהדק לא בטוח בו נקרא גם על ידי Claude.'; });
  /* files handed over from the files screen, with what Mahdek already recognised there */
  function addPrepared(list){
    const have=new Set(docs.map(d=>d.file));
    list.forEach(x=>{ if(!x.file||have.has(x.file)) return; docs.push({file:x.file,kind:x.kind==='image'?'image':'pdf',det:x.det||null,given:x.label||'',busy:true,f:{},src:{},fromFiles:true}); });
    draw();
    (async()=>{ for(const d of docs.filter(x=>x.busy&&!x.started)){ d.started=true; await analyze(d); } })();
  }
  window.__mhAn={add:addFiles,addPrepared,docs:()=>docs};
})();
