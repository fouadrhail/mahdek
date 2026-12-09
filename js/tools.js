(function(){
  const $=id=>document.getElementById(id);

  /* Tabs */
  let lastFiles='join';
  function show(t){
    if(t==='home'||t==='mail'||t==='lab'||!t) t='join';
    const sec=(!t||t==='home')?'home':t==='tasks'?'tasks':t==='mail'?'mail':t==='lab'?'lab':t==='an'?'an':t==='pay'?'pay':t==='arc'?'arc':t==='rec'?'rec':'files';
    ['home','files','tasks','mail','an','pay','arc','rec','lab'].forEach(k=>{$('s-'+k).hidden=k!==sec;$('m-'+k).setAttribute('aria-selected',String(k===sec));});
    if(sec!=='files'){ document.body.dataset.tab=sec; ['merge','convert','edit','sign'].forEach(k=>{$('p-'+k).hidden=true;}); return; }
    const key=t==='files'||t==='convert'?'convert':t==='pages'?'edit':t==='sign'?'sign':'merge';
    lastFiles=t&&key!=='merge'?t:'join';
    document.body.dataset.tab=key;
    ['merge','convert','edit','sign'].forEach(k=>{$('p-'+k).hidden=k!==key;$('t-'+k).setAttribute('aria-selected',String(k===key));});
  }
  $('m-files').addEventListener('click',()=>{location.hash=lastFiles;show(lastFiles);});
  $('m-home').addEventListener('click',()=>{location.hash='home';show('home');});
  $('m-tasks').addEventListener('click',()=>{location.hash='tasks';show('tasks');});
  $('m-mail').addEventListener('click',()=>{location.hash='mail';show('mail');});
  $('m-an').addEventListener('click',()=>{location.hash='an';show('an');});
  $('m-rec').addEventListener('click',()=>{location.hash='rec';show('rec');});
  $('m-pay').addEventListener('click',()=>{location.hash='pay';show('pay'); if(window.__mhPay) window.__mhPay.open();});
  $('m-arc').addEventListener('click',()=>{location.hash='arc';show('arc'); if(window.__mhArc) window.__mhArc.open();});
  $('m-lab').addEventListener('click',()=>{location.hash='lab';show('lab'); if(window.__mhLab) window.__mhLab.load(true);});
  $('t-merge').addEventListener('click',()=>{location.hash='join';show('join');});
  $('t-convert').addEventListener('click',()=>{location.hash='files';show('files');});
  $('t-edit').addEventListener('click',()=>{location.hash='pages';show('pages');});
  $('t-sign').addEventListener('click',()=>{location.hash='sign';show('sign');});
  /* the main bar: the tools used every day, the rest under "עוד" */
  (function(){
    const nav=document.querySelector('.mainnav'); if(!nav) return;
    ['m-pay','m-arc','m-files','m-rec'].forEach(id=>{ const b=$(id); if(b) nav.appendChild(b); });
    const wrap=document.createElement('div'); wrap.className='navmore';
    const more=document.createElement('button'); more.type='button'; more.id='m-more'; more.setAttribute('aria-haspopup','true'); more.setAttribute('aria-expanded','false');
    more.innerHTML='<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg><span>עוד</span>';
    const menu=document.createElement('div'); menu.className='navmenu'; menu.hidden=true;
    ['m-tasks','m-an'].forEach(id=>{ const b=$(id); if(b) menu.appendChild(b); });
    wrap.append(more,menu); nav.appendChild(wrap);
    const close=()=>{ menu.hidden=true; more.setAttribute('aria-expanded','false'); };
    more.addEventListener('click',e=>{ e.stopPropagation(); menu.hidden=!menu.hidden; more.setAttribute('aria-expanded',String(!menu.hidden)); });
    menu.addEventListener('click',close); document.addEventListener('click',e=>{ if(!wrap.contains(e.target)) close(); });
    document.addEventListener('keydown',e=>{ if(e.key==='Escape') close(); });
    const mark=()=>{ const on=[...menu.querySelectorAll('button')].find(b=>b.getAttribute('aria-selected')==='true'); more.classList.toggle('on',!!on);
      let t='עוד'; if(on){ const k=on.cloneNode(true); k.querySelectorAll('.nbadge').forEach(x=>x.remove()); t=k.textContent.trim(); } more.querySelector('span').textContent=t; };
    new MutationObserver(mark).observe(menu,{subtree:true,attributes:true,attributeFilter:['aria-selected']}); setTimeout(mark,0);
  })();
  /* the side column (rates, markets, reporting dates) is folded until opened; each device remembers */
  (function(){
    const t=$('sideTog'), b=$('sideBody'); if(!t||!b) return; const K='mahdek.side.open';
    const set=o=>{ b.hidden=!o; t.setAttribute('aria-expanded',String(o)); document.body.classList.toggle('side-off',!o); try{ localStorage.setItem(K,o?'1':'0'); }catch(_){} };
    let o=false; try{ o=localStorage.getItem(K)==='1'; }catch(_){} set(o);
    t.addEventListener('click',()=>set(b.hidden));
  })();
  window.addEventListener('hashchange',()=>show(location.hash.slice(1)));
  show(location.hash.slice(1));

  /* Libraries load only when a conversion needs them */
  const CDN='https://cdnjs.cloudflare.com/ajax/libs/';
  const LIB={
    pdfjs:[CDN+'pdf.js/3.11.174/pdf.worker.min.js',CDN+'pdf.js/3.11.174/pdf.min.js'],
    mammoth:[CDN+'mammoth/1.6.0/mammoth.browser.min.js'],
    xlsx:[CDN+'xlsx/0.18.5/xlsx.full.min.js'],
    h2p:[CDN+'html2pdf.js/0.10.1/html2pdf.bundle.min.js'],
    zip:[CDN+'jszip/3.10.1/jszip.min.js'],
    tess:['https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'],
    qr:[CDN+'qrcodejs/1.0.0/qrcode.min.js'],
    jsqr:['https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js']
  };
  const loaded={};
  /* Some payroll programs (מיכפל, for one) write Hebrew mirrored: a negative horizontal scale (-100 Tz) and a negative font size.
     pdf.js then drops many digits (the net, the month). For reading only, flip those back; the file the user keeps is not changed. */
  async function textBytes(u8){
    try{ const L=window.PDFLib; if(!L||!L.decodePDFRawStream||u8.length>30e6) return u8;
      const doc=await L.PDFDocument.load(u8,{ignoreEncryption:true,updateMetadata:false}); let hit=false;
      for(const pg of doc.getPages()){
        const C=pg.node.get(L.PDFName.of('Contents')); if(!C) continue;
        const refs=C instanceof L.PDFArray?C.asArray():[C];
        for(const ref of refs){ if(!(ref instanceof L.PDFRef)) continue; const st=doc.context.lookup(ref); if(!(st instanceof L.PDFRawStream)) continue;
          let raw; try{ raw=L.decodePDFRawStream(st).decode(); }catch(_){ continue; }
          let t=''; for(let i=0;i<raw.length;i+=8192) t+=String.fromCharCode.apply(null,raw.subarray(i,i+8192));
          if(!/(^|[\s\]])-\d+(?:\.\d+)?\s+Tz/.test(t)) continue; hit=true;
          t=t.replace(/(^|[\s\]])-(\d+(?:\.\d+)?)(\s+Tz)/g,'$1$2$3').replace(/(\/[^\s\/\[\]<>()]+\s+)-(\d+(?:\.\d+)?)(\s+Tf)/g,'$1$2$3');
          const out=new Uint8Array(t.length); for(let i=0;i<t.length;i++) out[i]=t.charCodeAt(i);
          doc.context.assign(ref,doc.context.stream(out)); }
      }
      return hit?new Uint8Array(await doc.save({useObjectStreams:false})):u8;
    }catch(_){ return u8; }
  }
  window.__mhTextPdf=textBytes;
  function need(...names){
    return Promise.all(names.map(n=>{
      if(!loaded[n]) loaded[n]=LIB[n].reduce((p,src)=>p.then(()=>new Promise((res,rej)=>{
        const s=document.createElement('script'); s.src=src; s.onload=res; s.onerror=()=>rej(new Error('lib')); document.head.appendChild(s);
      })),Promise.resolve()).catch(e=>{delete loaded[n];throw e;});
      return loaded[n];
    }));
  }
  window.__mhNeed=need;

  /* Formats */
  const LABEL={pdf:'PDF',jpg:'JPG',png:'PNG',webp:'WEBP',txt:'טקסט (TXT)',csv:'CSV'};
  const TAG={image:'תמונה',pdf:'PDF',docx:'Word',sheet:'Excel',txt:'TXT',other:'לא נתמך'};
  function kindOf(f){
    const n=f.name.toLowerCase();
    if(f.type==='application/pdf'||n.endsWith('.pdf')) return 'pdf';
    if(/\.(heic|heif)$/.test(n)) return 'other';
    if(/^image\/(jpeg|png|webp|gif|bmp)$/.test(f.type)||/\.(jpe?g|png|webp|gif|bmp)$/.test(n)) return 'image';
    if(n.endsWith('.docx')) return 'docx';
    if(/\.(xlsx|xls|csv|ods)$/.test(n)) return 'sheet';
    if(n.endsWith('.txt')) return 'txt';
    return 'other';
  }
  function targetsFor(it){
    const n=it.file.name.toLowerCase();
    switch(it.kind){
      case 'image':{const own=/\.jpe?g$/.test(n)?'jpg':/\.png$/.test(n)?'png':/\.webp$/.test(n)?'webp':'';return ['pdf','jpg','png','webp'].filter(x=>x!==own);}
      case 'pdf': return ['jpg','png'];
      case 'docx': return ['pdf','txt'];
      case 'sheet': return n.endsWith('.csv')?['pdf']:['pdf','csv'];
      case 'txt': return ['pdf'];
      default: return [];
    }
  }
  const base=f=>f.name.replace(/\.[^.]+$/,'')||'קובץ';
  const size=b=>b<1048576?Math.max(1,Math.round(b/1024))+' KB':(b/1048576).toFixed(1)+' MB';
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const isRtl=t=>(t.match(/[֐-׿؀-ۿ]/g)||[]).length>(t.match(/[A-Za-z]/g)||[]).length*0.3;

  /* Converters: each returns [{name, blob}] */
  async function imageBitmap(file){ return createImageBitmap(file,{imageOrientation:'from-image'}); }
  async function canvasBlob(c,fmt){
    const mime={jpg:'image/jpeg',png:'image/png',webp:'image/webp'}[fmt];
    return new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error('encode')),mime,0.92));
  }
  async function imgToImg(file,fmt){
    const bmp=await imageBitmap(file);
    const c=document.createElement('canvas'); c.width=bmp.width; c.height=bmp.height;
    const g=c.getContext('2d'); if(fmt==='jpg'){g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);} g.drawImage(bmp,0,0);
    return [{name:base(file)+'.'+fmt,blob:await canvasBlob(c,fmt)}];
  }
  async function imgToPdf(file){
    const {PDFDocument}=window.PDFLib; const doc=await PDFDocument.create();
    const img=await window.__mh.embedImage(doc,{file}); const w=img.width,h=img.height;
    const [W,H]=w>1.15*h?[841.89,595.28]:[595.28,841.89]; const sc=Math.min((W-56)/w,(H-56)/h);
    doc.addPage([W,H]).drawImage(img,{x:(W-w*sc)/2,y:(H-h*sc)/2,width:w*sc,height:h*sc});
    return [{name:base(file)+'.pdf',blob:new Blob([await doc.save()],{type:'application/pdf'})}];
  }
  async function pdfToImgs(file,fmt){
    await need('pdfjs');
    const pdf=await window.pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;
    const out=[], n=pdf.numPages, pad=String(n).length;
    for(let i=1;i<=n;i++){
      const page=await pdf.getPage(i); const vp=page.getViewport({scale:2});
      const c=document.createElement('canvas'); c.width=Math.round(vp.width); c.height=Math.round(vp.height);
      const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height);
      await page.render({canvasContext:g,viewport:vp}).promise;
      out.push({name:n===1?base(file)+'.'+fmt:`${base(file)}-עמוד-${String(i).padStart(pad,'0')}.${fmt}`,blob:await canvasBlob(c,fmt)});
      page.cleanup();
    }
    return out;
  }
  async function htmlToPdf(html,text,landscape){
    await need('h2p');
    const el=document.createElement('div'); el.className='render-doc'; el.dir=isRtl(text)?'rtl':'ltr'; el.innerHTML=html;
    const ab=await window.html2pdf().set({
      margin:[12,12,12,12], image:{type:'jpeg',quality:0.95},
      html2canvas:{scale:2,backgroundColor:'#ffffff'},
      jsPDF:{unit:'mm',format:'a4',orientation:landscape?'landscape':'portrait'},
      pagebreak:{mode:['css','legacy'],before:'.pb',avoid:['tr','img']}
    }).from(el).outputPdf('arraybuffer');
    return new Blob([ab],{type:'application/pdf'});
  }
  async function docxTo(file,fmt){
    await need('mammoth');
    const buf=await file.arrayBuffer();
    if(fmt==='txt'){ const r=await window.mammoth.extractRawText({arrayBuffer:buf}); return [{name:base(file)+'.txt',blob:new Blob(['﻿'+r.value],{type:'text/plain'})}]; }
    const r=await window.mammoth.convertToHtml({arrayBuffer:buf});
    const tmp=document.createElement('div'); tmp.innerHTML=r.value;
    return [{name:base(file)+'.pdf',blob:await htmlToPdf(r.value,tmp.textContent||'',false)}];
  }
  async function sheetTo(file,fmt){
    await need('xlsx');
    const XLSX=window.XLSX; const wb=XLSX.read(new Uint8Array(await file.arrayBuffer()),{type:'array'});
    if(fmt==='csv'){
      const one=wb.SheetNames.length===1;
      return wb.SheetNames.map(s=>({name:one?base(file)+'.csv':`${base(file)}-${s.replace(/[\\/:*?"<>|]/g,'-')}.csv`,blob:new Blob(['﻿'+XLSX.utils.sheet_to_csv(wb.Sheets[s])],{type:'text/csv'})}));
    }
    let text=''; const parts=wb.SheetNames.map((s,i)=>{
      text+=XLSX.utils.sheet_to_csv(wb.Sheets[s]);
      const t=XLSX.utils.sheet_to_html(wb.Sheets[s],{header:'',footer:''});
      return `<section${i?' class="pb"':''}>${wb.SheetNames.length>1?`<h3 class="sheetname">${esc(s)}</h3>`:''}${t}</section>`;
    });
    return [{name:base(file)+'.pdf',blob:await htmlToPdf(parts.join(''),text,true)}];
  }
  async function txtToPdf(file){
    const t=await file.text();
    return [{name:base(file)+'.pdf',blob:await htmlToPdf(`<pre>${esc(t)}</pre>`,t,false)}];
  }
  function convertOne(it){
    const f=it.file, t=it.target;
    if(it.kind==='image') return t==='pdf'?imgToPdf(f):imgToImg(f,t);
    if(it.kind==='pdf') return pdfToImgs(f,t);
    if(it.kind==='docx') return docxTo(f,t);
    if(it.kind==='sheet') return sheetTo(f,t);
    if(it.kind==='txt') return txtToPdf(f);
    return Promise.reject(new Error('unsupported'));
  }

  /* State + rendering */
  let items=[], seq=0;
  const list=$('clist'), picker=$('cpicker'), drop=$('cdrop');
  async function add(files){
    files=await Promise.all([...files].map(f=>window.__nf(f)));
    for(const f of files){ const it={id:++seq,file:f,kind:kindOf(f),state:''}; it.target=targetsFor(it)[0]||''; items.push(it); }
    render(); setStatus('');
  }
  function render(){
    list.textContent='';
    if(!items.length){ const li=document.createElement('li'); li.className='empty'; li.textContent='הקבצים שתוסיפו יופיעו כאן, ולכל אחד תבחרו לאיזה פורמט להמיר'; list.appendChild(li); }
    items.forEach((it,i)=>{
      const li=document.createElement('li');
      const tag=document.createElement('span'); tag.className='ftag '+it.kind; tag.textContent=TAG[it.kind];
      const nm=document.createElement('div'); nm.style.minWidth='0';
      const fn=document.createElement('div'); fn.className='fname'; fn.title=it.file.name; fn.textContent=it.file.name;
      const meta=document.createElement('div'); meta.className='state'+(it.state==='done'?' ok':it.state==='err'?' err':'');
      meta.textContent=it.kind==='other'?'הפורמט הזה לא נתמך':it.state==='done'?'הומר':it.state==='err'?'ההמרה נכשלה':it.state==='work'?'ממיר…':size(it.file.size);
      nm.append(fn,meta);
      const arrow=document.createElement('span'); arrow.className='arrow'; arrow.textContent='←'; arrow.setAttribute('aria-hidden','true');
      const opts=targetsFor(it);
      let sel;
      if(opts.length){
        sel=document.createElement('select'); sel.id='ct-'+it.id; sel.setAttribute('aria-label','פורמט יעד עבור '+it.file.name);
        opts.forEach(o=>{const op=document.createElement('option');op.value=o;op.textContent=LABEL[o];sel.appendChild(op);});
        sel.value=it.target; sel.addEventListener('change',()=>{it.target=sel.value;it.state='';render();});
      }else{ sel=document.createElement('span'); }
      const rm=document.createElement('button'); rm.type='button'; rm.className='rm'; rm.textContent='הסרה'; rm.setAttribute('aria-label','הסרת '+it.file.name);
      rm.addEventListener('click',()=>{items.splice(i,1);render();});
      li.append(tag,nm,arrow,sel,rm); list.appendChild(li);
    });
    const ok=items.filter(x=>x.kind!=='other');
    $('ccount').textContent=items.length?`· ${items.length} קבצים`:'';
    $('csumMain').textContent=ok.length+(ok.length===1?' קובץ להמרה':' קבצים להמרה');
    const tally={}; ok.forEach(x=>{tally[x.target]=(tally[x.target]||0)+1;});
    $('csumSub').textContent=ok.length?Object.entries(tally).map(([k,v])=>`${v} ל־${LABEL[k]}`).join(' · '):'עוד לא נוספו קבצים';
    $('convert').disabled=!ok.length;
  }
  function setStatus(t,cls){const s=$('cstatus');s.textContent=t;s.className='status'+(cls?' '+cls:'');}
  const setBar=f=>{$('cbar').style.width=Math.round(f*100)+'%';};

  drop.addEventListener('click',()=>picker.click());
  drop.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();picker.click();}});
  picker.addEventListener('change',()=>{add(picker.files);picker.value='';});
  ['dragenter','dragover'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.add('over');}));
  ['dragleave','drop'].forEach(ev=>drop.addEventListener(ev,()=>drop.classList.remove('over')));
  drop.addEventListener('drop',e=>{e.preventDefault();e.stopPropagation();if(e.dataTransfer.files.length)add(e.dataTransfer.files);});
  document.addEventListener('drop',e=>{if($('p-convert').hidden)return;e.preventDefault();if(e.dataTransfer&&e.dataTransfer.files.length)add(e.dataTransfer.files);});
  $('cclear').addEventListener('click',()=>{items=[];render();setStatus('');setBar(0);});
  $('allTarget').addEventListener('change',e=>{
    const v=e.target.value; if(!v) return; let hit=0;
    items.forEach(it=>{if(targetsFor(it).includes(v)){it.target=v;it.state='';hit++;}});
    const miss=items.filter(x=>x.kind!=='other').length-hit;
    setStatus(miss>0?`${miss} קבצים לא יכולים להפוך ל־${LABEL[v]} ונשארו עם הבחירה הקודמת.`:'');
    e.target.value=''; render();
  });

  $('convert').addEventListener('click',async()=>{
    const btn=$('convert'); btn.disabled=true; setBar(0);
    const work=items.filter(x=>x.kind!=='other'), outs=[], failed=[];
    for(let i=0;i<work.length;i++){
      const it=work[i]; it.state='work'; render(); setStatus(`ממיר ${i+1} מתוך ${work.length}: ${it.file.name}`);
      try{ outs.push(...await convertOne(it)); it.state='done'; }
      catch(err){ it.state='err'; failed.push(it.file.name+(err&&err.message==='lib'?' (לא הצלחתי לטעון את כלי ההמרה, בדקו חיבור לאינטרנט)':'')); }
      setBar((i+1)/work.length); render();
      await new Promise(r=>setTimeout(r,0));
    }
    try{
      if(!outs.length){ setStatus('אף קובץ לא הומר. '+(failed.length?'נכשלו: '+failed.join(', '):''),'err'); return; }
      let file;
      if(outs.length===1) file={filename:outs[0].name,data:outs[0].blob};
      else{
        setStatus('אורז הכול לקובץ ZIP…');
        await need('zip'); const zip=new window.JSZip(), used={};
        outs.forEach(o=>{let n=o.name; if(used[n]){const k=++used[n]; n=n.replace(/(\.[^.]+)$/,`-${k}$1`);} else used[n]=1; zip.file(n,o.blob);});
        file={filename:'קבצים מומרים.zip',data:await zip.generateAsync({type:'blob'})};
      }
      const sum=`${outs.length} קבצים`+(failed.length?` · נכשלו: ${failed.join(', ')}`:'');
      const dl=window.claude?await window.claude.use('downloads').catch(()=>null):null;
      if(!dl){ setStatus(`ההמרה הסתיימה (${sum}), אבל כאן אי אפשר לשמור אותה. נסו לרענן את הדף.`,'err'); return; }
      try{ await dl.save(file); setStatus(`נשמר בתיקיית ההורדות: ${file.filename} · ${sum}`,failed.length?'err':'ok'); }
      catch(e){
        const c=e&&e.code;
        if(c==='declined') setStatus('השמירה בוטלה. אפשר ללחוץ שוב על המרה.');
        else if(c==='rate_limited') setStatus('כבר פתוח חלון שמירה. סיימו אותו ונסו שוב.','err');
        else setStatus('לא הצלחתי לשמור את הקובץ בתצוגה הזו.','err');
      }
    }catch(err){ setStatus('משהו השתבש בשמירה. נסו שוב.','err'); }
    finally{ btn.disabled=!items.some(x=>x.kind!=='other'); }
  });


  /* ---------- Identify a document from its own text ---------- */
  /* Some systems store Hebrew in reversed (visual) order. Reverse it back, but keep numbers and English as they are. */
  const revStr=t=>[...t].reverse().join('').replace(/[0-9A-Za-z@._:\/\-]+/g,m=>[...m].reverse().join(''));
  const DOC_HINTS=['חשבונית','קבלה','תאריך','לתשלום','מע"מ','סה"כ','סכום','ספק','לקוח'];
  const DOC_TYPES=[
    [/חשבונית\s*[\-–]?\s*מס\s*[\/\\|\-–,]?\s*קבלה/,'חשבונית מס קבלה'],[/חשבונית\s*זיכוי|זיכוי\s*מס/,'חשבונית זיכוי'],[/קבלה\s*זמנית/,'קבלה זמנית'],[/ריכוז\s*(?:חשבוניות|תנועות|חיובים|קבלות)?/,'ריכוז'],
    [/חשבונית\s*מס/,'חשבונית מס'],[/חשבון\s*עסקה/,'חשבון עסקה'],[/תלוש\s*(?:שכר|משכורת)/,'תלוש שכר'],
    [/הצעת\s*מחיר/,'הצעת מחיר'],[/תעודת\s*משלוח/,'תעודת משלוח'],[/דף\s*חשבון|תדפיס\s*חשבון/,'דף חשבון'],
    [/tax\s*invoice\s*[\/&]?\s*receipt/i,'חשבונית מס קבלה'],[/tax\s*invoice/i,'חשבונית מס'],[/חשבונית/,'חשבונית'],[/קבלה|receipt/i,'קבלה']
  ];
  const KNOWN=['סונול','דור אלון','פז','בזק','חברת החשמל','פרטנר','סלקום','הוט','גולן טלקום','פלאפון','מקורות','שופרסל','רמי לוי','ויקטורי','אושר עד','יינות ביתן','קרפור','איקאה','הום סנטר','אופיס דיפו','KSP','מגדל','הראל','הפניקס','כלל ביטוח','מנורה','סופר פארם','גוד פארם','ארומה','קופיקס'];
  const HEB=/[א-ת]/;
  const normQ=t=>t.replace(/[״”“]/g,'"').replace(/[׳’‘]/g,"'");
  function hasWord(line,w){
    const i=line.indexOf(w); if(i<0) return false;
    const pre=line[i-1]||' ', post=line[i+w.length]||' ';
    return !/[א-תa-zA-Z]/.test(pre)&&!/[א-תa-zA-Z]/.test(post);
  }
  async function docLines(file){
    await need('pdfjs');
    const pdf=await window.pdfjsLib.getDocument({data:await textBytes(new Uint8Array(await file.arrayBuffer()))}).promise;
    try{
      const page=await pdf.getPage(1); const tc=await page.getTextContent();
      const raw=tc.items.map(t=>t.str).join(' ');
      const fwd=DOC_HINTS.filter(h=>normQ(raw).includes(h)).length, bwd=DOC_HINTS.filter(h=>normQ(raw).includes(revStr(h))).length;
      const reverse=bwd>fwd;
      const pageH=page.getViewport({scale:1}).height;
      const items=tc.items.filter(it=>it.str&&it.str.trim()).map(it=>({s:normQ(reverse?revStr(it.str):it.str),x:it.transform[4],y:it.transform[5],h:Math.hypot(it.transform[2],it.transform[3])||it.height||0}));
      items.sort((a,b)=>b.y-a.y||b.x-a.x);
      const lines=[];
      for(const it of items){const L=lines[lines.length-1]; if(L&&Math.abs(L.y-it.y)<3) L.items.push(it); else lines.push({y:it.y,items:[it]});}
      const out=lines.map(L=>L.items.sort((a,b)=>b.x-a.x).map(t=>t.s.trim()).join(' ').replace(/\s+/g,' '));
      out.header=headerFrom(items,pageH); out.topCount=lines.filter(L=>L.y>=pageH*2/3).length;
      return out;
    }finally{ pdf.destroy(); }
  }
  function docType(lines){
    { const head=lines.slice(0,14).join(' ');
      if(!/חשבוני[תה]|קבלה|invoice|receipt/i.test(head)) for(const [re,name] of EXTRA_TYPES) if(re.test(head)) return name; }
    const strip=t=>t.replace(/(?:עבור|תאריך|מס['׳]?|מספר)\s*חשבונית/g,' ');
    const top=strip(lines.slice(0,14).join(' ')), all=strip(lines.join(' '));
    const generic=new Set(['חשבונית','קבלה']);
    for(const src of [top,all]) for(const [re,name] of DOC_TYPES) if(!generic.has(name)&&re.test(src)) return name;
    for(const src of [top,all]) for(const [re,name] of DOC_TYPES) if(re.test(src)) return name;
    return '';
  }
  /* Documents that are not invoices: personal papers, tax and payroll forms, bills, contracts, bank papers.
     Looked for only in the head of the page, and only when no invoice/receipt title is there. */
  const EXTRA_TYPES=[
    [/טופס\s*106|דו["״]?ח\s*שנתי\s*למקבל/,'טופס 106'],[/טופס\s*101|כרטיס\s*עובד/,'טופס 101'],[/טופס\s*102/,'טופס 102'],[/טופס\s*126/,'טופס 126'],
    [/טופס\s*867|אישור\s*שנתי\s*(?:על\s*)?(?:ריבית|ניכוי)/,'טופס 867'],[/טופס\s*161/,'טופס 161'],[/טופס\s*1301|דו["״]?ח\s*שנתי\s*על\s*הכנסות/,'דוח שנתי 1301'],
    [/אישור\s*(?:על\s*)?ניכוי\s*מס\s*במקור/,'אישור ניכוי מס במקור'],[/אישור\s*(?:על\s*)?ניהול\s*(?:פנקסי\s*)?(?:חשבונות|ספרים)/,'אישור ניהול ספרים'],
    [/תעודת\s*עוסק\s*(?:מורשה|פטור)|תעודת\s*רישום\s*(?:עוסק|במע["״]?מ)/,'תעודת עוסק'],[/תעודת\s*התאגדות/,'תעודת התאגדות'],[/נסח\s*(?:חברה|רשם|רישום)/,'נסח חברה'],
    [/הודעת\s*שומה|צו\s*שומה|שומת\s*מס/,'שומה'],[/ביטוח\s*לאומי/,'מסמך ביטוח לאומי'],[/רשות\s*המסים|פקיד\s*השומה/,'מסמך רשות המסים'],
    [/ארנונה/,'חשבון ארנונה'],[/חברת\s*החשמל|חשבון\s*(?:ה)?חשמל/,'חשבון חשמל'],[/חשבון\s*(?:ה)?מים|תאגיד\s*(?:ה)?מים/,'חשבון מים'],[/חשבון\s*(?:ה)?גז/,'חשבון גז'],
    [/פירוט\s*(?:עסקאות|חיובים)|דף\s*פירוט\s*(?:חודשי|חיובים)/,'פירוט כרטיס אשראי'],[/אישור\s*יתר(?:ה|ות)|אישור\s*בנק|אישור\s*ניהול\s*חשבון/,'אישור בנק'],
    [/שובר\s*(?:לתשלום|תשלום)/,'שובר תשלום'],[/שלמו\s*לפקודת|לפקודת\s*:/,"צ'ק"],[/דו["״]?ח\s*נוכחות|שעון\s*נוכחות|דוח\s*שעות/,'דוח נוכחות'],
    [/פוליס(?:ה|ת\s*ביטוח)|תעודת\s*ביטוח/,'פוליסת ביטוח'],[/קרן\s*פנסיה|קופת\s*גמל|קרן\s*השתלמות|ביטוח\s*מנהלים/,'דוח פנסיה וגמל'],
    [/הסכם\s*שכירות|חוזה\s*שכירות/,'הסכם שכירות'],[/ייפוי\s*כו?ח|יפוי\s*כו?ח/,'ייפוי כוח'],[/פרוטוקול/,'פרוטוקול'],[/הסכם|חוזה/,'הסכם'],
    [/רישיון\s*נהיגה|רשיון\s*נהיגה|driving\s*licen[cs]e/i,'רישיון נהיגה'],[/רישיון\s*רכב|רשיון\s*רכב/,'רישיון רכב'],[/דרכון|passport/i,'דרכון'],
    [/תעודת\s*לידה/,'תעודת לידה'],[/תעודת\s*נישואי/,'תעודת נישואין'],[/ספח/,'ספח תעודת זהות'],[/תעודת\s*זהות|identity\s*card/i,'תעודת זהות'],
    [/אישור\s*תושבות/,'אישור תושבות'],[/אישור\s*מחלה|תעודת\s*מחלה|אישור\s*רפואי/,'אישור מחלה'],[/קורות\s*חיים/,'קורות חיים'],[/מכתב\s*(?:פיטורין|פיטורים|התפטרות)/,'מכתב סיום עבודה']
  ];
  /* Personal papers: named after the person, never after a number printed on them */
  const PERSONAL_TYPES=new Set(['תעודת זהות','ספח תעודת זהות','רישיון נהיגה','דרכון','תעודת לידה','תעודת נישואין','אישור תושבות','אישור מחלה','קורות חיים','טופס 101','טופס 106']);
  function personName(lines){
    const L=lines.slice(0,30), clean=s=>String(s||'').replace(/[^א-ת'"\- ]/g,' ').replace(/\s+/g,' ').trim().split(' ').slice(0,2).join(' ');
    const after=re=>{ for(let i=0;i<L.length;i++){ const m=L[i].match(re); if(m){ const v=clean(L[i].slice(m.index+m[0].length)); if(v.length>=2) return v; const n=clean(L[i+1]); if(n.length>=2) return n; } } return ''; };
    const fam=after(/שם\s*(?:ה)?משפחה\s*[:\-]?/), first=after(/שם\s*(?:ה)?פרטי\s*[:\-]?/);
    return [first,fam].filter(Boolean).join(' ').slice(0,40);
  }
  /* Document number: the number printed next to the document title ("חשבונית מס 11444", "מספר: 02/000327").
     Customer, phone, date, amount, allocation and business numbers around it are skipped. */
  const NUM_DOC=/חשבונית|חשבון|חשב[רנו]|קבלה|כבלה|ריכוז|מרכזת|זמנית|עסקה|invoice|receipt/gi;
  const NUM_BAD=/לקוח|מנוי|עוסק|מורשה|ע\.?\s?מ(?![א-ת])|ח\.?\s?פ(?![א-ת])|ת\.?\s?ז|תיק|הקצאה|מספרכם|כרטיס|רישיון|רכב|הזמנה|אסמכתא|טל|פקס|נייד|מיקוד|[סמ]יקו[דר]|ת\.?\s?ד(?![א-ת])|דף|עמוד|סניף|שובר|מסוף|זהות|תאגיד|סוכן|שעה|תאריך|יתרה|סה"?כ|פריט|הפקה|תקופ|מחזור|קופה|ref|order|customer|account|vat|tel|fax/i;
  const NUM_LABEL=/^(?:מס|מספר|no|#|on|he|sa|[a-z]{1,2}|[א-ת]{1,2})$/i;
  function last4(n){ return String(n||'').replace(/\D/g,'').slice(-4); }
  function numberFrom(src){
    const ev=Array.isArray(src)?{lines:src}:(src||{});
    const L=[...new Set([...(ev.top||[]),...(ev.lines||[]).slice(0,60)].map(l=>String(l||'').replace(/[\u200e\u200f\u202a-\u202e]/g,'').replace(/[‘’“”]/g,"'")))];
    const mask=l=>l.replace(/\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}|\d{1,2}:\d{2}(?::\d{2})?|\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+\.\d+|0[2-489]-\d{7}|05\d-?\d{7}|\*\d{4}|1-?[78]00-?\d{3}-?\d{3}/g,m=>' '.repeat(m.length));
    const TOK=/[A-Za-z]*\d[A-Za-z\d]*(?:\s*[\/\-]\s*\.?[A-Za-z]*\d[A-Za-z\d]*)*/g;
    const core=t=>t.split(/\s*[\/\-]\s*/).map(p=>(p.match(/\d+/g)||[]).sort((a,b)=>b.length-a.length)[0]||'').reduce((a,b)=>b.length>=a.length?b:a,'');
    const found=[];
    function scan(line,i,forceAdj){
      const m=mask(line); let prevEnd=0, any=false;
      for(const t of m.matchAll(TOK)){
        const start=t.index, end=start+t[0].length, num=core(t[0]);
        let cut=Math.max(prevEnd,start-25), byDoc=false;
        for(const d of m.matchAll(NUM_DOC)) if(d.index+d[0].length<=start&&d.index+d[0].length>=cut){ cut=d.index+d[0].length; byDoc=true; }
        const afterTok=!byDoc&&cut===prevEnd&&prevEnd>0; prevEnd=end;
        if(num.length<3||num.length>13) continue;
        const pre=m.slice(cut,start), suf=m.slice(end,end+12).match(/^\s*:\s*([^\s\d:]+)/);
        if(NUM_BAD.test(pre)||(suf&&NUM_BAD.test(suf[1]))) continue;
        any=true;
        const words=pre.replace(/[\s:;.\-\/|=()\[\]'"׳״!,_~*]+/g,' ').trim().split(' ').filter(Boolean);
        const adj=forceAdj||(words.length?words.every(w=>NUM_LABEL.test(w)):!afterTok)||(suf&&/^(?:מס|מספר)/.test(suf[1]));
        let score=1+(adj?3:0)+(num.length>=4?1:0)+(i<15?1:0);
        const bizId=num.length===9&&typeof validId==='function'&&validId(num);
        if(bizId&&(forceAdj||ev.ocr||(ev.ids||[]).some(x=>x.id===num))) continue; // the issuer's own business number
        if(bizId&&!adj) score-=5;
        found.push({num,score,i});
      }
      return any;
    }
    const BANK=/חשבוננו|לחשבון|בנק|סניף|העברה\s*בנקאית|הופקד|IBAN/i, isDoc=l=>new RegExp(NUM_DOC.source,'i').test(l);
    L.forEach((line,i)=>{
      if(!isDoc(line)) return;
      if(BANK.test(line)&&!/חשבונית|קבלה|כבלה/.test(line)) return;
      if(scan(line,i,false)||line.replace(/[^א-תA-Za-z]/g,'').length>=20) return;
      for(let k=1;k<=2;k++){ const n=L[i+k]; if(!n||isDoc(n)||BANK.test(n)||n.replace(/[^א-ת]/g,'').length>=12) break;
        if(scan(n,i,true)) break; }
    });
    if(!found.length) return null;
    const seen={}; found.forEach(f=>seen[last4(f.num)]=(seen[last4(f.num)]||0)+1);
    found.forEach(f=>{ if(seen[last4(f.num)]>1) f.score+=1; });
    found.sort((a,b)=>b.score-a.score||a.i-b.i);
    return found[0].score>=2?found[0]:null;
  }
  /* band: a second, sharper reading of just the title line of a scan (see numPass) */
  function docNumber(src,band){
    let a=numberFrom(src), b=band?numberFrom({lines:['חשבונית '+band],ids:(src&&src.ids)||[],ocr:true}):null;
    if(b&&b.score<4) b=null;
    if(a&&a.score<4&&src&&src.ocr) a=null; // in a scan, a number with no label beside it is too often noise
    if(b&&(!a||(b.num.length>=a.num.length&&b.score>=a.score))) return b.num;
    return a?a.num:'';
  }
  const LABEL_WORDS=/^(?:חשבונית|מס|קבלה|עוסק|מורשה|ע\.?מ\.?|ח\.?פ\.?|מספר|מס'|טלפון|טל'?|פקס|כתובת|רחוב|ת\.?ד\.?|דוא"ל|אתר|ספק|מקור|העתק|נאמן|למקור|תאריך)$/;
  const BAD_WORDS=/סה"?כ|תאריך|כתובת|רחוב|טלפון|פקס|לתשלום|סכום|מע"?מ|כמות|מחיר|תיאור|פריט|שעה|קופה|עמוד|הנחה|יתרה|אשראי|מזומן|ויזה|לקוח|העתק|מקור|נאמן|חשבונית|קבלה|ריכוז|תודה|מספר|אסמכתא|הזמנה|ש"ח|שקל/;
  function goodName(n){
    if(!n) return false;
    const w=n.split(' ').filter(Boolean);
    if(!w.length||w.length>5||BAD_WORDS.test(n)) return false;
    if(w.filter(x=>x.replace(/[^\u05D0-\u05EA]/g,'').length>=2).length===0) return false;
    return n.replace(/[^\u05D0-\u05EAa-zA-Z]/g,'').length>=3;
  }
  function cleanCompany(t){
    return t.replace(/[0-9|:;,()\[\]\/\\_@#*+]+/g,' ').replace(/(^|\s)\.+|\.+(\s|$)/g,' ').split(/\s+/).filter(w=>(HEB.test(w)||/^[A-Za-z]{2,}$/.test(w))&&!LABEL_WORDS.test(w)&&(/^[A-Za-z]+$/.test(w)||(w.replace(/[^\u05D0-\u05EA]/g,'').length>=2||/\./.test(w)))).slice(-4).join(' ').trim();
  }
  /* The supplier's name is usually the biggest text at the top of the page */
  const HDR_DROP=/^(?:רח'|רח|רחוב|ת\.?ד|טל'?|טלפון|פקס|נייד|חשבונית|מס|קבלה|מקור|העתק|נאמן|למקור|ריכוז|זיכוי|עסקה|חשבון|תאריך|מספר|עמוד|דף|בע"?'?מ|בעמ|ltd\.?|tax|invoice|receipt|copy|original)$/i;
  function headerName(text){
    if(/(?:^|\s)(?:רח'|רח|רחוב|ת\.?ד\.?|טל'?|טלפון|פקס|נייד|כתובת|מיקוד|דוא"ל|www|http)(?=\s|$|[:.\d])/i.test(normQ(text))||/@|\d{2,3}-?\d{6,7}/.test(text)) return '';
    const w=normQ(text).replace(/בע"?'?מ/g,' ').replace(/[0-9|:;,()\[\]\/\\_@#*+]+/g,' ').split(/\s+/).filter(x=>
      x&&(HEB.test(x)||/^[A-Za-z]{2,}$/.test(x))&&!HDR_DROP.test(x)&&!LABEL_WORDS.test(x)&&
      (x.replace(/[^א-ת]/g,'').length>=2||/^[A-Za-z]{2,}$/.test(x)||/\./.test(x)));
    const n=w.slice(0,5).join(' ').trim();
    return goodName(n)?n:'';
  }
  function headerFrom(items,pageH){
    const top=items.filter(it=>it.y>=pageH*0.70&&it.s&&it.s.trim());
    if(!top.length) return '';
    const groups=[];
    [...top].sort((a,b)=>b.y-a.y).forEach(it=>{
      const g=groups.find(g=>Math.abs(g.y-it.y)<Math.max(3,(it.h||8)*0.5));
      if(g) g.items.push(it); else groups.push({y:it.y,items:[it]});
    });
    const cands=groups.map(g=>({text:g.items.sort((a,b)=>b.x-a.x).map(t=>t.s.trim()).join(' '),h:Math.max(...g.items.map(t=>t.h||0)),y:g.y}))
      .filter(c=>!/לכבוד|לקוח|נמען|עבור/.test(c.text));
    if(!cands.length) return '';
    const maxH=Math.max(...cands.map(c=>c.h));
    cands.sort((a,b)=>(Math.abs(b.h-a.h)>0.5?b.h-a.h:0)||(b.y-a.y));
    for(const c of cands.slice(0,6)){ if(c.h<maxH*0.55) break; const n=headerName(c.text); if(n) return n; }
    return '';
  }
  /* ---------- Supplier (issuer) identification ----------
     Evidence is read once per document; the supplier is then resolved against
     what we know: the recipient (who repeats across files), learned suppliers
     (by business number and website), and the document's own signals. */
  const GENERIC_DOMAINS=/^(gmail|walla|hotmail|yahoo|outlook|live|icloud|me|msn|aol|bezeqint|netvision|012|013|zahav|inter|smile|mail|google|facebook|instagram|wa|whatsapp|bit|t|goo|linkedin|youtube|gov|org)$/i;
  const DOMAIN_NAMES={bezeq:'בזק',pelephone:'פלאפון',partner:'פרטנר',cellcom:'סלקום',hot:'הוט',hotmobile:'הוט מובייל',golantelecom:'גולן טלקום',iec:'חברת החשמל',mekorot:'מקורות',
    '6cn':'כביש 6',kvish6:'כביש 6',pazomat:'פז',paz:'פז',yellow:'פז',sonol:'סונול',delek:'דלק',doralon:'דור אלון','dor-alon':'דור אלון',ten:'טן',
    shufersal:'שופרסל',ramilevy:'רמי לוי',victory:'ויקטורי',osherad:'אושר עד',ikea:'איקאה',homecenter:'הום סנטר',ace:'אייס',ksp:'KSP',ivory:'Ivory',bug:'באג',
    superpharm:'סופר פארם','super-pharm':'סופר פארם',aroma:'ארומה',yes:'yes',freetv:'freetv',xfone:'אקספון',wecom:'וי-קום'};
  const RECIP_CTX=/נתקבל\s*מאת|התקבל\s*מאת|קיבלנו\s*מ|שולם\s*(?:ע"י|על\s*ידי)|לכבוד|עבור\s*:|^\s*שם\s*:|^\s*שם\s+\S|שם\s*ה?לקוח|לקוח\s*:|נמען|מרכז\s*עלות|לידי\s*:|ל\s*ק\s*ו\s*ח\s*:/;
  const ID_LABEL=/(עוסק\s*מורשה|מס['׳]?\s*עוסק|שותפות|מספר\s*עוסק|עוסק|ע\s*\.?\s*מ\s*\.?|ע-מ|ח\s*\.?\s*פ\s*\.?|ח-פ|ת\s*\.?\s*ז\s*\.?|ת-ז|תיק\s*(?:ב|ל)?מע"?מ|תיק)/;
  const PHONE_WORD=/טל|פקס|נייד|טלפון|פלאפון|וואטסאפ|סלולרי|טלפקס|fax|tel|phone/i;
  const nk=s=>(s||'').replace(/["'`׳״.\-\s_:,]/g,'').replace(/בעמ$/,'');
  function fixOcr(t){
    return normQ(t).replace(/[֑-ׇ‎‏]/g,'').replace(/בע\s*['"]?\s*[יו]?\s*[יו]?\s*['"]?\s*מ(?=[\s,.]|$)/g,'בע"מ').replace(/בע"\s+מ/g,'בע"מ').replace(/(^|\s)בעמ(?=[\s,.]|$)/g,'$1בע"מ');
  }
  function collapseSpaced(line){
    const tk=line.split(' ').filter(Boolean);
    if(tk.length<4) return line;
    const short=tk.filter(t=>/^[א-ת"'״׳]{1,2}$/.test(t)).length;
    return short>=tk.length*0.7?tk.join(''):line;
  }
  function isGarbled(lines){
    const t=lines.join(' ');
    const heb=(t.match(/[א-ת]/g)||[]).length, lat=(t.match(/[A-Za-z]/g)||[]).length;
    const ctrl=(t.match(/[\x00-\x08\x0B-\x1F�]/g)||[]).length, all=(t.match(/\S/g)||[]).length;
    return (heb<20&&lat<40)||(all>0&&ctrl/all>0.08)||(heb<20&&all>200);
  }
  /* Israeli business and ID numbers carry a check digit; invoice numbers and phone numbers almost never pass it */
  function validId(id){
    if(!/^\d{9}$/.test(id)||/^(\d)\1{8}$/.test(id)) return false;
    let sum=0; for(let i=0;i<9;i++){ const d=+id[i]*((i%2)+1); sum+=d>9?d-9:d; }
    return sum%10===0;
  }
  function findIds(line){
    const out=[]; const re=/(\d[\d\- ]{7,13}\d)/g; let m;
    while((m=re.exec(line))){
      const raw=m[1], digits=raw.replace(/\D/g,'');
      if(digits.length!==9||!validId(digits)) continue;
      const before=line.slice(Math.max(0,m.index-28),m.index), after=line.slice(m.index+raw.length,m.index+raw.length+18);
      const labelled=ID_LABEL.test(before)||ID_LABEL.test(after);
      if(!labelled){
        if(/[\-\s]/.test(raw.trim())) continue;
        if(PHONE_WORD.test(before+' '+after)) continue;
      }
      if(labelled&&PHONE_WORD.test(before.slice(-8))&&!/עוסק|ח\s*\.?\s*פ|ע\s*\.?\s*מ/.test(before)) continue;
      if(/כרטיס|לקוח|מנוי/.test(before.slice(-16))) out.push({id:digits,labelled:true,strong:false,cust:true}); else
      out.push({id:digits,labelled,strong:/עוסק|ח\s*\.?\s*פ|ע\s*\.?\s*מ|תיק|שותפות/.test(before+after),vatFile:/תיק/.test(before.slice(-20))&&!/עוסק|ח\s*\.?\s*פ|ע\s*\.?\s*מ/.test(before.slice(-14))});
    }
    return out;
  }
  function domainsOf(text){
    const out=new Set(); const re=/(?:www\.|@|https?:\/\/)([a-z0-9\-]+(?:\.[a-z0-9\-]+)*)\.(?:co\.il|org\.il|net\.il|gov\.il|com|net|org|co|io)\b/gi; let m;
    while((m=re.exec(text))){ const parts=m[1].toLowerCase().split('.'); const root=parts[parts.length-1]; if(root&&!GENERIC_DOMAINS.test(root)) out.add(root); }
    const re2=/\b([a-z0-9\-]{3,})\.(?:co\.il|org\.il)\b/gi;
    while((m=re2.exec(text))){ const r=m[1].toLowerCase(); if(!GENERIC_DOMAINS.test(r)) out.add(r); }
    return [...out];
  }
  const ADDR=/(?:^|\s)(?:כביש|רח'?|רחוב|שד'|שדרות|ת\.?\s?ד\.?|מיקוד|סיקוד|ס?יקוד|קיבוץ|מושב|טל'?|טלפון|פקס|נייד|כתובת|דוא"ל|מייל|www|http|ישוב|יישוב)(?=[\s:.,]|$)/i;
  const LABEL_TAIL=/(?:^|\s)(?:מ\.?\s?ר\.?|ח\.?\s?פ\.?|ע\.?\s?מ\.?|עוסק|מורשה|מקור|העתק|רשיון|רישיון|מס'?)(?=\s|$)/g;
  /* Words that describe what a business sells. A name is cut before them ("סאלח באסל שירותי מוסך" → "סאלח באסל"),
     and a line that starts with them is a description, not a name. */
  const DESC=/(?:^|\s)(?:חומרי|כלים|כליס|ציוד|שירותי|שירותים|תיקון|תיקונים|מכירת|מכירה|יבוא|שיווק|הפצה|סניטריים|צנורות|צינורות|למכירה|קבלן|קבלנות|עבודות)(?=[\s\-,|]|$)/;
  function cleanSupplierName(n){
    n=(n||'').replace(LABEL_TAIL,' ').replace(/[|]/g,' ').replace(/\s+/g,' ').trim().replace(/^חברת\s+(?=\S+)/,'');
    const m=n.match(DESC); if(m&&m.index>0) n=n.slice(0,m.index).trim();
    n=n.replace(/\s*בע\s*['"]?\s*[יו]?\s*[יו]?\s*['"]?\s*מ$/,'').trim();
    if(/^[א-ת]/.test(n)){ const w=n.split(' '); const k=w.findIndex(x=>/^[A-Za-z]/.test(x)); if(k>0) n=w.slice(0,k).join(' '); }
    { const w=n.split(' '); while(w.length>1&&/^(?:נשארת|נשאר|בידי|של|ע"י|על|ידי|מאת|עבור|לכבוד|שם|הספק|ספק|חשבונית|מס|קבלה|המוכר|המוכרת|רכוש|בבעלות)$/.test(w[0])) w.shift(); n=w.join(' '); }
    return n.replace(/[\s\-,]+$/,'');
  }
  const FORM_WORDS=/(?:^|\s)(?:נתקבל|התקבל|מאת|עבור|לכבוד|תאריך|סכום|שיק|סניף|בנק|משלם|חתימה|אסמכתא|כרטיס|לקוח|מנוי|מספר|שעה|העתק|מקור|בידי|נשארת|לעו"?ש|עו"?ש)(?=\s|$)/;
  function nameOk(n){
    if(FORM_WORDS.test(n||'')) return false;
    if(!n||!goodName(n)||ADDR.test(n)||/\d{4,}/.test(n)||DESC.test(' '+n.split(' ')[0])) return false;
    if((n.match(/[א-ת]/g)||[]).length<4) return false;
    const w=n.split(' ').filter(Boolean);
    if(w.filter(x=>/[A-Za-z]/.test(x)).length>1) return false;
    if(/[.'"\-]{2,}/.test(n)) return false;
    const chars=n.replace(/[\s.'"\-]/g,''); if((chars.match(/[א-תA-Za-z]/g)||[]).length<chars.length*0.8) return false;
    const real=w.filter(x=>(x.match(/[א-ת]/g)||[]).length>=3||/^[א-ת](\.[א-ת])+\.?$/.test(x));
    return real.length>=w.length*0.5;
  }
  function companyOf(line){ line=String(line||"");
    { const m=line.match(ID_LABEL); if(m&&m.index>4&&!/בע"מ/.test(line)){ const before=line.slice(0,m.index); if((before.match(/[א-ת]/g)||[]).length>=5) line=before; } }
    if(ADDR.test(line)&&!/בע"מ/.test(line)) return '';
    if(!/בע"מ/.test(line)&&/(?:^|\D)\d{5,7}(?:\D|$)/.test(line.replace(/\d[\d\- ]{7,13}\d/g,' '))) return '';
    const n=cleanSupplierName(cleanCompany(fixOcr(line).replace(/בע"מ.*$/,' ').replace(ID_LABEL,' ')));
    return nameOk(n)?n:'';
  }
  function heb(n){ return (n.match(/[\u05D0-\u05EA]/g)||[]).length-4*(n.match(/(?:^|\s)[A-Za-z]{1,3}(?=\s|$)/g)||[]).length; }
  /* Build the evidence for one document from its text lines (and, for scans, the logo-area lines) */
  function buildEvidence(lines,opts){
    opts=opts||{};
    const L=lines.map(l=>collapseSpaced(fixOcr(l)));
    const top=(opts.topLines||[]).map(l=>collapseSpaced(fixOcr(l)));
    const recip=new Set();
    L.forEach((l,i)=>{ if(RECIP_CTX.test(l)) for(let k=i;k<=Math.min(L.length-1,i+5);k++) recip.add(k); });
    /* the supplier's details are usually in the top third of the page */
    const tc=opts.topCount>0?opts.topCount:Math.min(12,Math.ceil(L.length/3));
    const ids=[]; L.forEach((l,i)=>findIds(l).forEach(x=>ids.push({...x,line:i,recip:recip.has(i),upper:i<tc})));
    top.forEach((l,i)=>findIds(l).forEach(x=>{ const y=ids.find(y=>y.id===x.id); if(y) y.upper=true; else ids.push({...x,line:-1-i,top:true,recip:false,upper:true}); }));
    const all=L.concat(top).join(' \n ');
    const fileId=((opts.fileName||'').match(/^(\d{9})[_\-\s]/)||[])[1]||'';
    const recipNames=new Set();
    // the recipient is the name right after "לכבוד" / "לקוח:" (same line or the next two), never the page's own title
    const nearRecip=new Set(); L.forEach((l,i)=>{ if(RECIP_CTX.test(l)) for(let k=i;k<=Math.min(L.length-1,i+2);k++) nearRecip.add(k); });
    const hk=nk(opts.header||''), headerIsRecip=hk.length>=3&&L.some((l,i)=>nearRecip.has(i)&&!RECIP_CTX.test(l)&&nk(l).includes(hk));
    const own=new Set(headerIsRecip?[]:[hk]); L.slice(0,3).forEach((l,i)=>{ const c=companyOf(l); if(c&&!RECIP_CTX.test(l)&&!nearRecip.has(i)) own.add(nk(c)); });
    L.forEach((l,i)=>{ if(!RECIP_CTX.test(l)) return;
      for(let k=i;k<=Math.min(L.length-1,i+2);k++){ const c=companyOf(k===i?l.replace(RECIP_CTX,' '):L[k]); if(c&&!own.has(nk(c))){ recipNames.add(nk(c)); break; } } });
    // company-like names with their line number
    const names=[];
    L.forEach((l,i)=>{ if(/בע"מ|שותפות\s*מוגבלת/.test(l)){ const m=l.match(/(.{2,60}?)\s*(?:בע"מ|שותפות\s*מוגבלת)/); const c=m&&cleanCompany(m[1].replace(RECIP_CTX,' ')); if(c&&goodName(c)) names.push({name:c,line:i,recip:recip.has(i)}); } });
    top.forEach((l,i)=>{ if(/בע"מ/.test(l)){ const m=l.match(/(.{2,60}?)\s*בע"מ/); const c=m&&cleanCompany(m[1]); if(c&&goodName(c)) names.push({name:c,line:-1-i,recip:false,top:true}); } });
    const latin=[];
    L.concat(top).forEach(l=>{ const m=l.match(/([A-Z][A-Z0-9&'\-. ]{2,40}?)[\s,]*(?:LTD|Ltd|L\.T\.D|INC|Inc|LLC|CO\.)(?![A-Za-z])/); if(m){ const n=m[1].replace(/[\s.\-]+$/,'').replace(/\s+/g,' ').trim(); if((n.match(/[A-Za-z]/g)||[]).length>=3) latin.push(n); } });
    const transfer=(all.match(/(?:שם\s*(?:ה)?חשבון(?:\s*להעברות)?|שם\s*המוטב|לפקודת)\s*:?\s*([^\n]{3,60})/)||[])[1]||'';
    /* every phone number and e-mail on the page (not on the customer's lines): a supplier's own details */
    const phones=new Set(), emails=new Set();
    L.map((l,i)=>[l,!recip.has(i)]).concat(top.map(l=>[l,true])).forEach(([l,ok])=>{ if(!ok) return;
      for(const m of l.matchAll(/(?:\+?972[\s\-]?|(?<!\d)0)(\d{1,2})[\s\-]?(\d{3})[\s\-]?(\d{3,4})(?!\d)/g)){ const d='0'+m[1]+m[2]+m[3]; if(d.length>=9&&d.length<=10) phones.add(d); }
      for(const m of l.matchAll(/[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}/gi)) emails.add(m[0].toLowerCase()); });
    return {lines:L,top,ids,recip,recipNames:[...recipNames],names,latin,fileId,ocr:!!opts.ocr,phones:[...phones],emails:[...emails],
      domains:domainsOf(all),header:opts.header||'',topHeader:opts.topHeader||'',
      transfer:transfer?companyOf(transfer):'',text:all};
  }
  /* Which business numbers and names belong to the recipient: the ones that repeat
     across files from different suppliers. */
  function batchRecipients(evs){
    const idDocs={}, nameDocs={};
    evs.forEach((ev,d)=>{
      new Set(ev.ids.filter(x=>x.strong).map(x=>x.id)).forEach(id=>(idDocs[id]=idDocs[id]||new Set()).add(d));
      new Set(ev.names.map(x=>nk(x.name)).concat(ev.recipNames)).forEach(n=>(nameDocs[n]=nameDocs[n]||new Set()).add(d));
    });
    const ids=new Set(), names=new Set();
    for(const [id,docs] of Object.entries(idDocs)){
      if(docs.size<2) continue;
      const others=new Set(); docs.forEach(d=>evs[d].ids.forEach(x=>{ if(x.id!==id&&x.strong) others.add(x.id); }));
      if(others.size>=3) ids.add(id);
    }
    for(const [n,docs] of Object.entries(nameDocs)){
      if(docs.size<2||n.length<3) continue;
      const others=new Set(); docs.forEach(d=>evs[d].ids.forEach(x=>{ if(x.strong) others.add(x.id); }));
      if(others.size>=4) names.add(n);
    }
    return {ids,names};
  }
  /* Pick the supplier for one document. ctx: {recipIds:Set, recipNames:Set, learned:{ids,domains}} */
  /* A name printed on two lines at the top of a receipt ("א.י שמחי לבית" / "ולבניין בע\"מ"): join the first part back */
  const NAMEISH=/^[א-תA-Za-z."'״׳\- ]{2,28}$/;
  function joinNameLine(r,ev){
    if(!r||!r.name||!/^(?:top|header|company|id)$/.test(r.how)) return r;
    const k=s=>String(s||'').replace(/בע["'״׳]*מ/g,'').replace(/[^א-תA-Za-z]/g,'');
    const key=k(r.name); if(!key) return r;
    for(const src of [ev.top||[],ev.lines||[]]){
      const i=src.findIndex(l=>k(l).includes(key)); if(i<=0) continue;
      const cur=src[i].trim(), prev=String(src[i-1]||'').trim();
      if(!NAMEISH.test(prev)||RECIP_CTX.test(prev)||ADDR.test(prev)||prev.split(/\s+/).length>4) continue;
      const words=cleanSupplierName(cur).split(/\s+/).filter(Boolean).length;
      if(/^ו[א-ת]/.test(cleanSupplierName(cur))||(i===1&&words<=2&&/בע["'״׳]*מ/.test(cur))){ const nm=cleanSupplierName(prev+' '+cur); if(nm&&nameOk(nm)) return Object.assign({},r,{name:nm}); }
      break;
    }
    return r;
  }
  function resolveSupplier(ev,ctx){
    const r=joinNameLine(resolveSupplierCore(ev,ctx),ev); const x=r.id&&ev.ids.find(y=>y.id===r.id); if(x&&x.vatFile) r.vatFile=true; return r;
  }
  /* What the office already knows about a supplier: business number, e-mail, website, phone, words only it prints, its logo */
  function knowMatch(ev,tb,issuerIds){
    for(const x of issuerIds) if(tb.ids[x.id]) return {name:tb.ids[x.id],how:'team',id:x.id,by:'ח.פ/ע.מ'};
    for(const e of ev.emails||[]) if(tb.emails&&tb.emails[e]) return {name:tb.emails[e],how:'team',id:'',by:'מייל'};
    for(const d of ev.domains) if(tb.domains[d]) return {name:tb.domains[d],how:'team',id:'',by:'אתר'};
    for(const p of ev.phones||[]) if(tb.phones&&tb.phones[p]) return {name:tb.phones[p],how:'team',id:'',by:'טלפון'};
    if(tb.phones){ /* a scan often misreads one digit of a phone number: accept one wrong digit when only one supplier fits */
      const near=new Set(); for(const p of ev.phones||[]) for(const q in tb.phones){ if(q.length!==p.length||q.length<9) continue; let d=0; for(let i=0;i<q.length&&d<2;i++) if(q[i]!==p[i]) d++; if(d===1) near.add(tb.phones[q]); }
      if(near.size===1) return {name:[...near][0],how:'team',id:'',by:'טלפון'}; }
    if(tb.keys&&tb.keys.length){ const head=ev.lines.slice(0,18).concat(ev.top).join(' '); const k=tb.keys.find(k=>k.words.every(w=>head.includes(w))); if(k) return {name:k.name,how:'team',id:'',by:'מילים'}; }
    if(ev.logo&&tb.logos&&tb.logos.length){ let best=null; tb.logos.forEach(l=>{ const d=hamming(ev.logo,l.h); if(d!=null&&(!best||d<best.d)) best={d,name:l.name}; }); if(best&&best.d<=0.12) return {name:best.name,how:'team',id:'',by:'לוגו'}; }
    if(ev.layout&&tb.layouts&&tb.layouts.length){ let best=null, second=null; tb.layouts.forEach(l=>{ const d=hamming(ev.layout,l.h); if(d==null) return; if(!best||d<best.d){ if(best&&best.name!==l.name) second=best; best={d,name:l.name}; } else if(l.name!==best.name&&(!second||d<second.d)) second={d,name:l.name}; });
      if(best&&best.d<=0.14&&(!second||second.d-best.d>=0.04)) return {name:best.name,how:'team',id:'',by:'מבנה הדף'}; }
    return null;
  }
  function hamming(a,b){ if(!a||!b||a.length!==b.length) return null; let n=0; for(let i=0;i<a.length;i++){ let x=parseInt(a[i],16)^parseInt(b[i],16); while(x){ n+=x&1; x>>=1; } } return n/(a.length*4); }
  function resolveSupplierCore(ev,ctx){
    ctx=ctx||{}; const rIds=ctx.recipIds||new Set(), rNames=ctx.recipNames||new Set(), learned=ctx.learned||{ids:{},domains:{}};
    const isRecipName=n=>{ const k=nk(n); if(!k) return true; if(ev.recipNames.includes(k)) return true; for(const r of rNames){ if(r&&(k===r||(r.length>=5&&(k.includes(r)||r.includes(k))))) return true; } return false; };
    /* ids near "לכבוד" usually belong to the customer, but when two columns share lines a strongly-labelled
       number there can still be the supplier's: keep those, after all the others */
    const issuerIds=ev.ids.filter(x=>!x.cust&&!rIds.has(x.id)&&(!x.recip||x.id===ev.fileId||(x.strong&&!x.vatFile&&ev.ids.some(y=>y.cust))))
      .sort((a,b)=>(a.recip?1:0)-(b.recip?1:0)||(a.vatFile?1:0)-(b.vatFile?1:0));
    // 1. learned from your corrections
    for(const x of issuerIds) if(learned.ids[x.id]) return {name:learned.ids[x.id],how:'learned',id:x.id};
    for(const d of ev.domains) if(learned.domains[d]) return {name:learned.domains[d],how:'learned',id:''};
    // 1a. the team's supplier book (built by the files clerk from documents he checked)
    const tb=ctx.team; if(tb){ const k=knowMatch(ev,tb,issuerIds); if(k) return k; }
    const pickId=()=>{ const f=issuerIds.find(x=>x.id===ev.fileId); if(f) return f;
      return issuerIds.find(x=>x.strong&&x.upper)||issuerIds.find(x=>x.strong)||issuerIds.find(x=>x.labelled&&x.upper)||issuerIds.find(x=>x.labelled)||issuerIds[0]||null; };
    const idx=pickId();
    // 1b. the official name from the Companies Registrar, when we looked the number up
    const reg=idx&&ctx.registry&&ctx.registry[idx.id];
    if(reg&&reg.n&&!isRecipName(reg.n)&&!ev.domains.some(d=>DOMAIN_NAMES[d])) return {name:reg.n,how:'registry',id:idx.id};
    // 2. known supplier website / email
    for(const d of ev.domains) if(DOMAIN_NAMES[d]) return {name:DOMAIN_NAMES[d],how:'site',id:idx?idx.id:''};
    // 3. name written next to the supplier's business number
    const pos=x=>x.line>=0?x.line:-1-x.line, side=x=>x.line>=0;
    const addrish=l=>ADDR.test(l)||/אזור\s*תעשי|א\.ת\.?(?=\s|$)|מרכז\s*מסחרי/.test(l)||/(?:^|\D)\d{5,7}(?:\D|$)/.test(l.replace(/\d[\d\- ]{7,13}\d/g,' ').replace(/0\d{1,2}-?\d{7}/g,' '));
    const onlyAddress=h=>{ const w=h.split(' ').filter(x=>x.length>1); const ls=ev.lines.concat(ev.top).filter(l=>w.every(x=>l.includes(x))); return ls.length>0&&ls.every(addrish); };
    const headers=[ev.topHeader,ev.header].map(cleanSupplierName).filter(h=>nameOk(h)&&!isRecipName(h)&&!onlyAddress(h)).sort((a,b)=>heb(b)-heb(a));
    if(ev.ocr){ const tn=ev.names.find(x=>x.top&&!isRecipName(x.name)&&nameOk(cleanSupplierName(x.name))); if(tn) return {name:cleanSupplierName(tn.name),how:'top',id:idx?idx.id:''}; }
    const latinName=(ev.latin||[]).find(n=>!isRecipName(n));
    if(ev.ocr&&latinName) return {name:latinName,how:'english',id:idx?idx.id:''};
    if(ev.ocr&&headers.length) return {name:headers[0],how:'header',id:idx?idx.id:''};
    if(ev.ocr) for(const l of ev.top.concat(ev.lines.slice(0,6))){ if(RECIP_CTX.test(l)) break; const v=companyOf(l); if(v&&!isRecipName(v)) return {name:v,how:'top',id:idx?idx.id:''}; }
    if(idx){
      const same=(idx.line>=0?ev.lines[idx.line]:ev.top[-1-idx.line])||'';
      const n=idx.recip?'':companyOf(same);
      if(n&&!isRecipName(n)) return {name:n,how:'id',id:idx.id};
      const near=ev.names.find(x=>!x.recip&&side(x)===side(idx)&&Math.abs(pos(x)-pos(idx))<=4&&!isRecipName(x.name)&&nameOk(cleanSupplierName(x.name)));
      if(near) return {name:cleanSupplierName(near.name),how:'id',id:idx.id};
      if(headers.length) return {name:headers[0],how:'header',id:idx.id};
      for(let k=1;k<=4&&!idx.recip;k++){
        const i=pos(idx)-k; if(i<0) break;
        const raw=String((side(idx)?ev.lines[i]:ev.top[i])||'').trim();
        if(/^[A-Z][A-Za-z0-9&'.\- ]{2,30}$/.test(raw)&&(raw.match(/[A-Za-z]/g)||[]).length>=4&&raw.split(' ').length<=3&&!/^(?:PDF|TAX|INVOICE|RECEIPT|COPY|ORIGINAL|PAGE|TEL|FAX|VAT|DATE|TOTAL)$/i.test(raw)&&!isRecipName(raw)) return {name:raw,how:'english',id:idx.id};
        if(side(idx)&&ev.recip.has(i)) continue;
        const v=companyOf(side(idx)?ev.lines[i]:ev.top[i]);
        if(v&&!isRecipName(v)) return {name:v,how:'id',id:idx.id};
      }
    }
    // 4. bank-transfer account name
    if(ev.transfer&&!isRecipName(ev.transfer)) return {name:ev.transfer,how:'transfer',id:idx?idx.id:''};
    // 5. a company name ("בע"מ") that is not the recipient
    const nm=ev.names.filter(x=>!x.recip&&!isRecipName(x.name)).sort((a,b)=>(a.top?0:1)-(b.top?0:1));
    const nmOk=nm.map(x=>cleanSupplierName(x.name)).filter(nameOk);
    if(nmOk.length) return {name:nmOk[0],how:'company',id:idx?idx.id:''};
    if(latinName) return {name:latinName,how:'english',id:idx?idx.id:''};
    // 6. the big title at the top of the page
    if(headers.length) return {name:headers[0],how:'header',id:idx?idx.id:''};
    // 7. a known brand mentioned at the top
    const head=ev.lines.slice(0,12).concat(ev.top);
    for(const k of [...KNOWN].sort((a,b)=>b.length-a.length)) if(head.some(l=>hasWord(l,k))) return {name:k,how:'known',id:idx?idx.id:''};
    return {name:'',how:'',id:idx?idx.id:''};
  }
  /* ---------- end of supplier identification ---------- */
  /* How sure Mahdek is (0–100): where the supplier's name came from, a valid business number, the type and the number found */
  const HOW_SCORE={learned:55,team:55,registry:50,site:50,id:40,transfer:35,company:30,english:25,top:22,header:22,known:20};
  const STRONG_HOW=new Set(['learned','team','registry','site']);
  function confOf(res,type,num,ev){
    let s=HOW_SCORE[res&&res.how]||0;
    if(res&&res.how==='team'&&/מילים|מבנה/.test(res.by||'')) s-=8;
    if(res&&res.id&&validId(res.id)) s+=15;
    if(type) s+=15; if(num) s+=15;
    if(res&&res.name&&!STRONG_HOW.has(res.how)&&!nameOk(cleanSupplierName(res.name))) s-=15;
    if(ev&&ev.ocr&&!STRONG_HOW.has(res&&res.how)) s=Math.min(s,54);  /* a name read off a scan is a guess until the office knows this supplier */
    s=Math.max(0,Math.min(100,s)); return {score:s,level:s>=80?'high':s>=55?'medium':'low'};
  }
  /* Several readings of the same scan: put together everything any of them found (numbers, phones, mail, sites) */
  function mergeEvidence(evs){
    const b=Object.assign({},evs[0]); const seen=new Set(b.ids.map(x=>x.id));
    b.ids=b.ids.slice(); b.phones=(b.phones||[]).slice(); b.emails=(b.emails||[]).slice(); b.domains=(b.domains||[]).slice();
    evs.slice(1).forEach(e=>{ e.ids.forEach(x=>{ if(!seen.has(x.id)){ seen.add(x.id); b.ids.push(Object.assign({},x,{line:-9999})); } });
      (e.phones||[]).forEach(p=>{ if(!b.phones.includes(p)) b.phones.push(p); }); (e.emails||[]).forEach(p=>{ if(!b.emails.includes(p)) b.emails.push(p); }); (e.domains||[]).forEach(p=>{ if(!b.domains.includes(p)) b.domains.push(p); }); });
    return b;
  }
  /* Pick the best of several readings: what the office already knows wins; otherwise the reading Mahdek is surest about */
  function pickDeep(reads,ctx){
    const merged=mergeEvidence(reads.map(r=>r.ev)), rm=resolveSupplier(merged,ctx||{});
    const type=reads.map(r=>r.type).find(Boolean)||'';
    if(STRONG_HOW.has(rm.how)){ const best=reads.find(r=>r.num)||reads[0]; return {ev:merged,type,num:best.num,pick:'merged'}; }
    let best=null; reads.forEach((r,i)=>{ const c=confOf(resolveSupplier(r.ev,ctx||{}),r.type,r.num).score; if(!best||c>best.c) best={c,i}; });
    const r=reads[best.i], key=n=>String(n||'').replace(/["'`׳״.\-\s]/g,''), mine=key(resolveSupplier(r.ev,ctx||{}).name);
    const agree=mine?reads.filter(x=>key(resolveSupplier(x.ev,ctx||{}).name)===mine).length:0;
    return {ev:Object.assign(mergeEvidence([r.ev].concat(reads.filter(x=>x!==r).map(x=>x.ev))),{lines:r.ev.lines,top:r.ev.top,names:r.ev.names,header:r.ev.header,topHeader:r.ev.topHeader,agree}),type:r.type||type,num:r.num||reads.map(x=>x.num).find(Boolean)||'',pick:best.i};
  }
  function docSupplier(lines){ return resolveSupplier(buildEvidence(lines,{header:lines.header}),{}).name; }
  /* ---------- Deep analysis of one document: amounts, VAT, date, allocation number, checks ---------- */
  const MONEY=/(?<![\d.,])(?:₪\s*)?(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+\.\d{2})(?![\d%])(?!\s*%)/g;
  const L_TOTAL=/סה["״']?כ\s*(?:ל\s*)?תשלום|לתשלום|סה["״']?כ\s*כולל\s*מע["״']?מ|כולל\s*מע["״']?מ|סה["״']?כ\s*מחיר|סה["״']?כ\s*נותר|סה["״']?כ\s*קבלה|סכום\s*(?:ה)?(?:עסקה|חשבונית)|total|amount\s*due/i;
  const L_BEFORE=/לפני\s*מע["״']?מ|ללא\s*מע["״']?מ|חייב(?:ים|ת)?\s*(?:ב)?מע["״']?מ|סכום\s*חייב|אחרי\s*הנחה|נטו|subtotal|before\s*vat/i;
  const L_VAT=/מע["״']?מ|vat/i, L_NOTVAT=/עוסק|תיק|מס['׳]?\s*עוסק|פטור|רשום/;
  const L_DATE_BAD=/הדפסה|הופק|פירעון|תוקף|לידה|הנפקה\s*כרטיס|valid|exp/i;
  const r2=x=>Math.round(x*100)/100;
  const ALLOC_FROM=[['2024-05-05',25000],['2025-01-01',20000],['2026-01-01',10000],['2026-06-01',5000]];
  function allocThreshold(iso){ let t=null; for(const [d,v] of ALLOC_FROM) if(iso&&iso>=d) t=v; return t; }
  function moneyOf(line){ const out=[]; let m; MONEY.lastIndex=0; while((m=MONEY.exec(line))){ const v=parseFloat(m[1].replace(/,/g,'')); if(v>0&&v<1e8) out.push(v); } return out; }
  function findDates(lines){
    const out=[]; lines.forEach((l,i)=>{ const re=/(?<!\d)(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4}|\d{2})(?!\d)/g; let m;
      while((m=re.exec(l))){ let d=+m[1], mo=+m[2], y=+m[3]; if(y<100) y+=2000; if(mo<1||mo>12||d<1||d>31||y<2015||y>2035) continue;
        const iso=`${y}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`; const lab=/תאריך|date/i.test(l), bad=L_DATE_BAD.test(l.slice(Math.max(0,m.index-18),m.index+12));
        out.push({iso,i,lab,bad}); } });
    return out;
  }
  function analyzeLines(lines,opts){
    opts=opts||{}; const type=opts.type||'', ids=opts.ids||[];
    const L=(lines||[]).map(l=>String(l||'').replace(/([א-ת])\s*(["״'׳`]{1,2})\s*([א-ת])/g,'$1"$3').replace(/\s+/g,' '));
    const vals=[]; let carry=null;
    L.forEach((l,i)=>{ const ms=moneyOf(l); const lab={t:L_TOTAL.test(l),b:L_BEFORE.test(l),v:L_VAT.test(l)&&!L_NOTVAT.test(l)&&!L_BEFORE.test(l)&&!/כולל/.test(l)};
      if(!ms.length){ if(lab.t||lab.b||lab.v) carry={lab,i}; return; }
      const use=(lab.t||lab.b||lab.v)?lab:(carry&&i-carry.i<=1?carry.lab:{});
      const sum=/סה"?כ|סכום|total/i.test(l)&&!lab.b&&!lab.v;
      ms.forEach(v=>vals.push({v,i,t:!!use.t,b:!!use.b,vat:!!use.v,s:sum})); carry=null; });
    const rateHit=(L.join(' ').match(/(17|18)(?:[.,]0+)?\s*%/)||[])[1];
    const exempt=/עוסק\s*פטור|פטור\s*ממע["״']?מ|אינו\s*חייב\s*במע/.test(L.join(' '))||type==='קבלה';
    let best=null;
    const T=vals.filter(x=>x.t), V=vals.filter(x=>x.vat), all=vals;
    const near=(a,b)=>Math.abs(a-b)<=Math.max(0.05,Math.abs(b)*0.002);
    for(const t of (T.length?T:all)) for(const v of all){ if(v.v>=t.v) continue; const b=t.v-v.v;
      for(const r of [0.18,0.17]){ if(!near(v.v,b*r)) continue;
        const bHit=all.some(x=>near(x.v,b)); const sc=(t.t?3:0)+(v.vat?3:0)+(bHit?2:0)+(r===0.18?0.5:0)+(String(Math.round(r*100))===rateHit?1:0)+t.v/1e9;
        if(!best||sc>best.sc) best={sc,total:t.v,vat:v.v,before:r2(b),rate:r*100}; } }
    /* part of the bill at 0% (phone and utility bills): total = taxable + VAT + zero-rated */
    if(!best||best.sc<3) for(const t of T) for(const v of V) for(const b of all){ if(b===t||b===v||b.v>=t.v) continue;
      for(const r of [0.18,0.17]){ if(!near(v.v,b.v*r)) continue; const rest=r2(t.v-b.v-v.v); if(rest<-0.05) continue;
        const restHit=rest<0.05||all.some(x=>near(x.v,rest)); if(!restHit) continue;
        const sc=3+3+(b.b?2:0)+(rest>0.05?0.5:1)+t.v/1e9; if(!best||sc>best.sc) best={sc,total:t.v,vat:v.v,before:b.v,rate:r*100,zero:rest>0.05?rest:0}; } }
    let total=null,vat=null,before=null,rate=null,how='',zero=0;
    if(best&&best.sc>=3){ ({total,vat,before,rate}=best); zero=best.zero||0; how='consistent'; }
    else{ const mx=a=>a.length?Math.max(...a.map(x=>x.v)):null;
      total=mx(T); if(total==null) total=mx(vals.filter(x=>x.s)); vat=V.length?V[V.length-1].v:null; before=mx(vals.filter(x=>x.b));
      if(exempt&&total!=null){ vat=0; before=total; rate=0; how='exempt'; }
      else if(total!=null&&vat==null&&before!=null&&before<total){ vat=r2(total-before); how='derived'; }
      else if(total!=null&&vat!=null&&before==null){ before=r2(total-vat); how='derived'; }
      else how=total!=null?'partial':'';
      if(before&&vat) rate=Math.round(vat/before*1000)/10; }
    const ds=findDates(L); const pick=ds.find(d=>d.lab&&!d.bad)||ds.find(d=>!d.bad)||ds[0]||null;
    let alloc='', allocLabel=false;
    for(let i=0;i<L.length;i++){ if(!/הקצאה|allocation/i.test(L[i])) continue; allocLabel=true;
      for(let k=i;k<=Math.min(L.length-1,i+2)&&!alloc;k++){ const seg=k===i?L[i].slice(L[i].search(/הקצאה|allocation/i)):L[k]; const m=seg.match(/(?<!\d)(\d{9})(?!\d)/); if(m&&!ids.includes(m[1])) alloc=m[1]; } if(alloc) break; }
    let recipient='';
    const cleanR=s=>String(s||'').replace(/\d{1,2}[\/.]\d{1,2}[\/.]\d{2,4}/g,' ').replace(/(?:תאריך|מספרכם|הדפסה|שעה|הקצאה|מס\s*\.?\s*לקוח|לקוח|טלפון|ח\s*\.?\s*פ|ע\s*\.?\s*מ)[^א-ת]*(?:[א-ת]+\s*:)?/g,' ').replace(/[\d:()\[\]|]+/g,' ').replace(/\s+/g,' ').trim();
    for(let i=0;i<L.length;i++){ const m=L[i].match(/לכבוד\s*:?\s*(.*)$/); if(!m) continue;
      for(const cand of [m[1],L[i+1],L[i+2],L[i+3]]){ const v=cleanR(cand); if((v.match(/[א-תA-Za-z]/g)||[]).length>=3&&!/^מס\b|^מספר|דף\s*מס|עוסק|מורשה|סוכן|מסמך|תוקף|חשבונית/.test(v)){ recipient=v.slice(0,50); break; } } break; }
    return {total,vat,before,rate,zero,amountsHow:how,exempt,date:pick?pick.iso:'',dateLabelled:!!(pick&&pick.lab),alloc,allocLabel,recipient};
  }
  const DEDUCT_TYPES=new Set(['חשבונית מס','חשבונית מס קבלה','חשבונית זיכוי','חשבונית']);
  function docChecks(a,ctx){
    ctx=ctx||{}; const out=[], add=(level,text)=>out.push({level,text});
    const type=ctx.type||'', today=ctx.today||new Date().toISOString().slice(0,10);
    if(!type) add('warn','סוג המסמך לא זוהה');
    else if(DEDUCT_TYPES.has(type)) add('ok',`${type}: מאפשר ניכוי מע"מ תשומות`);
    else if(/קבלה|עסקה|דרישת\s*תשלום|הצעת|משלוח/.test(type)) add('bad',`${type}: לא חשבונית מס, אי אפשר לנכות ממנו מע"מ`);
    if(a.total==null) add('warn','לא נמצא סכום לתשלום');
    else if(a.amountsHow==='consistent') add('ok',`החשבון מסתדר: ${fmtN(a.before)} + מע"מ ${fmtN(a.vat)}`+(a.zero?` + פטור/0% ${fmtN(a.zero)}`:'')+` = ${fmtN(a.total)}`);
    else if(a.amountsHow==='exempt') add('ok','ללא מע"מ (עוסק פטור / קבלה)');
    else if(a.amountsHow==='derived') add('warn','חלק מהסכומים חושב ולא נמצא מודפס – לבדוק מול המסמך');
    else add('warn','הסכומים לא מסתדרים או לא נמצאו כולם – לבדוק ידנית');
    if(a.rate&&a.date){ const exp=a.date>='2025-01-01'?18:17; if(Math.abs(a.rate-exp)>0.6) add('warn',`שיעור המע"מ ${a.rate}% – בתאריך הזה השיעור הוא ${exp}%`); }
    if(!a.date) add('warn','תאריך המסמך לא נמצא');
    else{
      if(a.date>today) add('warn','התאריך במסמך בעתיד');
      if(DEDUCT_TYPES.has(type)){ const d=new Date(a.date+'T00:00:00'); d.setMonth(d.getMonth()+6); const left=Math.round((d-new Date(today+'T00:00:00'))/864e5);
        if(left<0) add('bad',`עברו 6 חודשים מתאריך החשבונית – לא ניתן לנכות את המע"מ (מאז ${-left} ימים)`);
        else if(left<=45) add('warn',`נשארו ${left} ימים לנכות את המע"מ (עד ${d.toISOString().slice(0,10).split('-').reverse().join('.')})`);
        else add('ok',`אפשר לנכות את המע"מ עד ${d.toISOString().slice(0,10).split('-').reverse().join('.')}`); } }
    const thr=allocThreshold(a.date);
    if(DEDUCT_TYPES.has(type)&&a.before!=null&&thr!=null){
      if(a.before>thr){ if(a.alloc) add('ok',`מספר הקצאה ${a.alloc} (נדרש מעל ${fmtN(thr)} ₪ לפני מע"מ)`); else add('bad',`חסר מספר הקצאה – נדרש מעל ${fmtN(thr)} ₪ לפני מע"מ, ובלעדיו אין ניכוי מע"מ`); }
      else add('ok',`לא נדרש מספר הקצאה (עד ${fmtN(thr)} ₪ לפני מע"מ)`+(a.alloc?` · מופיע ${a.alloc}`:''));
    } else if(a.alloc) add('ok',`מספר הקצאה ${a.alloc}`);
    if(ctx.supplierId){ if(!validId(ctx.supplierId)) add('bad','מספר העוסק של הספק לא תקין (ספרת ביקורת)'); }
    else if(DEDUCT_TYPES.has(type)) add('warn','לא נמצא מספר עוסק/ח.פ של הספק');
    if(ctx.dupOf) add('bad',`כפול: אותו ספק ואותו מספר כמו ${ctx.dupOf}`);
    if(ctx.reg&&ctx.reg.s&&!/פעילה/.test(ctx.reg.s)) add('bad',`ברשם החברות הספק מסומן: ${ctx.reg.s}`);
    if(ctx.reg&&ctx.reg.v&&/כן|מפר/.test(ctx.reg.v)) add('bad','ברשם החברות הספק מסומן כ"מפרה"');
    return out;
  }
  function fmtN(x){ return x==null?'':Number(x).toLocaleString('he-IL',{minimumFractionDigits:2,maximumFractionDigits:2}); }
  /* Text from a photo or scan, read on this computer */
  let ocrWorker=null;
  async function getOcr(){
    if(ocrWorker) return ocrWorker;
    await need('tess');
    ocrWorker=await window.Tesseract.createWorker(['heb','eng'],1);
    return ocrWorker;
  }
  async function toCanvas(src,w,h,max){
    const s=Math.min(1,max/Math.max(w,h));
    const c=document.createElement('canvas'); c.width=Math.round(w*s); c.height=Math.round(h*s);
    const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height); g.drawImage(src,0,0,c.width,c.height);
    return c;
  }
  /* Till receipts are long and narrow: keep their width readable (a 4:1 slip scaled to 2200px would leave tiny text) */
  const longSide=(w,h,base)=>{ const r=Math.max(w,h)/Math.max(1,Math.min(w,h)); return r>1.8?Math.min(4400,Math.round(1300*r)):base; };
  /* A photo of a receipt lying on a table: cut away the dark background around the paper */
  function cropPaper(c){
    try{
      const s=Math.min(1,240/Math.max(c.width,c.height)), w=Math.max(8,Math.round(c.width*s)), h=Math.max(8,Math.round(c.height*s));
      const t=document.createElement('canvas'); t.width=w; t.height=h; const g=t.getContext('2d'); g.drawImage(c,0,0,w,h);
      const d=g.getImageData(0,0,w,h).data, L=new Float32Array(w*h); let sum=0;
      for(let i=0;i<w*h;i++){ const v=(d[i*4]*299+d[i*4+1]*587+d[i*4+2]*114)/1000; L[i]=v; sum+=v; }
      const thr=Math.max(140,Math.min(215,sum/(w*h)+25));
      const colF=x=>{ let n=0; for(let y=0;y<h;y++) if(L[y*w+x]>thr) n++; return n/h; };
      const run=(n,f)=>{ let best=[0,-1],a=-1; for(let i=0;i<=n;i++){ const on=i<n&&f(i)>0.45; if(on&&a<0) a=i; if(!on&&a>=0){ if(i-1-a>best[1]-best[0]) best=[a,i-1]; a=-1; } } return best; };
      const [x0,x1]=run(w,colF); if(x1<0) return c;
      const rowF=y=>{ let n=0; for(let x=x0;x<=x1;x++) if(L[y*w+x]>thr) n++; return n/(x1-x0+1); };
      const [y0,y1]=run(h,rowF); if(y1<0) return c;
      const cw=(x1-x0+1)/w, ch=(y1-y0+1)/h;
      if(cw>0.85&&ch>0.85) return c;
      if(cw<0.12||ch<0.25) return c;
      const m=2, X0=Math.max(0,(x0-m)/s), Y0=Math.max(0,(y0-m)/s), X1=Math.min(c.width,(x1+1+m)/s), Y1=Math.min(c.height,(y1+1+m)/s);
      const o=document.createElement('canvas'); o.width=Math.round(X1-X0); o.height=Math.round(Y1-Y0);
      const og=o.getContext('2d'); og.fillStyle='#fff'; og.fillRect(0,0,o.width,o.height); og.drawImage(c,X0,Y0,X1-X0,Y1-Y0,0,0,o.width,o.height);
      return o;
    }catch(_){ return c; }
  }
  async function imageCanvas(file){ const b=await createImageBitmap(file,{imageOrientation:'from-image'});
    const raw=await toCanvas(b,b.width,b.height,3000), c=cropPaper(raw);
    return c===raw?toCanvas(b,b.width,b.height,longSide(b.width,b.height,2200)):toCanvas(c,c.width,c.height,longSide(c.width,c.height,2200)); }
  async function pdfCanvas(file){
    await need('pdfjs');
    const pdf=await window.pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;
    try{
      const page=await pdf.getPage(1); const v1=page.getViewport({scale:1});
      const vp=page.getViewport({scale:longSide(v1.width,v1.height,2000)/Math.max(v1.width,v1.height)});
      const c=document.createElement('canvas'); c.width=Math.round(vp.width); c.height=Math.round(vp.height);
      const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height);
      await page.render({canvasContext:g,viewport:vp}).promise; return c;
    }finally{ pdf.destroy(); }
  }
  async function ocrLines(canvas){
    const w=await getOcr(); const r=await w.recognize(canvas);
    const out=(r.data.text||'').split('\n').map(l=>normQ(l).replace(/\s+/g,' ').trim()).filter(l=>l.replace(/[^א-תa-zA-Z0-9]/g,'').length>=2);
    let L=r.data.lines;
    if(!L&&r.data.blocks){ L=[]; r.data.blocks.forEach(b=>(b.paragraphs||[]).forEach(p=>(p.lines||[]).forEach(l=>L.push(l)))); }
    if(L&&L.length){
      const H=canvas.height;
      const items=L.filter(l=>l.bbox&&l.text&&(l.confidence==null||l.confidence>40)).map(l=>({s:normQ(l.text).replace(/\s+/g,' ').trim(),x:l.bbox.x1,y:H-l.bbox.y0,h:l.bbox.y1-l.bbox.y0}));
      out.header=headerFrom(items,H); out.topHeader=headerFrom(items,0); out.topCount=L.filter(l=>l.bbox&&l.bbox.y1<=H/3).length;
      const tl=L.find(l=>l.bbox&&l.text&&/חשבונ|קבלה|כבלה|חשבר/.test(l.text)&&l.bbox.y0<H*0.6);
      if(tl) out.titleBox={y0:tl.bbox.y0,y1:tl.bbox.y1};
    }
    return out;
  }
  /* Read the top of the first page again, sharper: more contrast, twice the size, one text block.
     This is where the supplier's name and logo usually are. */
  async function topPass(full){
    const c=document.createElement('canvas'); const h=Math.round(full.height*0.3);
    c.width=full.width*2; c.height=h*2;
    const g=c.getContext('2d'); g.imageSmoothingQuality='high'; g.drawImage(full,0,0,full.width,h,0,0,c.width,c.height);
    try{
      const img=g.getImageData(0,0,c.width,c.height), d=img.data, hist=new Array(256).fill(0), n=c.width*c.height;
      for(let i=0;i<d.length;i+=4){ const v=(d[i]*299+d[i+1]*587+d[i+2]*114)/1000|0; d[i]=v; hist[v]++; }
      let lo=0,hi=255,acc=0; while(lo<255&&(acc+=hist[lo])<n*0.02) lo++; acc=0; while(hi>0&&(acc+=hist[hi])<n*0.02) hi--;
      const span=Math.max(1,hi-lo);
      for(let i=0;i<d.length;i+=4){ const v=Math.max(0,Math.min(255,(d[i]-lo)*255/span)); d[i]=d[i+1]=d[i+2]=v; }
      g.putImageData(img,0,0);
    }catch(_){}
    const w=await getOcr();
    try{ await w.setParameters({tessedit_pageseg_mode:'6'}); }catch(_){}
    try{ return await ocrLines(c); }
    finally{ try{ await w.setParameters({tessedit_pageseg_mode:'3'}); }catch(_){} }
  }
  /* Read the title line of a scan again to catch its number: the band around it, twice the size,
     coloured ink made dark (receipt books print the number in red), sparse-text mode. */
  async function numPass(full,box,wide){
    const h=Math.max(12,box.y1-box.y0);
    const y0=Math.max(0,Math.round(box.y0-h*(wide?1.2:0.3))), y1=Math.min(full.height,Math.round(box.y1+h*(wide?1.2:0.05)));
    const sc=wide?2:Math.min(3,Math.max(0.5,60/h));   // title line alone, about 60px tall: big titles read better smaller
    const c=document.createElement('canvas'); c.width=Math.round(full.width*sc); c.height=Math.max(1,Math.round((y1-y0)*sc));
    const g=c.getContext('2d'); g.imageSmoothingQuality='high'; g.drawImage(full,0,y0,full.width,y1-y0,0,0,c.width,c.height);
    try{
      const img=g.getImageData(0,0,c.width,c.height), d=img.data, hist=new Array(256).fill(0), n=c.width*c.height;
      for(let i=0;i<d.length;i+=4){ const v=Math.min(d[i],d[i+1],d[i+2]); d[i]=v; hist[v]++; }
      let lo=0,hi=255,acc=0; while(lo<255&&(acc+=hist[lo])<n*0.02) lo++; acc=0; while(hi>0&&(acc+=hist[hi])<n*0.02) hi--;
      const span=Math.max(1,hi-lo);
      for(let i=0;i<d.length;i+=4){ const v=Math.max(0,Math.min(255,(d[i]-lo)*255/span)); d[i]=d[i+1]=d[i+2]=v; }
      g.putImageData(img,0,0);
    }catch(_){}
    const w=await getOcr();
    try{ await w.setParameters({tessedit_pageseg_mode:wide?'11':'6'}); }catch(_){}
    try{ const r=await w.recognize(c); return normQ(r.data.text||'').replace(/\s+/g,' ').trim(); }
    finally{ try{ await w.setParameters({tessedit_pageseg_mode:'3'}); }catch(_){} }
  }
  /* Read one document and collect what identifies its supplier */
  async function detectDocNow(file,kind){
    let lines=[], ocr=false, full=null, topRes=null;
    if(kind!=='image'){ try{ lines=await docLines(file); }catch(_){ lines=[]; } }
    if(lines.join('').replace(/\s/g,'').length<20||isGarbled(lines)){
      full=kind==='image'?await imageCanvas(file):await pdfCanvas(file);
      lines=await ocrLines(full); ocr=true;
    }
    if(!lines.length) return null;
    const opts={fileName:file.name,header:lines.header||'',ocr,topCount:lines.topCount||0};
    let ev=buildEvidence(lines,opts);
    if(ocr||!resolveSupplier(ev,{}).name){
      try{
        if(!full) full=kind==='image'?await imageCanvas(file):await pdfCanvas(file);
        const top=await topPass(full); topRes=top;
        ev=buildEvidence(lines,{...opts,topLines:top,topHeader:top.topHeader||''});
      }catch(_){}
    }
    let band='';
    if(ocr&&full){
      let box=lines.titleBox;
      if(!box&&topRes&&topRes.titleBox) box={y0:topRes.titleBox.y0/2,y1:topRes.titleBox.y1/2};
      if(box){
        try{ band=await numPass(full,box,false); }catch(_){}
        if(!docNumber({ocr:true,ids:ev.ids},band)){ try{ band=await numPass(full,box,true); }catch(_){} }
      }
    }
    const ctx0={learned,registry,team:teamBook};
    let out={ev,type:docType(ev.lines),num:docNumber(ev,band)};
    /* not sure yet: read the whole scan again, twice — bigger with more contrast, and with coloured ink made dark — and put the readings together */
    if(ocr&&full&&confOf(resolveSupplier(ev,ctx0),out.type,out.num).level!=='high'){
      const reads=[out];
      for(const mode of ['up','ink']){ try{ const c=prepCanvas(full,mode); const L=await ocrLines(c); if(!L.length) continue;
        const e=buildEvidence(L,{...opts,header:L.header||'',topCount:L.topCount||0,topLines:topRes||undefined,topHeader:topRes&&topRes.topHeader||''}); reads.push({ev:e,type:docType(e.lines),num:docNumber(e,'')}); }catch(_){} }
      if(reads.length>1){ const p=pickDeep(reads,ctx0); out={ev:p.ev,type:p.type,num:p.num,deep:true}; }
    }
    const wantPrints=teamBook&&((teamBook.logos&&teamBook.logos.length)||(teamBook.layouts&&teamBook.layouts.length));
    if(full||wantPrints){ try{ if(!full) full=kind==='image'?await imageCanvas(file):await pdfCanvas(file); out.ev.logo=logoHash(full); out.ev.layout=layoutHash(full); }catch(_){} }
    return out;
  }
  /* A small fingerprint of the top of the page (where the logo and the business name are): 48×12 brightness steps */
  function logoHash(canvas){
    const c=document.createElement('canvas'); c.width=49; c.height=12; const g=c.getContext('2d'); g.imageSmoothingQuality='high';
    g.fillStyle='#fff'; g.fillRect(0,0,49,12); g.drawImage(canvas,0,0,canvas.width,Math.round(canvas.height*0.22),0,0,49,12);
    const d=g.getImageData(0,0,49,12).data; let bits='';
    for(let y=0;y<12;y++) for(let x=0;x<48;x++){ const i=(y*49+x)*4, j=i+4; bits+=(d[i]+d[i+1]+d[i+2])>(d[j]+d[j+1]+d[j+2])?'1':'0'; }
    let hex=''; for(let i=0;i<bits.length;i+=4) hex+=parseInt(bits.slice(i,i+4),2).toString(16); return hex;
  }
  /* The whole page in 24×34 brightness steps: two documents from the same supplier's template look alike even when the scan is poor */
  function layoutHash(canvas){
    const W=25,H=34, c=document.createElement('canvas'); c.width=W; c.height=H; const g=c.getContext('2d'); g.imageSmoothingQuality='high';
    g.fillStyle='#fff'; g.fillRect(0,0,W,H); g.drawImage(canvas,0,0,canvas.width,canvas.height,0,0,W,H);
    const d=g.getImageData(0,0,W,H).data; let bits='';
    for(let y=0;y<H;y++) for(let x=0;x<W-1;x++){ const i=(y*W+x)*4, j=i+4; bits+=(d[i]+d[i+1]+d[i+2])>(d[j]+d[j+1]+d[j+2])?'1':'0'; }
    let hex=''; for(let i=0;i<bits.length;i+=4) hex+=parseInt(bits.slice(i,i+4).padEnd(4,'0'),2).toString(16); return hex;
  }
  /* A cleaner copy of a scan for another reading: 1.5× bigger, grey, contrast stretched; 'ink' also turns coloured ink (red receipt books) dark */
  function prepCanvas(full,mode){
    const s=Math.min(1.5,3000/Math.max(full.width,full.height)), c=document.createElement('canvas'); c.width=Math.round(full.width*s); c.height=Math.round(full.height*s);
    const g=c.getContext('2d'); g.imageSmoothingQuality='high'; g.drawImage(full,0,0,c.width,c.height);
    try{ const img=g.getImageData(0,0,c.width,c.height), d=img.data, hist=new Array(256).fill(0), n=c.width*c.height;
      for(let i=0;i<d.length;i+=4){ const v=mode==='ink'?Math.min(d[i],d[i+1],d[i+2]):(d[i]*299+d[i+1]*587+d[i+2]*114)/1000|0; d[i]=v; hist[v]++; }
      let lo=0,hi=255,acc=0; while(lo<255&&(acc+=hist[lo])<n*0.02) lo++; acc=0; while(hi>0&&(acc+=hist[hi])<n*0.02) hi--;
      const span=Math.max(1,hi-lo); for(let i=0;i<d.length;i+=4){ const v=Math.max(0,Math.min(255,(d[i]-lo)*255/span)); d[i]=d[i+1]=d[i+2]=v; }
      g.putImageData(img,0,0); }catch(_){}
    return c;
  }
  /* Learned suppliers: when you correct a name, Mahdek remembers the supplier's
     business number and website on this computer. */
  const LEARN_KEY='mahdek.learned.v1';
  let learned={ids:{},domains:{}};
  try{ const v=JSON.parse(localStorage.getItem(LEARN_KEY)||'null'); if(v&&v.ids&&v.domains) learned=v; }catch(_){}
  function saveLearned(){ try{ localStorage.setItem(LEARN_KEY,JSON.stringify(learned)); }catch(_){} }
  /* The team's supplier book: team/suppliers.json in the private repo, read with the mailbox key; kept in this browser for offline use */
  const TEAM_KEY='mahdek.teamsup.v1'; let teamBook=null;
  let bookRaw=null;
  const LESSON_KEY='mahdek.lessons.v1'; let lessons=[];
  try{ const v=JSON.parse(localStorage.getItem(LESSON_KEY)||'[]'); if(Array.isArray(v)) lessons=v; }catch(_){}
  window.addEventListener('mh:synced',e=>{ const n=e.detail&&e.detail.name; try{ if(n==='learned'){ const v=JSON.parse(localStorage.getItem(LEARN_KEY)||'null'); if(v&&v.ids&&v.domains) learned=v; } if(n==='lessons'){ const v=JSON.parse(localStorage.getItem(LESSON_KEY)||'[]'); if(Array.isArray(v)) lessons=v; } }catch(_){} });
  function indexSuppliers(list){ const t={ids:{},domains:{},emails:{},phones:{},keys:[],logos:[],layouts:[]};
    (list||[]).forEach(s=>{ if(!s||!s.name) return; const nm=String(s.name).slice(0,60);
      [s.id].concat(s.ids||[]).forEach(v=>{ const id=String(v||'').replace(/\D/g,''); if(id.length===9&&validId(id)) t.ids[id]=nm; });
      (s.domains||[]).forEach(d=>{ if(typeof d==='string'&&d.length>2) t.domains[d.toLowerCase().replace(/^www\./,'').split('.')[0]]=nm; });
      (s.emails||[]).forEach(e=>{ if(typeof e==='string'&&e.includes('@')){ t.emails[e.toLowerCase()]=nm; const dm=e.split('@')[1].split('.')[0].toLowerCase(); if(dm&&!GENERIC_DOMAINS.test(dm)) t.domains[dm]=nm; } });
      (s.phones||[]).forEach(p=>{ const d=String(p||'').replace(/\D/g,'').replace(/^972/,'0'); if(d.length<9) return; if(t.phones[d]&&t.phones[d]!==nm) t.phones[d]=null; else if(t.phones[d]!==null) t.phones[d]=nm; });
      (s.keywords||[]).forEach(k=>{ const w=String(k||'').split(/\s+/).filter(x=>x.length>1); if(w.length) t.keys.push({words:w,name:nm}); });
      (s.logos||[]).forEach(l=>{ if(typeof l==='string'&&/^[0-9a-f]{40,}$/.test(l)) t.logos.push({h:l,name:nm}); });
      (s.layouts||[]).forEach(l=>{ if(typeof l==='string'&&/^[0-9a-f]{150,}$/.test(l)) t.layouts.push({h:l,name:nm}); }); });
    for(const k in t.phones) if(!t.phones[k]) delete t.phones[k];  /* a phone printed for two different suppliers (a client's phone, a shared service line) identifies nobody */
    return t; }
  function rebuildKnow(){ teamBook=indexSuppliers(((bookRaw&&bookRaw.suppliers)||[]).concat(lessons)); }
  function setBook(b){ if(!b||!Array.isArray(b.suppliers)) return; bookRaw=b; rebuildKnow(); }
  function addLesson(s){ lessons=lessons.filter(x=>x.name!==s.name||x.id!==s.id).concat([s]).slice(-300); try{ localStorage.setItem(LESSON_KEY,JSON.stringify(lessons)); }catch(_){} rebuildKnow(); }
  rebuildKnow();
  try{ setBook(JSON.parse(localStorage.getItem(TEAM_KEY)||'null')); }catch(_){}
  let bookAt=0;
  async function loadBook(){ const M=window.__mhMail; if(!M||!M.hasToken()||Date.now()-bookAt<600000) return; bookAt=Date.now();
    try{ const b=await M.get('team/suppliers.json',true); if(b&&b.kind==='supplier-book'){ setBook(b); try{ localStorage.setItem(TEAM_KEY,JSON.stringify(b)); }catch(_){} } }catch(_){} }
  window.addEventListener('mh:mail',loadBook); setTimeout(loadBook,2500);
  function labelOf(sup,type,num){ return [sup,[type,last4(num)].filter(Boolean).join(' ')].filter(Boolean).join(' - ').replace(/[\\/:*?"<>|]/g,'-'); }
  /* Resolve every document of one upload together, so the recipient (who repeats) is never taken for the supplier */
  /* Companies Registrar (data.gov.il, open government data). Only a corporation's number is sent
     (companies 51-54/56, partnerships 55, non-profits 58) — never a document, and never a private person's ID. */
  const REG_KEY='mahdek.registry.v1', REG_API='https://data.gov.il/api/3/action/datastore_search';
  const REG_SETS={company:['f004176c-b85f-4542-8901-7b3176f9a054','מספר חברה'],partner:['139aa193-fabb-4f6b-a71b-0bb40fd73eb2','מספר שותפות'],npo:['be5b7935-3922-45d4-9638-08871b17ec95','מספר עמותה']};
  let registry={}; try{ registry=JSON.parse(localStorage.getItem(REG_KEY)||'{}')||{}; }catch(_){}
  const regBusy=new Set(), regFailed=new Set();
  function regSet(id){ if(!validId(id)) return null; const p=id.slice(0,2); return p==='55'?REG_SETS.partner:p==='58'?REG_SETS.npo:/^5[12346]$/.test(p)?REG_SETS.company:null; }
  function regName(rec){
    if(!rec) return '';
    let n=rec['שם חברה']||''; if(!n){ const k=Object.keys(rec).find(k=>/^שם/.test(k)&&!/אנגלית|לועזי|English/i.test(k)&&/[א-ת]/.test(String(rec[k]||''))); n=k?rec[k]:''; }
    return String(n).replace(/\s*\(?בע["״']?מ\)?\s*$/,'').replace(/[\\/:*?"<>|]/g,'-').replace(/\s+/g,' ').trim();
  }
  async function regFetch(id){
    const set=regSet(id); if(!set) return;
    for(const val of [Number(id),id]){
      const ctl=new AbortController(); const t=setTimeout(()=>ctl.abort(),9000);
      try{
        const r=await fetch(REG_API+'?resource_id='+set[0]+'&limit=1&filters='+encodeURIComponent(JSON.stringify({[set[1]]:val})),{signal:ctl.signal});
        if(!r.ok) throw new Error('http');
        const j=await r.json(); const rec=j&&j.result&&j.result.records&&j.result.records[0];
        if(rec){ const st=Object.keys(rec).find(k=>/סטטוס/.test(k)), vi=Object.keys(rec).find(k=>/מפר/.test(k)); registry[id]={n:regName(rec),s:st?String(rec[st]||''):'',v:vi?String(rec[vi]||''):'',t:Date.now()}; return; }
      }finally{ clearTimeout(t); }
    }
    registry[id]={n:'',t:Date.now()};
  }
  const CONFIDENT=new Set(['learned','team','site','registry','id']);
  /* Look up, in the background, the numbers of suppliers we are not sure about; call done() when names arrive */
  function verifyOnline(results,done){
    const todo=[...new Set(results.filter(r=>r&&r.res&&!CONFIDENT.has(r.res.how)&&r.res.id&&!r.res.vatFile&&regSet(r.res.id)).map(r=>r.res.id))]
      .filter(id=>!regBusy.has(id)&&!regFailed.has(id)&&!(registry[id]&&(registry[id].n||Date.now()-registry[id].t<30*864e5)));
    if(!todo.length) return;
    todo.forEach(id=>regBusy.add(id));
    (async()=>{
      let got=false;
      for(const id of todo){
        try{ await regFetch(id); if(registry[id]&&registry[id].n) got=true; }catch(_){ regFailed.add(id); }
        regBusy.delete(id);
      }
      try{ localStorage.setItem(REG_KEY,JSON.stringify(registry)); }catch(_){}
      if(got&&done) done();
    })();
  }
  /* Registry details for one corporation number (name, status, violator flag); fetched once and remembered */
  async function regInfo(id){
    if(!id||!regSet(id)) return null;
    const r=registry[id]; if(r&&r.n&&'s' in r&&Date.now()-r.t<30*864e5) return r;
    try{ await regFetch(id); try{ localStorage.setItem(REG_KEY,JSON.stringify(registry)); }catch(_){} }catch(_){ return null; }
    return registry[id]||null;
  }
  function labelBatch(list){
    const evs=list.map(x=>x.ev);
    const batch=batchRecipients(evs);
    return list.map(x=>{ const res=resolveSupplier(x.ev,{recipIds:batch.ids,recipNames:batch.names,learned,registry,team:teamBook}); if(PERSONAL_TYPES.has(x.type)){ const who=personName(x.ev.lines||[]); return {res:{name:who,how:who?'person':'',id:''},label:[x.type,who].filter(Boolean).join(' - '),conf:{score:who?70:55,level:'medium'}}; }
      if(EXTRA_TYPES.some(t=>t[1]===x.type)&&!/חשבוני|קבלה/.test(x.type)){ const lab=[x.type,res.name].filter(Boolean).join(' - '); return {res,label:lab,conf:confOf(res,x.type,'x',x.ev)}; }
      return {res,label:labelOf(res.name,x.type,x.num),conf:confOf(res,x.type,x.num,x.ev)}; });
  }
  function learnSupplier(ev,res,name,others){
    name=(name||'').split(' - ')[0].replace(/[\\/:*?"<>|]/g,'-').trim();
    if(!ev||!name||!/[א-תA-Za-z]{2}/.test(name)) return false;
    const batch=batchRecipients((others||[]).concat([ev]));
    let id=res&&res.id; if(!id||batch.ids.has(id)){ const x=ev.ids.find(x=>x.strong&&!x.recip&&!batch.ids.has(x.id))||ev.ids.find(x=>!x.recip&&!batch.ids.has(x.id)); id=x?x.id:''; }
    if(id) learned.ids[id]=name;
    ev.domains.forEach(d=>{ if(!DOMAIN_NAMES[d]) learned.domains[d]=name; });
    saveLearned();
    try{ const own=new Set(); (others||[]).filter(o=>!(id&&o.ids.some(x=>x.id===id))).forEach(o=>(o.phones||[]).forEach(p=>own.add(p)));  /* a phone also printed on another supplier's document of this batch belongs to the client */
      addLesson({name,id:id||'',phones:(ev.phones||[]).filter(p=>!own.has(p)&&p!==id),emails:(ev.emails||[]).slice(0,4),domains:ev.domains.filter(d=>!DOMAIN_NAMES[d]).slice(0,4),logos:ev.logo?[ev.logo]:[],layouts:ev.layout?[ev.layout]:[],at:new Date().toISOString(),by:'correction'}); }catch(_){}
    return !!(id||ev.domains.length||(ev.phones||[]).length||ev.logo);
  }
  let detectQueue=Promise.resolve();
  function detectDoc(file,kind){
    const job=detectQueue.then(()=>detectDocNow(file,kind||'pdf'));
    detectQueue=job.catch(()=>{});
    return job;
  }

  /* Read-only viewer for one file */
  const VW={token:0,ret:null};
  function vClose(){ $('vmodal').hidden=true; VW.token++; $('vPages').textContent=''; if(VW.ret&&VW.ret.focus) VW.ret.focus(); }
  async function viewDoc(file,title,kind,url,keep,only){
    const tok=++VW.token; VW.ret=document.activeElement;
    const box=$('vPages'); box.textContent='';
    $('vTitle').textContent=title; $('vMeta').textContent=file.name+' · '+size(file.size);
    $('vmodal').hidden=false; $('vClose').focus();
    if(kind==='image'){ const im=document.createElement('img'); im.src=url||URL.createObjectURL(file); im.alt=title; box.appendChild(im); return; }
    const wait=document.createElement('p'); wait.className='hint'; wait.textContent='טוען את המסמך…'; box.appendChild(wait);
    try{
      await need('pdfjs');
      const pdf=await window.pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;
      try{
        const n=pdf.numPages;
        $('vMeta').textContent=`${file.name} · ${n} עמודים · ${size(file.size)}`+(keep?` · ייכנסו להידוק: עמ׳ ${keep.map(k=>k+1).join(', ')}`:'');
        const W=Math.min(Math.max(box.clientWidth,320),900)*Math.min(window.devicePixelRatio||1,2);
        wait.remove();
        for(let i=1;i<=n;i++){
          if(tok!==VW.token) return;
          if(only&&!only.includes(i-1)) continue;
          const page=await pdf.getPage(i); const v1=page.getViewport({scale:1});
          const vp=page.getViewport({scale:W/v1.width});
          const c=document.createElement('canvas'); c.width=Math.round(vp.width); c.height=Math.round(vp.height);
          const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height);
          await page.render({canvasContext:g,viewport:vp}).promise; page.cleanup();
          if(tok!==VW.token) return;
          const off=keep&&!keep.includes(i-1);
          const wrap=document.createElement('div'); wrap.className='vp'+(off?' off':'');
          const lb=document.createElement('small'); lb.textContent='עמוד '+i+(off?' · לא ייכנס להידוק':'');
          wrap.append(c,lb); box.appendChild(wrap);
        }
      }finally{ pdf.destroy(); }
    }catch(_){ if(tok===VW.token){ box.textContent=''; const e=document.createElement('p'); e.className='hint'; e.textContent='לא הצלחתי להציג את הקובץ.'; box.appendChild(e); } }
  }
  $('vClose').addEventListener('click',vClose);
  $('vmodal').addEventListener('click',e=>{if(e.target===$('vmodal')) vClose();});
  $('vmodal').addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();vClose();}});
  async function deliverFiles(outs,zipName,asZip){
    let file;
    if(outs.length===1&&!asZip) file={filename:outs[0].name,data:outs[0].blob};
    else{ await need('zip'); const z=new window.JSZip(); outs.forEach(o=>z.file(o.name,o.blob)); file={filename:zipName,data:await z.generateAsync({type:'blob'})}; }
    const dl=window.claude?await window.claude.use('downloads').catch(()=>null):null;
    if(!dl) return {msg:'הקובץ מוכן, אבל כאן אי אפשר לשמור אותו. נסו לרענן את הדף.',cls:'err'};
    try{ await dl.save(file); return {msg:'נשמר בתיקיית ההורדות: \u2068'+file.filename+'\u2069'+(outs.length>1||asZip?` · ${outs.length} קבצים`:''),cls:'ok'}; }
    catch(e){ const c=e&&e.code; return {msg:c==='declined'?'השמירה בוטלה. אפשר ללחוץ שוב.':c==='rate_limited'?'כבר פתוח חלון שמירה. סיימו אותו ונסו שוב.':'לא הצלחתי לשמור את הקובץ.',cls:c==='declined'?'':'err'}; }
  }

  /* ---------- Page picker for one file in the merge list ---------- */
  const PM={resolve:null,keep:null,n:0,cards:[],last:null,token:0,ret:null};
  function pmUpdate(){
    PM.cards.forEach((c,i)=>{const on=PM.keep.has(i);c.classList.toggle('sel',on);c.setAttribute('aria-checked',String(on));});
    $('pmCount').textContent=`· ${PM.keep.size} מתוך ${PM.n} עמודים`;
    $('pmSave').disabled=!PM.keep.size;
  }
  function pmToggle(i,shift){
    if(shift&&PM.last!=null){const a=Math.min(PM.last,i),b=Math.max(PM.last,i),on=!PM.keep.has(i);for(let k=a;k<=b;k++){on?PM.keep.add(k):PM.keep.delete(k);}}
    else{PM.keep.has(i)?PM.keep.delete(i):PM.keep.add(i);}
    PM.last=i; pmUpdate();
  }
  function pmClose(val){
    $('pmodal').hidden=true; PM.token++;
    const r=PM.resolve; PM.resolve=null;
    if(PM.ret&&PM.ret.focus) PM.ret.focus();
    if(r) r(val);
  }
  function pickPages(file,keep,title,n){
    if(PM.resolve) pmClose(null);
    return new Promise(resolve=>{
      PM.resolve=resolve; PM.n=n; PM.keep=new Set(keep||[...Array(n).keys()]); PM.last=null; PM.ret=document.activeElement;
      const tok=++PM.token, grid=$('pmGrid');
      $('pmTitle').textContent='בחירת עמודים · '+title;
      grid.textContent=''; PM.cards=[];
      for(let i=0;i<n;i++){
        const li=document.createElement('li'); li.className='card page'; li.tabIndex=0;
        li.setAttribute('role','checkbox'); li.setAttribute('aria-label','עמוד '+(i+1));
        const frame=document.createElement('div'); frame.className='frame';
        const sheet=document.createElement('div'); sheet.className='sheet p raw';
        const ph=document.createElement('span'); ph.className='ph'; ph.textContent=i+1; sheet.appendChild(ph);
        const num=document.createElement('span'); num.className='num'; num.textContent=i+1;
        const tick=document.createElement('span'); tick.className='tick'; tick.textContent='✓'; tick.setAttribute('aria-hidden','true');
        frame.append(sheet,num,tick);
        const lab=document.createElement('div'); lab.className='meta'; lab.textContent='עמוד '+(i+1);
        li.append(frame,lab);
        li.addEventListener('click',e=>pmToggle(i,e.shiftKey));
        li.addEventListener('keydown',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();pmToggle(i,e.shiftKey);}});
        grid.appendChild(li); PM.cards.push(li);
      }
      pmUpdate();
      $('pmodal').hidden=false; $('pmFirst').focus();
      (async()=>{
        try{
          await need('pdfjs');
          const pdf=await window.pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;
          try{
            for(let i=1;i<=Math.min(pdf.numPages,n);i++){
              if(tok!==PM.token) return;
              const page=await pdf.getPage(i); const v1=page.getViewport({scale:1});
              const vp=page.getViewport({scale:300/Math.max(v1.width,v1.height)});
              const c=document.createElement('canvas'); c.width=Math.round(vp.width); c.height=Math.round(vp.height);
              const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height);
              await page.render({canvasContext:g,viewport:vp}).promise; page.cleanup();
              if(tok!==PM.token) return;
              const sh=PM.cards[i-1].querySelector('.sheet'); sh.className='sheet raw '+(vp.width>vp.height?'l':'p'); sh.textContent=''; sh.appendChild(c);
            }
          }finally{ pdf.destroy(); }
        }catch(_){}
      })();
    });
  }
  $('pmFirst').addEventListener('click',()=>{PM.keep=new Set([0]);PM.last=0;pmUpdate();});
  $('pmAll').addEventListener('click',()=>{PM.keep=new Set([...Array(PM.n).keys()]);pmUpdate();});
  $('pmNone').addEventListener('click',()=>{PM.keep=new Set();pmUpdate();});
  $('pmCancel').addEventListener('click',()=>pmClose(null));
  $('pmSave').addEventListener('click',()=>pmClose([...PM.keep].sort((a,b)=>a-b)));
  $('pmodal').addEventListener('click',e=>{if(e.target===$('pmodal')) pmClose(null);});
  $('pmodal').addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();pmClose(null);}});
  window.__mh2={learned:()=>learned,lessons:()=>lessons,addLesson,logoHash,layoutHash,confOf,cropPaper,analyzeLines,docChecks,regInfo,validId,personal:t=>PERSONAL_TYPES.has(t),imageCanvas,pdfCanvas,detect:detectDoc,deliver:deliverFiles,pickPages,view:viewDoc,labelBatch,learn:learnSupplier,verifyOnline};

  /* ---------- Page editor: one row per page, split and delete ---------- */
  {
    const E={file:null,bytes:null,src:null,n:0,sel:new Set(),last:null,token:0,rows:[],pdf:null,names:[]};
    const tbody=$('epages'), work=$('ework'), epicker=$('epicker'), edrop=$('edrop');
    const est=(t,cls)=>{const s=$('estatus');s.textContent=t;s.className='status'+(cls?' '+cls:'');};
    const ebar=f=>{$('ebar').style.width=Math.round(f*100)+'%';};
    const ebase=()=>E.file?base(E.file):'קובץ';
    const sorted=()=>[...E.sel].sort((a,b)=>a-b);
    const safe=t=>t.replace(/[\\/:*?"<>|]/g,'-').replace(/\s+/g,' ').trim();

    async function getPdfjs(tok){
      if(E.pdf) return E.pdf;
      await need('pdfjs');
      const pdf=await window.pdfjsLib.getDocument({data:await textBytes(new Uint8Array(E.bytes.slice(0)))}).promise;
      if(tok!==E.token){ pdf.destroy(); return null; }
      E.pdf=pdf; return pdf;
    }

    function updateSel(){
      E.rows.forEach((r,i)=>{const on=E.sel.has(i); r.tr.classList.toggle('sel',on); r.chk.checked=on;});
      const k=E.sel.size;
      if(E.n){
        $('esumMain').textContent=`${k} מסומנים מתוך ${E.n}`;
        $('esumSub').textContent=k===E.n?'כל העמודים מסומנים, אז אי אפשר למחוק את כולם':k?'אפשר למחוק אותם או לשמור רק אותם':'מסמנים עמודים בתיבה כדי למחוק או לשמור אותם';
      }
      $('edel').disabled=!k||k===E.n; $('eext').disabled=!k;
    }
    function toggle(i,shift,on){
      if(shift&&E.last!=null){const a=Math.min(E.last,i),b=Math.max(E.last,i),v=on!==undefined?on:!E.sel.has(i);for(let k=a;k<=b;k++){v?E.sel.add(k):E.sel.delete(k);}}
      else{ const v=on!==undefined?on:!E.sel.has(i); v?E.sel.add(i):E.sel.delete(i); }
      E.last=i; updateSel();
    }
    function showName(i){
      const r=E.rows[i], nm=E.names[i];
      if(document.activeElement!==r.inp) r.inp.value=nm.name||'';
      r.inp.placeholder='עמוד '+(i+1);
      r.st.className='nstate'+(nm.state==='none'?' miss':'');
      r.st.textContent=nm.state==='pending'?'מזהה…':nm.state==='edited'?'נערך ידנית':nm.state==='cont'?'המשך של העמוד הקודם':nm.state==='none'?'לא זוהה, הקובץ ייקרא "עמוד '+(i+1)+'"':nm.how||'';
    }
    function buildRows(){
      tbody.textContent=''; E.rows=[];
      for(let i=0;i<E.n;i++){
        const tr=document.createElement('tr');
        const td=()=>document.createElement('td');
        const c1=td(); const chk=document.createElement('input'); chk.type='checkbox'; chk.className='chk'; chk.id='pg-'+i; chk.setAttribute('aria-label','סימון עמוד '+(i+1));
        chk.addEventListener('click',e=>{toggle(i,e.shiftKey,chk.checked);});
        c1.appendChild(chk);
        const c2=td(); c2.className='pnum'; c2.textContent=i+1;
        const c3=td(); const th=document.createElement('div'); th.className='thumb'; th.textContent=i+1; c3.appendChild(th);
        const c4=td(); c4.className='namec';
        const inp=document.createElement('input'); inp.type='text'; inp.className='dname'; inp.id='pn-'+i; inp.setAttribute('aria-label','שם הקובץ עבור עמוד '+(i+1));
        inp.addEventListener('input',()=>{E.names[i]={name:inp.value.trim(),state:'edited'}; showName(i);});
        const st=document.createElement('div'); st.className='nstate';
        c4.append(inp,st);
        const c5=td(); const v=document.createElement('button'); v.type='button'; v.textContent='עיון'; v.setAttribute('aria-label','עיון בעמוד '+(i+1));
        v.addEventListener('click',()=>window.__mh2.view(E.file,(E.names[i].name||('עמוד '+(i+1))),'pdf',null,null,[i]));
        c5.appendChild(v);
        tr.append(c1,c2,c3,c4,c5);
        tbody.appendChild(tr); E.rows.push({tr,chk,th,inp,st});
        showName(i);
      }
      updateSel();
    }

    /* Read each page: employee name on a payslip, otherwise supplier and document type */
    const rev=t=>[...t].reverse().join('').replace(/[0-9A-Za-z@._:\/\-]+/g,m=>[...m].reverse().join(''));
    const HINTS=['תלוש','שכר','עובד','ברוטו','נטו','ניכויים','תשלומים','חשבונית','קבלה','תאריך','לתשלום'];
    async function pageLines(pdf,i,reverse){
      const page=await pdf.getPage(i); const tc=await page.getTextContent(); const pageH=page.getViewport({scale:1}).height; page.cleanup();
      const items=tc.items.filter(it=>it.str&&it.str.trim()).map(it=>({s:normQ(reverse?rev(it.str):it.str),x:it.transform[4],y:it.transform[5],h:Math.hypot(it.transform[2],it.transform[3])||it.height||0}));
      items.sort((a,b)=>b.y-a.y||b.x-a.x);
      const lines=[];
      for(const it of items){const L=lines[lines.length-1]; if(L&&Math.abs(L.y-it.y)<3) L.items.push(it); else lines.push({y:it.y,items:[it]});}
      const out=lines.map(L=>L.items.sort((a,b)=>b.x-a.x).map(t=>t.s.trim()).join(' ').replace(/\s+/g,' '));
      out.header=headerFrom(items,pageH); out.topCount=lines.filter(L=>L.y>=pageH*2/3).length;
      return out;
    }
    async function pageCanvas(pdf,i){
      const page=await pdf.getPage(i); const v1=page.getViewport({scale:1});
      const vp=page.getViewport({scale:2000/Math.max(v1.width,v1.height)});
      const c=document.createElement('canvas'); c.width=Math.round(vp.width); c.height=Math.round(vp.height);
      const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height);
      await page.render({canvasContext:g,viewport:vp}).promise; page.cleanup(); return c;
    }
    const STOP=/\s(?:ת\.?\s?ז|תעודת\s?זהות|מס['׳]?\s?עובד|מספר|כתובת|תאריך|מחלקה|דרגה|תפקיד|ותק|בנק|סניף|חשבון|מצב\s?משפחתי|תחילת\s?עבודה|שם\s?משפחה|שם\s?פרטי).*$/;
    function cleanName(v){
      v=(' '+v).replace(STOP,'').replace(/[0-9|:;,()\[\]\/\\_]+/g,' ').replace(/\s+/g,' ').trim();
      return v.split(' ').filter(w=>/[א-ת]/.test(w)).slice(0,4).join(' ');
    }
    function findName(lines){
      for(let k=0;k<lines.length;k++){
        const m=lines[k].match(/שם\s*(?:ה)?עובד(?:\/ת|ת)?\s*[:\-–]?\s*(.*)$/);
        if(m){ let v=cleanName(m[1]); if(!v&&lines[k+1]) v=cleanName(lines[k+1]); if(v) return v; }
      }
      let first='',last='';
      for(const l of lines){
        let m=l.match(/שם\s*פרטי\s*[:\-–]?\s*([א-ת'"׳״\-]+)/); if(m&&!first) first=m[1];
        m=l.match(/שם\s*משפחה\s*[:\-–]?\s*([א-ת'"׳״\-]+)/); if(m&&!last) last=m[1];
      }
      if(first||last) return (first+' '+last).trim();
      /* "לכבוד" and the name a few lines below it, often on the same line as the next field ("חלאוי פאדי מחלקה: 000") */
      const NOTNAME=/בסיס|השכר|משרה|פרטים|אישיים|דרוג|תושב|יחידה|ישוב|לכבוד|נתונים|תשלום|\?/;
      const okName=v=>v&&v.split(' ').length>=2&&!NOTNAME.test(v);
      for(let k=0;k<lines.length;k++){
        const m=lines[k].match(/לכבוד\s*[:\-–]?\s*(.*)$/);
        if(m){ let v=cleanName(m[1]); if(okName(v)) return v;
          for(let j=k+1;j<=Math.min(lines.length-1,k+5);j++){ v=cleanName(' '+lines[j].split(/[:：]/)[0]); if(okName(v)) return v; }
          v=lines[k+1]?cleanName(lines[k+1]):''; if(v&&!NOTNAME.test(v)) return v; }
      }
      return '';
    }
    function findMonth(lines){
      const t=lines.join(' ');
      let m=t.match(/(?:לחודש|חודש|תקופה)\s*[:\-–]?\s*(\d{1,2})\s*[\/.\-]\s*(\d{4}|\d{2})/);
      if(m) return m[1].padStart(2,'0')+'-'+m[2];
      m=t.match(/(ינואר|פברואר|מרץ|מרס|אפריל|מאי|יוני|יולי|אוגוסט|ספטמבר|אוקטובר|נובמבר|דצמבר)\s*(\d{4})/);
      return m?m[1]+' '+m[2]:'';
    }
    function pageLabel(lines){
      const t=lines.join(' ');
      const slip=/תלוש|משכורת|ברוטו|ניכויי?ם\s*ממשכורת|שכר\s*נטו/.test(t);
      if(slip){
        const name=findName(lines);
        if(name){ const m=findMonth(lines); return {name:safe(name+' - תלוש'+(m?' '+m:'')),how:'שם העובד מתוך התלוש',slip:true}; }
        return {name:'',slip:true};
      }
      const ev=buildEvidence(lines,{header:lines.header||'',topCount:lines.topCount||0});
      const sup=resolveSupplier(ev,{learned,registry,team:teamBook}).name, type=docType(ev.lines), num=docNumber(ev);
      if(sup||type) return {name:safe([sup,[type,last4(num)].filter(Boolean).join(' ')].filter(Boolean).join(' - ')),how:'זוהה מתוך המסמך',ev,type,num};
      const name=findName(lines);
      if(name) return {name:safe(name),how:'זוהה מתוך המסמך'};
      return {name:''};
    }
    /* payslips for payroll: one file with many payslips becomes one group of pages per employee (a payslip may run over two pages) */
    function slipInfo(lines){ const t=(lines||[]).join(' '); const slip=/תלוש|משכורת|ברוטו|ניכויי?ם\s*ממשכורת|שכר\s*נטו/.test(t); return {slip,name:slip?findName(lines||[]):'',month:findMonth(lines||[]),net:slip&&window.MhArc?window.MhArc.slipNet(lines||[]):''}; }
    async function slipSplit(file){
      await need('pdfjs'); const pdf=await window.pdfjsLib.getDocument({data:await textBytes(new Uint8Array(await file.arrayBuffer()))}).promise; const n=pdf.numPages;
      let sample=''; for(let i=1;i<=Math.min(2,n);i++){ const tc=await (await pdf.getPage(i)).getTextContent(); sample+=normQ(tc.items.map(t=>t.str).join(' ')); }
      const reverse=HINTS.filter(h=>sample.includes(rev(h))).length>HINTS.filter(h=>sample.includes(h)).length;
      const out=[]; let prev=null;
      for(let i=1;i<=n;i++){
        let lines=await pageLines(pdf,i,reverse);
        if(lines.join('').replace(/\s/g,'').length<20){ try{ lines=await ocrLines(await pageCanvas(pdf,i)); }catch(_){ lines=[]; } }
        const r=slipInfo(lines);
        if(r.name&&!(prev&&prev.name===r.name&&prev.pages[prev.pages.length-1]===i-2)){ prev={name:r.name,month:r.month,net:r.net,pages:[i-1]}; out.push(prev); }
        else if(prev&&(r.slip||r.name===prev.name)){ prev.pages.push(i-1); if(!prev.month&&r.month) prev.month=r.month; if(r.net!==''&&r.net!=null) prev.net=r.net; }
        else { prev={name:'',month:r.month,net:r.net,pages:[i-1]}; out.push(prev); }
      }
      return out;
    }
    window.__mh2.slipSplit=slipSplit; window.__mh2.slipInfo=slipInfo;
    async function detectPages(tok){
      try{
        const pdf=await getPdfjs(tok); if(!pdf) return;
        let sample='';
        for(let i=1;i<=Math.min(2,E.n);i++){const tc=await (await pdf.getPage(i)).getTextContent(); sample+=normQ(tc.items.map(t=>t.str).join(' '));}
        const reverse=HINTS.filter(h=>sample.includes(rev(h))).length>HINTS.filter(h=>sample.includes(h)).length;
        let found=0, prevSlip=false; const docs=[];
        for(let i=1;i<=E.n;i++){
          if(tok!==E.token) return;
          if(E.names[i-1].state==='edited') continue;
          let lines=await pageLines(pdf,i,reverse), how='';
          if(lines.join('').replace(/\s/g,'').length<20){
            try{ lines=await ocrLines(await pageCanvas(pdf,i)); how=' (מתוך סריקה)'; }catch(_){ lines=[]; }
          }
          if(tok!==E.token) return;
          if(E.names[i-1].state==='edited') continue;
          const r=lines.length?pageLabel(lines):{name:''};
          const prev=E.names[i-2];
          if(!r.name&&r.slip&&prevSlip&&prev&&prev.name){ E.names[i-1]={name:prev.name,state:'cont'}; }
          else if(r.name){ E.names[i-1]={name:r.name,state:'done',how:r.how+how}; found++; if(r.ev) docs.push({i:i-1,ev:r.ev,type:r.type,num:r.num}); }
          else E.names[i-1]={name:'',state:'none'};
          prevSlip=!!r.slip;
          showName(i-1);
        }
        /* Second look over all invoice pages together: a name that repeats on pages from different suppliers is the recipient */
        const relabelPages=()=>{
          if(tok!==E.token) return;
          const out=labelBatch(docs);
          docs.forEach((d,k)=>{ if(E.names[d.i].state!=='done'||!out[k].label) return; E.names[d.i]={name:safe(out[k].label),state:'done',how:out[k].res.how==='registry'?'אומת ברשם החברות':E.names[d.i].how}; showName(d.i); });
          return out;
        };
        if(tok===E.token&&docs.length){ const out=relabelPages(); if(out) verifyOnline(out,relabelPages); }
        if(tok===E.token){
          est(found?`זוהו שמות ב־${found} עמודים. אפשר לתקן כל שם לפני הפיצול.`:'לא זוהו שמות בקובץ הזה. אפשר להקליד אותם ידנית בשורות.',found?'ok':'');
        }
      }catch(_){
        if(tok===E.token){ E.names.forEach((nm,i)=>{ if(nm.state==='pending'){ E.names[i]={name:'',state:'none'}; showName(i);} }); }
      }
    }
    async function thumbs(tok){
      try{
        const pdf=await getPdfjs(tok); if(!pdf) return;
        for(let i=1;i<=Math.min(pdf.numPages,E.n);i++){
          if(tok!==E.token) return;
          const page=await pdf.getPage(i); const v1=page.getViewport({scale:1});
          const vp=page.getViewport({scale:140/Math.max(v1.width,v1.height)});
          const c=document.createElement('canvas'); c.width=Math.round(vp.width); c.height=Math.round(vp.height);
          const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height);
          await page.render({canvasContext:g,viewport:vp}).promise; page.cleanup();
          if(tok!==E.token) return;
          const th=E.rows[i-1].th; th.textContent=''; th.appendChild(c);
        }
      }catch(_){}
    }
    async function openPdf(f){
      const tok=++E.token; ebar(0); est('טוען את העמודים…');
      try{
        const buf=await f.arrayBuffer();
        const src=await window.PDFLib.PDFDocument.load(buf.slice(0),{ignoreEncryption:true});
        if(tok!==E.token) return;
        if(E.pdf){ try{E.pdf.destroy();}catch(_){} }
        const n=src.getPageCount();
        Object.assign(E,{file:f,bytes:buf,src,n,sel:new Set(),last:null,pdf:null,names:Array.from({length:n},()=>({name:'',state:'pending'}))});
        $('ename').textContent=f.name; $('ecount').textContent=`· ${n} עמודים`;
        work.hidden=false; edrop.hidden=true;
        buildRows(); est('מזהה את השמות בעמודים…');
        await thumbs(tok); await detectPages(tok);
      }catch(_){ if(tok===E.token) est('לא הצלחתי לפתוח את הקובץ. ודאו שזה קובץ PDF תקין.','err'); }
    }
    async function pickFile(files){
      files=await Promise.all([...files].map(x=>window.__nf(x)));
      const f=files.find(x=>x.type==='application/pdf'||/\.pdf$/i.test(x.name));
      if(!f){ est('כאן עובדים עם קובץ PDF. בחרו קובץ PDF.','err'); return; }
      openPdf(f);
    }
    function closeFile(){
      E.token++; if(E.pdf){ try{E.pdf.destroy();}catch(_){} }
      Object.assign(E,{file:null,bytes:null,src:null,n:0,sel:new Set(),last:null,rows:[],pdf:null,names:[]});
      tbody.textContent=''; work.hidden=true; edrop.hidden=false; est(''); ebar(0);
      $('esumMain').textContent='אין קובץ פתוח'; $('esumSub').textContent='גררו קובץ PDF כדי להתחיל'; updateSel();
    }
    async function build(idx){
      const {PDFDocument}=window.PDFLib; const out=await PDFDocument.create();
      (await out.copyPages(E.src,idx)).forEach(pg=>out.addPage(pg));
      return new Blob([await out.save()],{type:'application/pdf'});
    }
    async function deliver(outs,zipName){
      const r=await deliverFiles(outs,zipName); est(r.msg,r.cls);
    }
    async function run(fn){
      [$('edel'),$('eext'),$('esplitgo')].forEach(b=>b.disabled=true);
      try{ await fn(); }
      catch(e){ est((e&&e.userMsg)||'משהו השתבש. נסו שוב.','err'); }
      finally{ $('esplitgo').disabled=false; updateSel(); }
    }
    function parseRanges(txt){
      const parts=txt.replace(/\s*[-–]\s*/g,'-').split(/[,;\s]+/).filter(Boolean);
      if(!parts.length) throw {userMsg:'כתבו טווחי עמודים, למשל 1-3, 4-6, 7'};
      return parts.map(p=>{
        const m=p.match(/^(\d+)(?:-(\d+))?$/);
        if(!m) throw {userMsg:`לא הבנתי את "${p}". כתבו למשל 1-3, 4-6, 7`};
        let a=+m[1], b=m[2]?+m[2]:a; if(a>b)[a,b]=[b,a];
        if(a<1||b>E.n) throw {userMsg:`בקובץ יש ${E.n} עמודים, והטווח ${p} יוצא ממנו.`};
        return [a,b];
      });
    }

    $('edel').addEventListener('click',()=>run(async()=>{
      const keep=[]; for(let i=0;i<E.n;i++) if(!E.sel.has(i)) keep.push(i);
      est('בונה את הקובץ…');
      await deliver([{name:ebase()+' - ערוך.pdf',blob:await build(keep)}]);
    }));
    $('eext').addEventListener('click',()=>run(async()=>{
      est('בונה את הקובץ…');
      await deliver([{name:ebase()+' - עמודים נבחרים.pdf',blob:await build(sorted())}]);
    }));
    $('esplitgo').addEventListener('click',()=>run(async()=>{
      const mode=document.querySelector('input[name="emode"]:checked').value;
      let groups;
      if(mode==='each'){
        const join=$('ejoin').checked; groups=[];
        for(let i=0;i<E.n;i++){
          const nm=(E.names[i]&&E.names[i].name)||'';
          const prev=groups[groups.length-1];
          if(join&&nm&&prev&&prev.name===nm) prev.idx.push(i);
          else groups.push({name:nm||('עמוד '+(i+1)),idx:[i]});
        }
      }else{
        groups=parseRanges($('eranges').value).map(([a,b])=>({name:a===b?`${ebase()} - עמוד ${a}`:`${ebase()} - עמודים ${a}-${b}`,idx:Array.from({length:b-a+1},(_,k)=>a-1+k)}));
      }
      const outs=[], used={};
      for(let k=0;k<groups.length;k++){
        const g=groups[k]; est(`בונה קובץ ${k+1} מתוך ${groups.length}…`); ebar((k+1)/groups.length);
        let n=safe(g.name).replace(/\.pdf$/i,'')||('עמוד '+(g.idx[0]+1));
        if(used[n]){used[n]++; n+=` (${used[n]})`;} else used[n]=1;
        outs.push({name:n+'.pdf',blob:await build(g.idx)});
        await new Promise(r=>setTimeout(r,0));
      }
      await deliver(outs,ebase()+' - מפוצל.zip');
    }));
    document.querySelectorAll('input[name="emode"]').forEach(r=>r.addEventListener('change',()=>{
      const on=document.querySelector('input[name="emode"]:checked').value==='ranges';
      $('eranges').disabled=!on; $('ejoin').disabled=on; if(on) $('eranges').focus();
    }));
    $('eall').addEventListener('click',()=>{for(let i=0;i<E.n;i++)E.sel.add(i);updateSel();});
    $('enone').addEventListener('click',()=>{E.sel.clear();updateSel();});
    $('eother').addEventListener('click',closeFile);
    edrop.addEventListener('click',()=>epicker.click());
    edrop.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();epicker.click();}});
    epicker.addEventListener('change',()=>{if(epicker.files.length)pickFile(epicker.files);epicker.value='';});
    ['dragenter','dragover'].forEach(ev=>edrop.addEventListener(ev,e=>{e.preventDefault();edrop.classList.add('over');}));
    ['dragleave','drop'].forEach(ev=>edrop.addEventListener(ev,()=>edrop.classList.remove('over')));
    edrop.addEventListener('drop',e=>{e.preventDefault();e.stopPropagation();if(e.dataTransfer.files.length)pickFile(e.dataTransfer.files);});
    document.addEventListener('drop',e=>{if($('p-edit').hidden)return;e.preventDefault();if(e.dataTransfer&&e.dataTransfer.files.length)pickFile(e.dataTransfer.files);});
  }
  render();
})();

/* one "⋯" button that holds the less used options of a row or a box, so each place shows one thing until you ask for more */
(()=>{
  let open=null;
  const close=()=>{ if(!open) return; open.pop.hidden=true; open.wrap.appendChild(open.pop); open.btn.setAttribute('aria-expanded','false'); open=null; };
  document.addEventListener('click',e=>{ if(open&&!open.wrap.contains(e.target)&&!open.pop.contains(e.target)) close(); },true);
  document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&open){ const b=open.btn; close(); b.focus(); } });
  window.addEventListener('scroll',close,true); window.addEventListener('resize',close);
  /* items: buttons or labels (a label holding a file input opens the file picker). An item with class "keep" leaves the menu open (asks "press again"). */
  window.__mhMenu=(items,opt={})=>{
    const wrap=document.createElement('span'); wrap.className='mm';
    const btn=document.createElement('button'); btn.type='button'; btn.className='mm-btn'+(opt.text?' txt':'');
    btn.setAttribute('aria-haspopup','menu'); btn.setAttribute('aria-expanded','false'); btn.setAttribute('aria-label',opt.label||'אפשרויות'); btn.title=opt.label||'אפשרויות';
    btn.textContent=opt.text?opt.text+' ▾':'⋯';
    const pop=document.createElement('div'); pop.className='mm-pop'; pop.setAttribute('role','menu'); pop.hidden=true;
    items.filter(Boolean).forEach(it=>{ it.classList.add('mm-it'); it.setAttribute('role','menuitem'); pop.appendChild(it);
      it.addEventListener('click',()=>{ if(!it.classList.contains('keep')) setTimeout(close,0); }); });
    btn.onclick=e=>{ e.stopPropagation(); if(open&&open.wrap===wrap){ close(); return; } close();
      document.body.appendChild(pop); pop.hidden=false; btn.setAttribute('aria-expanded','true'); open={wrap,btn,pop};
      /* fixed, so a table that scrolls sideways does not cut it */
      const r=btn.getBoundingClientRect(), w=pop.offsetWidth, h=pop.offsetHeight;
      let left=document.dir==='rtl'||document.documentElement.dir==='rtl'?r.left:r.right-w; left=Math.max(8,Math.min(left,innerWidth-w-8));
      let top=r.bottom+4; if(top+h>innerHeight-8) top=Math.max(8,r.top-h-4);
      pop.style.left=left+'px'; pop.style.top=top+'px'; const f=pop.querySelector('button,label'); if(f&&f.focus) f.focus(); };
    wrap.append(btn,pop); return wrap;
  };
})();
