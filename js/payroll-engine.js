/* Mahdek payroll engine (pure functions, no DOM): attendance files -> shifts -> regular / 125% / 150% / rest. */
var MhPay=(function(){
  /* ---- payroll engine: splits every shift minute by minute into regular / 125% / 150% / rest by the company's own rules ---- */
  const PAY_DEFAULT={daily:'',ot125:2,fri:'',restOn:false,restFrom:{d:5,t:'16:00'},restTo:{d:6,t:'23:59'},restKind:'pct',restVal:150,breakMin:'',breakAfter:'',notes:''};
  const PAY_PRESETS={
    a:{daily:9,ot125:2,fri:'16:00',restOn:true,restFrom:{d:6,t:'10:00'},restTo:{d:6,t:'23:59'},restKind:'fixed',restVal:48},
    b:{daily:'',ot125:2,fri:'',restOn:true,restFrom:{d:5,t:'10:00'},restTo:{d:6,t:'22:00'},restKind:'pct',restVal:150}
  };
  const tmin=s=>{ const m=/^(\d{1,2}):(\d{2})/.exec(String(s||'')); return m?(+m[1])*60+(+m[2]):null; };
  function payShift(date,inM,outM,R,st){
    /* date: Date at local midnight of the shift start; inM/outM minutes from that midnight (outM may pass 1440) */
    const r={reg:0,ot125:0,ot150:0,rest:0,total:0};
    if(!(outM>inM)) return r;
    const dow0=date.getDay(), daily=+R.daily>0?Math.round(+R.daily*60):Infinity, t125=Math.max(0,Math.round((+R.ot125||0)*60));
    const fri=tmin(R.fri);
    let rf=null,rt=null; if(R.restOn){ const a=tmin(R.restFrom&&R.restFrom.t), b=tmin(R.restTo&&R.restTo.t); if(a!=null&&b!=null){ rf=(+R.restFrom.d)*1440+a; rt=(+R.restTo.d)*1440+b+(R.restTo.t==='23:59'?1:0); } }
    const inRest=wm=>rf==null?false:(rf<=rt?(wm>=rf&&wm<rt):(wm>=rf||wm<rt));
    st=st||{worked:0,ot:0}; let worked=st.worked, ot=st.ot;
    for(let m=inM;m<outM;m++){
      const day=(dow0+Math.floor(m/1440))%7, tod=((m%1440)+1440)%1440, wm=day*1440+tod;
      r.total++;
      if(inRest(wm)){ r.rest++; continue; }
      let over;
      if(day===5&&fri!=null) over=tod>=fri;
      else over=worked>=daily;
      if(over){ if(ot<t125) r.ot125++; else r.ot150++; ot++; }
      else { r.reg++; worked++; }
    }
    st.worked=worked; st.ot=ot;
    const br=+R.breakMin>0?Math.round(+R.breakMin):0, after=+R.breakAfter>0?(+R.breakAfter)*60:0;
    if(br&&r.total>=after){ let left=br; for(const k of ['reg','ot125','ot150','rest']){ const c=Math.min(left,r[k]); r[k]-=c; left-=c; if(!left) break; } r.total=Math.max(0,r.total-br); }
    return r;
  }
  const hm=min=>{ const s=min<0?'-':''; min=Math.abs(Math.round(min)); return s+Math.floor(min/60)+':'+String(min%60).padStart(2,'0'); };
  const dec=min=>Math.round(min/60*100)/100;

  /* ---- attendance files: find date / in / out columns in every sheet ---- */
  const RX={date:/תאריך|date|יום\s*בחודש/i,inn:/כניס|^in\b|entry|check.?in|התחלה/i,out:/יציא|^out\b|exit|check.?out|סיום/i,name:/^(שם|שם עובד|עובד|employee|name)/i};
  function cellDate(v){
    if(v instanceof Date&&!isNaN(v)) return new Date(v.getFullYear(),v.getMonth(),v.getDate());
    if(typeof v==='number'&&v>20000&&v<80000){ const d=new Date(Math.round((v-25569)*864e5)); return new Date(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()); }
    /* year first (2026-11-02) before day first, or "26-11-02" inside it would read as 26.11.2002 */
    const n=/(?<!\d)(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/.exec(String(v||'')); if(n) return new Date(+n[1],+n[2]-1,+n[3]);
    const m=/(?<!\d)(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})(?!\d)/.exec(String(v||'')); if(m){ let y=+m[3]; if(y<100) y+=2000; return new Date(y,+m[2]-1,+m[1]); }
    return null;
  }
  function cellTime(v){
    if(v instanceof Date&&!isNaN(v)) return v.getHours()*60+v.getMinutes();
    if(typeof v==='number'){ const f=v%1; if(v>=0&&v<1||v>20000) return Math.round(f*1440)%1440; return null; }
    const m=/(\d{1,2}):(\d{2})/.exec(String(v||'')); return m?(+m[1])*60+(+m[2]):null;
  }
  function readSheet(name,aoa){
    let hi=-1,cols=null;
    for(let i=0;i<Math.min(aoa.length,40);i++){
      const row=(aoa[i]||[]).map(x=>String(x==null?'':x).trim());
      const d=row.findIndex(x=>RX.date.test(x)), ins=[],outs=[]; row.forEach((x,j)=>{ if(RX.inn.test(x)) ins.push(j); else if(RX.out.test(x)) outs.push(j); });
      if(d>=0&&ins.length&&outs.length){ hi=i; cols={d,ins,outs,name:row.findIndex(x=>RX.name.test(x))};
        /* many attendance systems already split the hours: take those columns too (not the "תיאור …" text columns) */
        const hd=(re)=>row.findIndex(x=>re.test(x)&&!/תיאור|description/i.test(x));
        const more=[]; row.forEach((x,j)=>{ if(/(175|200|225|250)\s*%/.test(x)&&!/תיאור/.test(x)) more.push(j); });
        const sp={reg:hd(/רגילות|100\s*%/),ot125:hd(/125\s*%/),ot150:hd(/150\s*%/),more};
        if(sp.reg>=0&&sp.ot125>=0&&sp.ot150>=0) cols.sp=sp; break; }
    }
    if(hi<0){ const pv=aoa.filter(r=>r&&r.some(x=>x!=null&&String(x).trim())).slice(0,2).map(r=>r.filter(x=>x!=null&&String(x).trim()).slice(0,6).join(' | ').slice(0,90)).join(' ‖ '); return {sheet:name,error:'לא מצאתי עמודות תאריך, כניסה ויציאה'+(pv?' (השורות הראשונות שמהדק ראה: '+pv+')':'')}; }
    let title=''; for(let i=0;i<hi;i++){ const t=(aoa[i]||[]).map(x=>String(x==null?'':x).trim()).filter(Boolean).join(' '); const m=/(?:שם(?:\s*העובד)?|לעובד|עובד)\s*[:：]?\s*([^\d:|\-–]{2,40})/.exec(t); if(m){ title=m[1].trim(); break; } }
    const hrs=v=>{ if(typeof v==='number') return Math.round(v*60); const m=/^(\d+):(\d{2})$/.exec(String(v||'').trim()); if(m) return (+m[1])*60+(+m[2]); const n=parseFloat(String(v||'').replace(',','.')); return isNaN(n)?0:Math.round(n*60); };
    let splitNote=''; for(let i=hi+1;i<aoa.length;i++){ const t=String((aoa[i]||[])[0]||''); if(/שעות\s*100%.*125%/.test(t)){ splitNote=t.replace(/\s+/g,' ').trim(); break; } }
    const people=new Map();
    for(let i=hi+1;i<aoa.length;i++){
      const row=aoa[i]||[]; const date=cellDate(row[cols.d]); if(!date) continue;
      const who=(cols.name>=0&&String(row[cols.name]||'').trim())||title||name;
      const shifts=[]; cols.ins.forEach((c,k)=>{ const a=cellTime(row[c]), b=cellTime(row[cols.outs[k]!=null?cols.outs[k]:cols.outs[cols.outs.length-1]]); if(a!=null&&b!=null){ shifts.push({inM:a,outM:b<=a?b+1440:b}); } });
      if(!shifts.length) continue;
      if(!people.has(who)) people.set(who,[]);
      if(cols.sp){ const sp=cols.sp; shifts[0].split={reg:hrs(row[sp.reg]),ot125:hrs(row[sp.ot125]),ot150:hrs(row[sp.ot150]),more:sp.more.reduce((a,j)=>a+hrs(row[j]),0)}; }
      shifts.forEach(s=>people.get(who).push({date,...s}));
    }
    return {sheet:name,people:[...people].map(([who,rows])=>({who,rows})),hasSplit:!!cols.sp,splitNote};
  }
  function payPerson(rows,R){
    const days=new Map(); const sum={reg:0,ot125:0,ot150:0,rest:0,total:0};
    rows.sort((a,b)=>a.date-b.date||a.inM-b.inM).forEach(s=>{ const k=s.date.toDateString();
      if(!days.has(k)) days.set(k,{date:s.date,shifts:[],reg:0,ot125:0,ot150:0,rest:0,total:0,st:{worked:0,ot:0}}); const d=days.get(k); d.shifts.push(s);
      let r; if(R.mode==='file'){ const x=s.split||{reg:0,ot125:0,ot150:0,more:0}; r={reg:x.reg,ot125:x.ot125,ot150:x.ot150+x.more,rest:0,total:x.reg+x.ot125+x.ot150+x.more}; }
      else r=payShift(s.date,s.inM,s.outM,R,d.st);
      for(const x in sum){ d[x]+=r[x]; sum[x]+=r[x]; } });
    return {days:[...days.values()],sum};
  }
  /* ---- CSV attendance files ---- */
  function csvRows(buf){
    let u=new Uint8Array(buf); let txt;
    /* some exporters strip the top bit of every byte, so each Hebrew letter (UTF-8: D7 xx) arrives as "W" + a control/punctuation char, and ₪ as "b" + 02 + "*". The damage is reversible, so repair it */
    { let hi=false,hits=0; for(let i=0;i<u.length;i++){ if(u[i]>=0x80){ hi=true; break; } if(u[i]===0x57&&u[i+1]>=0x10&&u[i+1]<=0x2A) hits++; }
      if(!hi&&hits>=3){ const o=[]; for(let i=0;i<u.length;i++){ const c=u[i];
          if(c===0x57&&u[i+1]>=0x10&&u[i+1]<=0x2A){ o.push(0xD7,u[i+1]|0x80); i++; }
          else if(c===0x62&&u[i+1]===0x02&&u[i+2]===0x2A){ o.push(0xE2,0x82,0xAA); i+=2; }
          else o.push(c); }
        u=new Uint8Array(o); } }
    if(u[0]===0xFF&&u[1]===0xFE) txt=new TextDecoder('utf-16le').decode(u.subarray(2));
    else if(u[0]===0xFE&&u[1]===0xFF) txt=new TextDecoder('utf-16be').decode(u.subarray(2));
    else { try{ txt=new TextDecoder('utf-8',{fatal:true}).decode(u); }catch(_){ txt=new TextDecoder('windows-1255').decode(u); } }
    txt=txt.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
    const head=txt.split('\n').slice(0,6).join('\n'); const cnt=ch=>head.split(ch).length-1;
    const FS=[[',',cnt(',')],[';',cnt(';')],['\t',cnt('\t')]].sort((a,b)=>b[1]-a[1])[0][0];
    const rows=[]; let row=[],cell='',q=false;
    for(let i=0;i<txt.length;i++){ const ch=txt[i];
      if(q){ if(ch==='"'){ if(txt[i+1]==='"'){ cell+='"'; i++; } else q=false; } else cell+=ch; }
      else if(ch==='"'&&!cell) q=true;
      else if(ch===FS){ row.push(cell); cell=''; }
      else if(ch==='\n'){ row.push(cell); rows.push(row); row=[]; cell=''; }
      else cell+=ch; }
    if(cell||row.length){ row.push(cell); rows.push(row); }
    return rows.map(r=>r.map(x=>{ x=x.replace(/[\u200e\u200f\u202a-\u202e]/g,'').trim(); return x===''?null:x; }));
  }
  return {PAY_DEFAULT,PAY_PRESETS,tmin,payShift,hm,dec,cellDate,cellTime,readSheet,payPerson,csvRows};
})();
window.MhPay=MhPay;
