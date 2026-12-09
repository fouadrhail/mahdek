/* Punch-clock receipts read on this device, without a server.
   The photo is cleaned up the way the receipt needs it (find the paper, even out the light, straighten it),
   then read several times with digits-only OCR. Each row repairs itself (exit - entry = total, MhArc.receiptRows);
   rows read the same way in more than one pass win, and the sum is checked against the total printed on the receipt. */
(function(){
  const A=()=>window.MhArc;
  async function bitmap(file){ try{ return await createImageBitmap(file,{imageOrientation:'from-image'}); }catch(_){ return createImageBitmap(file); } }
  function gray(ctx,w,h){ const d=ctx.getImageData(0,0,w,h).data, g=new Float32Array(w*h); for(let i=0,j=0;i<g.length;i++,j+=4) g[i]=0.299*d[j]+0.587*d[j+1]+0.114*d[j+2]; return g; }
  /* the paper: the largest bright area, found on a small copy */
  function paperBox(bm){
    const k=Math.max(1,Math.round(Math.max(bm.width,bm.height)/500)), w=Math.round(bm.width/k), h=Math.round(bm.height/k);
    const c=new OffscreenCanvas(w,h), x=c.getContext('2d'); x.drawImage(bm,0,0,w,h); const g=gray(x,w,h);
    const m=new Uint8Array(w*h); for(let i=0;i<m.length;i++) m[i]=g[i]>170?1:0;
    const lab=new Int32Array(w*h); let best=null, id=0; const st=[];
    for(let s=0;s<m.length;s++){ if(!m[s]||lab[s]) continue; id++; let n=0,x0=w,x1=0,y0=h,y1=0; st.push(s); lab[s]=id;
      while(st.length){ const p=st.pop(), px=p%w, py=(p-px)/w; n++; if(px<x0)x0=px; if(px>x1)x1=px; if(py<y0)y0=py; if(py>y1)y1=py;
        for(const q of [p-1,p+1,p-w,p+w]){ if(q<0||q>=m.length||!m[q]||lab[q]) continue; if((q===p-1&&px===0)||(q===p+1&&px===w-1)) continue; lab[q]=id; st.push(q); } }
      if(!best||n>best.n) best={n,x0,x1,y0,y1}; }
    if(!best||best.n<m.length*0.04) return {x:0,y:0,w:bm.width,h:bm.height};
    const pad=10; return {x:Math.max(0,best.x0*k-pad),y:Math.max(0,best.y0*k-pad),w:Math.min(bm.width,(best.x1+1)*k+pad)-Math.max(0,best.x0*k-pad),h:Math.min(bm.height,(best.y1+1)*k+pad)-Math.max(0,best.y0*k-pad)};
  }
  /* even out the light: each pixel against the average around it (integral image) */
  function flatten(g,w,h,r){
    const I=new Float64Array((w+1)*(h+1)); for(let y=0;y<h;y++){ let s=0; for(let x=0;x<w;x++){ s+=g[y*w+x]; I[(y+1)*(w+1)+x+1]=I[y*(w+1)+x+1]+s; } }
    const n=new Float32Array(w*h);
    for(let y=0;y<h;y++){ const a=Math.max(0,y-r), b=Math.min(h,y+r+1); for(let x=0;x<w;x++){ const c=Math.max(0,x-r), d=Math.min(w,x+r+1);
      const sum=I[b*(w+1)+d]-I[a*(w+1)+d]-I[b*(w+1)+c]+I[a*(w+1)+c]; n[y*w+x]=g[y*w+x]/(sum/((b-a)*(d-c))+1); } }
    return n;
  }
  function toCanvas(n,w,h,t){ const c=new OffscreenCanvas(w,h), x=c.getContext('2d'), im=x.createImageData(w,h); for(let i=0,j=0;i<n.length;i++,j+=4){ const v=n[i]>t?255:0; im.data[j]=im.data[j+1]=im.data[j+2]=v; im.data[j+3]=255; } x.putImageData(im,0,0); return c; }
  function rotated(src,deg,width){
    const r=deg*Math.PI/180, cw=Math.abs(src.width*Math.cos(r))+Math.abs(src.height*Math.sin(r)), ch=Math.abs(src.width*Math.sin(r))+Math.abs(src.height*Math.cos(r));
    const s=width?width/cw:1, c=document.createElement('canvas'); c.width=Math.round(cw*s); c.height=Math.round(ch*s);
    const x=c.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,c.width,c.height); x.imageSmoothingQuality='high';
    x.translate(c.width/2,c.height/2); x.rotate(r); x.scale(s,s); x.drawImage(src,-src.width/2,-src.height/2); return c;
  }
  /* straighten: the angle at which the rows of text line up best */
  function angleOf(bin){
    const small=rotated(bin,0,Math.min(600,bin.width)); let best=0, top=-1;
    for(let a=-6;a<=6.01;a+=0.5){ const c=rotated(small,a); const x=c.getContext('2d'), d=x.getImageData(0,0,c.width,c.height).data; const p=new Float64Array(c.height);
      for(let y=0;y<c.height;y++){ let s=0; for(let k=y*c.width*4;k<(y+1)*c.width*4;k+=4) if(d[k]<128) s++; p[y]=s; }
      let sc=0; for(let y=1;y<p.length;y++) sc+=(p[y]-p[y-1])**2; if(sc>top){ top=sc; best=a; } }
    return best;
  }
  let worker=null;
  async function ocr(canvas){
    if(!worker){ await window.__mhNeed('tess'); worker=await window.Tesseract.createWorker('eng',1); await worker.setParameters({tessedit_char_whitelist:'0123456789/:. ',tessedit_pageseg_mode:'6'}); }
    const r=await worker.recognize(canvas); return String(r.data&&r.data.text||'').split(/\r?\n/);
  }
  async function read(file,progress){
    const say=t=>{ try{ progress&&progress(t); }catch(_){} };
    say('מכין את הצילום…');
    const bm=await bitmap(file); const b=paperBox(bm);
    const scale=Math.min(1,1600/Math.max(b.w,b.h)); const w=Math.round(b.w*scale), h=Math.round(b.h*scale);
    const c=new OffscreenCanvas(w,h), x=c.getContext('2d'); x.drawImage(bm,b.x,b.y,b.w,b.h,0,0,w,h);
    const n=flatten(gray(x,w,h),w,h,20);
    const ang=angleOf(toCanvas(n,w,h,0.82));
    const passes=[[0.78,1800],[0.84,2400],[0.88,1800],[0.82,2600]];
    const all=[]; let printed=null;
    for(let k=0;k<passes.length;k++){ say('קורא את הדוח… ('+(k+1)+' מתוך '+passes.length+')');
      const [t,wd]=passes[k]; const lines=await ocr(rotated(toCanvas(n,w,h,t),ang,wd));
      const r=A().receiptRows(lines); if(r.printed!=null) printed=r.printed; r.rows.forEach(z=>all.push(z)); }
    return merge(all,printed);
  }
  /* rows from all passes: sure rows first; a row seen the same way (day and total) in two passes comes in as "to check" */
  function merge(all,printed){
    const key=r=>r.date.getDate()+'|'+r.sec;
    const sure=new Map(); all.filter(r=>r.sure).forEach(r=>{ if(!sure.has(key(r))) sure.set(key(r),r); });
    const days=new Set([...sure.values()].map(r=>r.date.getDate()));
    const votes=new Map(); all.forEach(r=>{ const k=key(r); const v=votes.get(k)||{n:0,r}; v.n++; votes.set(k,v); });
    const maybe=[...votes.values()].filter(v=>v.n>=2&&!sure.has(key(v.r))&&!days.has(v.r.date.getDate())).map(v=>({...v.r,sure:false}));
    const seenDay=new Set(); const extra=maybe.filter(r=>{ const d=r.date.getDate(); if(seenDay.has(d)) return false; seenDay.add(d); return true; });
    const rows=[...sure.values(),...extra].sort((a,b)=>a.date-b.date||a.inM-b.inM);
    const sec=rows.reduce((s,r)=>s+r.sec,0);
    return {rows,printed,sec,unsure:rows.filter(r=>!r.sure)};
  }
  window.__mhReceipt={read,merge};
})();
