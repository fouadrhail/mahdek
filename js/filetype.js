/* Files from email often arrive with garbled names (=?UTF-8?Q?...?=) or no extension.
   Decode the name and check the real type from the file's first bytes. */
function decodeMime(name){
  if(!/=[_?]UTF-8[_?][QB][_?]/i.test(name)) return name;
  let out=name.replace(/=[_?]UTF-8[_?]([QB])[_?]([\s\S]*?)[_?]=(?=\s|$|\.|=[_?]UTF|[_?])/gi,(m,enc,txt)=>{
    try{
      let bytes=[];
      if(enc.toUpperCase()==='B'){ const bin=atob(txt.replace(/[^A-Za-z0-9+/=]/g,'')); bytes=[...bin].map(c=>c.charCodeAt(0)); }
      else for(let i=0;i<txt.length;i++){
        const c=txt[i];
        if(c==='='&&/^[0-9A-F]{2}$/i.test(txt.substr(i+1,2))){ bytes.push(parseInt(txt.substr(i+1,2),16)); i+=2; }
        else if(c==='=') continue;
        else if(c==='_') bytes.push(32);
        else bytes.push(c.charCodeAt(0));
      }
      return new TextDecoder('utf-8').decode(new Uint8Array(bytes));
    }catch(_){ return m; }
  });
  return out.replace(/[_=]{2,}/g,' ').replace(/(^|\s)[_=]+(?=\s|$)/g,' ').replace(/\s+\./g,'.').replace(/\s+/g,' ').replace(/[\s_=]+$/,'').trim();
}
async function sniffType(f){
  try{
    const b=new Uint8Array(await f.slice(0,1024).arrayBuffer());
    const head=String.fromCharCode.apply(null,b);
    if(head.indexOf('%PDF')>-1) return 'pdf';
    if(b[0]===0xFF&&b[1]===0xD8) return 'jpg';
    if(b[0]===0x89&&b[1]===0x50&&b[2]===0x4E&&b[3]===0x47) return 'png';
    if(b[0]===0x47&&b[1]===0x49&&b[2]===0x46) return 'gif';
    if(head.slice(0,4)==='RIFF'&&head.slice(8,12)==='WEBP') return 'webp';
    if(b[0]===0x42&&b[1]===0x4D) return 'bmp';
  }catch(_){}
  return '';
}
async function normalizeFile(f){
  let name=decodeMime(f.name||'קובץ');
  const kind=await sniffType(f);
  const EXT={pdf:'.pdf',jpg:'.jpg',png:'.png',gif:'.gif',webp:'.webp',bmp:'.bmp'};
  const MIME={pdf:'application/pdf',jpg:'image/jpeg',png:'image/png',gif:'image/gif',webp:'image/webp',bmp:'image/bmp'};
  if(kind){
    const low=name.toLowerCase();
    if(!(low.endsWith(EXT[kind])||(kind==='jpg'&&low.endsWith('.jpeg')))) name=name.replace(/[._=\s]+$/,'')+EXT[kind];
  }
  if(name===f.name&&(!kind||f.type===MIME[kind])) return f;
  return new File([f],name,{type:kind?MIME[kind]:f.type,lastModified:f.lastModified});
}
window.__nf=normalizeFile;
