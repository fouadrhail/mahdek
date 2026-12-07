(function(){
  const A4P=[595.28,841.89], A4L=[841.89,595.28], M=28;
  let items=[], seq=0, dragId=null;
  const $=id=>document.getElementById(id);
  const list=$('list'), picker=$('picker'), drop=$('drop');

  function kindOf(f){
    const n=f.name.toLowerCase();
    if(f.type==='application/pdf'||n.endsWith('.pdf')) return 'pdf';
    if(/\.(heic|heif)$/.test(n)) return 'other';
    if(/^image\/(jpeg|png|webp|gif|bmp)$/.test(f.type)||/\.(jpe?g|png|webp|gif|bmp)$/.test(n)) return 'image';
    return 'other';
  }
  const size=b=>b<1048576?Math.max(1,Math.round(b/1024))+' KB':(b/1048576).toFixed(1)+' MB';

  async function add(files){
    files=await Promise.all([...files].map(f=>window.__nf(f)));
    for(const f of files){
      const it={id:++seq,file:f,kind:kindOf(f),pages:null,land:false,url:null,label:f.name.replace(/\.[^.]+$/,''),detecting:false,found:false};
      if(it.kind==='image'){
        it.url=URL.createObjectURL(f); it.pages=1;
        const im=new Image(); im.onload=()=>{it.land=im.naturalWidth>1.15*im.naturalHeight;render();}; im.src=it.url;
      }
      if(it.kind==='pdf'){
        f.arrayBuffer().then(b=>window.PDFLib.PDFDocument.load(b,{ignoreEncryption:true}))
          .then(d=>{it.pages=d.getPageCount();render();}).catch(()=>{it.pages=0;render();});
      }
      if((it.kind==='pdf'||it.kind==='image')&&window.__mh2){
        it.detecting=true;
        window.__mh2.detect(f,it.kind).then(r=>{it.detecting=false; if(r) it.det=r; else it.nf=true; relabel();})
          .catch(()=>{it.detecting=false; it.nf=true; render();});
      }
      items.push(it);
    }
    render(); setStatus('');
  }
  function relabel(){
    const withDet=items.filter(x=>x.det);
    if(withDet.length&&window.__mh2){
      const out=window.__mh2.labelBatch(withDet.map(x=>x.det));
      withDet.forEach((x,k)=>{ x.res=out[k].res; x.conf=out[k].conf; if(x.edited) return; if(out[k].label){ x.label=out[k].label; x.found=true; x.nf=false; } else { x.found=false; x.nf=true; } });
      window.__mh2.verifyOnline(out.filter((o,k)=>!withDet[k].edited),relabel);
    }
    render();
  }
  function move(i,j){ if(j<0||j>=items.length) return; const [x]=items.splice(i,1); items.splice(j,0,x); render(); }
  function removeAt(i){ const [x]=items.splice(i,1); if(x.url) URL.revokeObjectURL(x.url); render(); }

  function render(){
    list.textContent='';
    if(!items.length){
      const tr=document.createElement('tr'); tr.className='empty';
      const td=document.createElement('td'); td.colSpan=6; td.textContent='הקבצים יופיעו כאן, שורה לכל קובץ, לפי סדר ההדפסה';
      tr.appendChild(td); list.appendChild(tr);
    }
    items.forEach((it,i)=>{
      const tr=document.createElement('tr'); tr.draggable=true;
      const td=()=>document.createElement('td');
      const c1=td(); c1.className='nc'; c1.title='גררו כדי לשנות סדר';
      const grip=document.createElement('span'); grip.className='grip'; grip.textContent='⋮⋮'; grip.setAttribute('aria-hidden','true');
      c1.append(grip,document.createTextNode(it.kind==='other'?'–':String(i+1)));
      const c2=td(); const tg=document.createElement('span'); tg.className='ftype '+it.kind;
      tg.textContent=it.kind==='pdf'?'PDF':it.kind==='image'?'תמונה':'לא נתמך'; c2.appendChild(tg);
      const c3=td(); c3.className='namec';
      const nmIn=document.createElement('input'); nmIn.type='text'; nmIn.className='dname'; nmIn.id='dn-'+it.id; nmIn.value=it.label; nmIn.title=it.file.name;
      nmIn.setAttribute('aria-label','שם המסמך עבור '+it.file.name); nmIn.draggable=false;
      nmIn.addEventListener('input',()=>{it.label=nmIn.value; it.edited=true;});
      nmIn.addEventListener('change',()=>{
        if(!it.det||!window.__mh2) return;
        if(window.__mh2.learn(it.det.ev,it.res,it.label,items.filter(x=>x.det&&x!==it).map(x=>x.det.ev))){ it.learnedNow=true; relabel(); }
      });
      nmIn.addEventListener('mousedown',e=>e.stopPropagation());
      const fn=document.createElement('div'); fn.className='fname orig'; fn.title=it.file.name;
      fn.textContent=it.file.name+(it.detecting?' · מזהה…':'')+(it.nf&&!it.edited?' · לא זוהה':'')+(it.learnedNow?' · מהדק ילמד את הספק הזה':'')+(!it.edited&&it.res&&it.res.how==='learned'?' · זוהה לפי תיקון קודם':'')+(!it.edited&&it.res&&it.res.how==='registry'?' · אומת ברשם החברות':'')+(!it.edited&&it.res&&it.res.how==='team'?` · זוהה לפי מה שהמשרד יודע (${it.res.by||'ספר הספקים'})`:'')+(!it.edited&&it.found&&it.conf&&it.conf.level==='low'?' · לא בטוח, כדאי לבדוק':'')+(it.kind==='other'?' · לא ייכלל בקובץ':'');
      c3.append(nmIn,fn);
      const c4=td(); c4.className='pgc'+(it.keep?' cut':'');
      if(it.kind==='pdf'){
        if(it.pages==null) c4.textContent='…';
        else if(it.pages===0) c4.textContent='לא נפתח';
        else if(it.keep){ c4.textContent='✂ '+it.keep.length; const sm=document.createElement('small'); sm.textContent='מתוך '+it.pages; c4.appendChild(sm); }
        else c4.textContent=String(it.pages);
      }else if(it.kind==='image'){
        c4.textContent='1'; const sm=document.createElement('small'); sm.textContent=it.land?'לרוחב':'לאורך'; c4.appendChild(sm);
      }else c4.textContent='–';
      const c5=td(); c5.className='szc'; c5.textContent=size(it.file.size);
      const c6=td(); const acts=document.createElement('div'); acts.className='racts';
      if((it.kind==='pdf'||it.kind==='image')&&window.__mh2){
        acts.appendChild(btn('עיון','פתיחת '+it.file.name+' לעיון',()=>window.__mh2.view(it.file,it.label||it.file.name,it.kind,it.url,it.keep)));
      }
      if(it.kind==='pdf'&&it.pages>0&&window.__mh2){
        const pick=btn(it.keep?'✂ עמודים':'עמודים','בחירת עמודים מתוך '+it.file.name,async()=>{
          const r=await window.__mh2.pickPages(it.file,it.keep,it.label||it.file.name,it.pages);
          if(r){ it.keep=r.length===it.pages?null:r; render(); }
        });
        pick.classList.add('pick'); acts.appendChild(pick);
      }
      const up=btn('↑','הזזה למעלה בסדר',()=>move(i,i-1)); up.disabled=i===0;
      const dn=btn('↓','הזזה למטה בסדר',()=>move(i,i+1)); dn.disabled=i===items.length-1;
      const rm=btn('הסרה','הסרת '+it.file.name,()=>removeAt(i)); rm.className='rm';
      acts.append(up,dn,rm); c6.appendChild(acts);
      tr.append(c1,c2,c3,c4,c5,c6);
      tr.addEventListener('dragstart',e=>{dragId=it.id;tr.classList.add('dragging');e.dataTransfer.effectAllowed='move';try{e.dataTransfer.setData('text/plain','x')}catch(_){}});
      tr.addEventListener('dragend',()=>{dragId=null;render();});
      tr.addEventListener('dragover',e=>{if(dragId==null)return;e.preventDefault();tr.classList.add('target');});
      tr.addEventListener('dragleave',()=>tr.classList.remove('target'));
      tr.addEventListener('drop',e=>{if(dragId==null)return;e.preventDefault();e.stopPropagation();
        const from=items.findIndex(x=>x.id===dragId), to=items.findIndex(x=>x.id===it.id);
        if(from>-1&&to>-1&&from!==to){const [x]=items.splice(from,1);items.splice(to,0,x);} dragId=null; render();});
      list.appendChild(tr);
    });
    const p=items.filter(x=>x.kind==='pdf').length, im=items.filter(x=>x.kind==='image').length, o=items.length-p-im;
    const known=items.filter(x=>x.kind!=='other').reduce((s,x)=>s+(x.keep?x.keep.length:(x.pages||0)),0);
    const pending=items.some(x=>x.kind==='pdf'&&x.pages==null);
    $('count').textContent=items.length?`· ${items.length} קבצים`:'';
    $('sumMain').textContent=(pending?'~':'')+known+' עמודים';
    const tot=items.reduce((t,x)=>t+x.file.size,0);
    const nfound=items.filter(x=>x.found).length;
    $('sumSub').textContent=items.length?`${p} PDF · ${im} תמונות · ${size(tot)} בסך הכול`+(o?` · ${o} לא נתמכים`:'')+(nfound?` · ${nfound} זוהו`:''):'עוד לא נוספו קבצים';
    $('saveNamed').disabled=!items.length;
    $('merge').disabled=!(p+im);
    const sk=$('skipped');
    if(o){sk.hidden=false;sk.textContent=`${o} קבצים לא נתמכים ולא ייכנסו לקובץ: `+items.filter(x=>x.kind==='other').map(x=>x.file.name).join(', ');}
    else sk.hidden=true;
  }
  function btn(t,label,fn){const b=document.createElement('button');b.type='button';b.textContent=t;b.setAttribute('aria-label',label);b.title=label;b.addEventListener('click',fn);return b;}
  function setStatus(t,cls){const s=$('status');s.textContent=t;s.className='status'+(cls?' '+cls:'');}
  function setBar(f){$('bar').style.width=Math.round(f*100)+'%';}

  drop.addEventListener('click',()=>picker.click());
  drop.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();picker.click();}});
  picker.addEventListener('change',()=>{add(picker.files);picker.value='';});
  ['dragenter','dragover'].forEach(ev=>drop.addEventListener(ev,e=>{if(dragId!=null)return;e.preventDefault();drop.classList.add('over');}));
  ['dragleave','drop'].forEach(ev=>drop.addEventListener(ev,()=>drop.classList.remove('over')));
  drop.addEventListener('drop',e=>{if(dragId!=null)return;e.preventDefault();e.stopPropagation();if(e.dataTransfer.files.length)add(e.dataTransfer.files);});
  document.addEventListener('dragover',e=>{if(dragId==null)e.preventDefault();});
  document.addEventListener('drop',e=>{if(dragId==null){e.preventDefault();if($('p-merge').hidden)return;if(e.dataTransfer.files.length)add(e.dataTransfer.files);}});
  $('toAn').addEventListener('click',()=>{
    const list=items.filter(x=>x.kind==='pdf'||x.kind==='image');
    if(!list.length||!window.__mhAn){ setStatus('אין כאן קבצי PDF או תמונות לניתוח.'); return; }
    window.__mhAn.addPrepared(list.map(x=>({file:x.file,kind:x.kind,det:x.det||null,label:x.edited?x.label:''})));
    location.hash='an';
  });
  $('sortName').addEventListener('click',()=>{items.sort((a,b)=>a.file.name.localeCompare(b.file.name,'he',{numeric:true}));render();});
  $('clearAll').addEventListener('click',()=>{items.forEach(x=>x.url&&URL.revokeObjectURL(x.url));items=[];render();setStatus('');setBar(0);});
  /* lets other screens (email analysis) hand files to the merge screen */
  window.__mhMerge={
    add:files=>add(files),
    clear:()=>{items.forEach(x=>x.url&&URL.revokeObjectURL(x.url));items=[];render();setStatus('');setBar(0);},
    setName:n=>{ $('fname').value=n; },
    ready:()=>items.length>0&&items.every(x=>x.kind==='other'||x.pages!==null)&&!$('merge').disabled,
    run:()=>$('merge').click(),
    files:()=>items.map(x=>x.file)
  };

  function jpegOrientation(buf){
    try{
      const v=new DataView(buf); if(v.getUint16(0)!==0xFFD8) return 1;
      let off=2;
      while(off<v.byteLength-4){
        const mk=v.getUint16(off); off+=2;
        if(mk===0xFFE1){
          if(v.getUint32(off+2)!==0x45786966) return 1;
          const t=off+8, le=v.getUint16(t)===0x4949, ifd=t+v.getUint32(t+4,le), n=v.getUint16(ifd,le);
          for(let k=0;k<n;k++){const e=ifd+2+k*12; if(v.getUint16(e,le)===0x0112) return v.getUint16(e+8,le);}
          return 1;
        }
        if((mk&0xFF00)!==0xFF00) break;
        off+=v.getUint16(off);
      }
    }catch(_){}
    return 1;
  }
  async function toJpeg(file){
    const bmp=await createImageBitmap(file,{imageOrientation:'from-image'});
    const s=Math.min(1,6000/Math.max(bmp.width,bmp.height));
    const c=document.createElement('canvas'); c.width=Math.round(bmp.width*s); c.height=Math.round(bmp.height*s);
    const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height); g.drawImage(bmp,0,0,c.width,c.height);
    const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',0.95));
    return new Uint8Array(await blob.arrayBuffer());
  }
  async function embedImage(doc,it){
    const buf=await it.file.arrayBuffer(); const n=it.file.name.toLowerCase();
    const isJpg=it.file.type==='image/jpeg'||/\.jpe?g$/.test(n), isPng=it.file.type==='image/png'||n.endsWith('.png');
    if(isJpg && jpegOrientation(buf)===1){ try{return await doc.embedJpg(buf);}catch(_){} }
    if(isPng){ try{return await doc.embedPng(buf);}catch(_){} }
    return await doc.embedJpg(await toJpeg(it.file));
  }

  $('merge').addEventListener('click',async()=>{
    const mb=$('merge'); mb.disabled=true; setBar(0);
    const work=items.filter(x=>x.kind!=='other'), failed=[];
    let pdfs=0, imgs=0;
    try{
      const {PDFDocument}=window.PDFLib;
      const out=await PDFDocument.create(); const marks=[];
      for(let i=0;i<work.length;i++){
        const it=work[i]; setStatus(`מהדק ${i+1} מתוך ${work.length}: ${it.file.name}`);
        const start=out.getPageCount();
        try{
          if(it.kind==='pdf'){
            const src=await PDFDocument.load(await it.file.arrayBuffer(),{ignoreEncryption:true});
            const idx=(it.keep||src.getPageIndices()).filter(k=>k<src.getPageCount()); const pages=await out.copyPages(src,idx); pages.forEach(p=>out.addPage(p)); pdfs++;
          }else{
            const img=await embedImage(out,it); const w=img.width,h=img.height;
            const [W,H]=w>1.15*h?A4L:A4P; const sc=Math.min((W-2*M)/w,(H-2*M)/h);
            const dw=w*sc, dh=h*sc; const pg=out.addPage([W,H]);
            pg.drawImage(img,{x:(W-dw)/2,y:(H-dh)/2,width:dw,height:dh}); imgs++;
          }
        }catch(err){ failed.push(it.file.name); }
        if(out.getPageCount()>start) marks.push({title:(it.label||it.file.name).trim()||it.file.name,page:start});
        setBar((i+1)/work.length);
        await new Promise(r=>setTimeout(r,0));
      }
      if(!out.getPageCount()) throw new Error('none');
      try{ addOutline(out,marks); }catch(_){}
      setStatus('שומר את הקובץ…');
      const bytes=await out.save();
      const base=($('fname').value||'מאוחד להדפסה').trim().replace(/\.pdf$/i,'').replace(/[\\/:*?"<>|]/g,'-')||'מאוחד להדפסה';
      const fname=base+'.pdf';
      const summary=`${pdfs} PDF ו־${imgs} תמונות · ${out.getPageCount()} עמודים`+(failed.length?` · לא נפתחו: ${failed.join(', ')}`:'');
      const dl=window.claude?await window.claude.use('downloads').catch(()=>null):null;
      if(!dl){ setStatus(`הקובץ מוכן (${summary}), אבל כאן אי אפשר לשמור אותו. נסו לרענן את הדף.`,'err'); return; }
      try{
        await dl.save({filename:fname,data:new Blob([bytes],{type:'application/pdf'})});
        setStatus(`נשמר בתיקיית ההורדות: \u2068${fname}\u2069 · ${summary}`,'ok');
      }catch(e){
        const c=e&&e.code;
        if(c==='declined') setStatus(`השמירה בוטלה. אפשר ללחוץ שוב. (${summary})`);
        else if(c==='rate_limited') setStatus('כבר פתוח חלון שמירה. סיימו אותו ונסו שוב.','err');
        else setStatus(`לא הצלחתי לשמור את הקובץ בתצוגה הזו. (${summary})`,'err');
      }
    }catch(err){
      setStatus(err&&err.message==='none'?'אף קובץ לא נפתח. בדקו שהקבצים תקינים.':'משהו השתבש. רעננו את הדף והוסיפו את הקבצים שוב.','err');
    }finally{ mb.disabled=!items.some(x=>x.kind!=='other'); }
  });
  render();
  function addOutline(doc,entries){
    if(!entries.length) return;
    const {PDFName,PDFHexString}=window.PDFLib, ctx=doc.context, pages=doc.getPages();
    const root=ctx.nextRef(), refs=entries.map(()=>ctx.nextRef());
    entries.forEach((e,i)=>{
      const d=ctx.obj({Title:PDFHexString.fromText(e.title),Parent:root,Dest:[pages[e.page].ref,'XYZ',null,null,null]});
      if(i>0) d.set(PDFName.of('Prev'),refs[i-1]);
      if(i<refs.length-1) d.set(PDFName.of('Next'),refs[i+1]);
      ctx.assign(refs[i],d);
    });
    ctx.assign(root,ctx.obj({Type:'Outlines',First:refs[0],Last:refs[refs.length-1],Count:refs.length}));
    doc.catalog.set(PDFName.of('Outlines'),root);
    doc.catalog.set(PDFName.of('PageMode'),PDFName.of('UseOutlines'));
  }
  $('saveNamed').addEventListener('click',async()=>{
    if(!items.length||!window.__mh2) return;
    const b=$('saveNamed'); b.disabled=true;
    try{
      for(let t=0;items.some(x=>x.detecting)&&t<600;t++){
        setStatus(`מחכה שמהדק יסיים לזהות (${items.filter(x=>x.detecting).length} קבצים נשארו)…`);
        await new Promise(r=>setTimeout(r,500));
      }
      setStatus('אורז את הקבצים בשמות המזוהים…');
      const used={}, outs=[];
      for(const it of items){
        let ext=(it.file.name.match(/\.[^.]+$/)||[''])[0];
        let n=(it.label||it.file.name.replace(/\.[^.]+$/,'')).replace(/\.pdf$/i,'').replace(/[\\/:*?"<>|]/g,'-').trim()||'קובץ';
        const key=n.toLowerCase(); if(used[key]){used[key]++; n+=` (${used[key]})`;} else used[key]=1;
        let blob=it.file;
        if(it.kind==='pdf'&&it.keep&&it.pages&&it.keep.length<it.pages){   // pages removed under "עמודים" stay removed
          try{
            const {PDFDocument}=window.PDFLib; const src=await PDFDocument.load(await it.file.arrayBuffer(),{ignoreEncryption:true});
            const out=await PDFDocument.create(); (await out.copyPages(src,it.keep.filter(k=>k<src.getPageCount()))).forEach(pg=>out.addPage(pg));
            blob=new Blob([await out.save()],{type:'application/pdf'}); ext='.pdf';
          }catch(_){}
        }
        outs.push({name:n+ext,blob});
      }
      const base=($('fname').value||'').trim().replace(/\.pdf$/i,'').replace(/[\\/:*?"<>|]/g,'-');
      const zipName=(base&&base!=='מאוחד להדפסה'?base:'מסמכים בשמות מזוהים')+'.zip';
      const r=await window.__mh2.deliver(outs,zipName,true);
      setStatus(r.msg,r.cls);
    }catch(_){ setStatus('לא הצלחתי לארוז את הקבצים.','err'); }
    finally{ b.disabled=!items.length; }
  });
  window.__mh={embedImage};
})();
