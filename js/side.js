/* Side column: Israel time to the second, Bank of Israel interest, representative rates, CPI and tax deadlines.
   Figures come from data/rates.json, which a daily job on GitHub refreshes from the Bank of Israel and the CBS. */
(function(){
  const $=id=>document.getElementById(id), TZ='Asia/Jerusalem';
  const fTime=new Intl.DateTimeFormat('en-GB',{timeZone:TZ,hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
  const fDay=new Intl.DateTimeFormat('he-IL',{timeZone:TZ,weekday:'long',day:'numeric',month:'long',year:'numeric'});
  let fHeb=null; try{ fHeb=new Intl.DateTimeFormat('he-IL-u-ca-hebrew',{timeZone:TZ,day:'numeric',month:'long',year:'numeric'}); }catch(_){}
  const isoToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const dmy=iso=>{ const [y,m,d]=iso.slice(0,10).split('-'); return `${+d}.${+m}.${y}`; };
  const days=iso=>Math.round((Date.parse(iso.slice(0,10)+'T00:00:00Z')-Date.parse(isoToday()+'T00:00:00Z'))/864e5);
  const inDays=n=>n===0?'היום':n===1?'מחר':n===2?'מחרתיים':`בעוד ${n} ימים`;
  /* Hebrew date in letters: ח׳ בכסלו תשפ״ז */
  function gem(n){
    const L=[[400,'ת'],[300,'ש'],[200,'ר'],[100,'ק'],[90,'צ'],[80,'פ'],[70,'ע'],[60,'ס'],[50,'נ'],[40,'מ'],[30,'ל'],[20,'כ'],[10,'י'],[9,'ט'],[8,'ח'],[7,'ז'],[6,'ו'],[5,'ה'],[4,'ד'],[3,'ג'],[2,'ב'],[1,'א']];
    let out=''; n%=1000;
    while(n>=400){out+='ת';n-=400;}
    if(n===15||n===16){ out+=n===15?'טו':'טז'; n=0; }
    for(const [v,c] of L){ if(v>=400) continue; while(n>=v){ if((n===15||n===16)){ out+=n===15?'טו':'טז'; n=0; break; } out+=c; n-=v; } }
    return out.length>1?out.slice(0,-1)+'״'+out.slice(-1):out+'׳';
  }
  function hebDate(d){
    if(!fHeb) return '';
    try{ const p=fHeb.formatToParts(d); const day=+p.find(x=>x.type==='day').value, year=+p.find(x=>x.type==='year').value;
      const month=p.find(x=>x.type==='month').value; return `${gem(day)} ${/^ב/.test(month)?month:'ב'+month} ${gem(year)}`; }
    catch(_){ return fHeb.format(d); }
  }
  let lastDay='', OFF=null, VIEW='';
  /* watch hands: hour, minute and a smooth sweeping second hand, all from Israel time */
  function frame(){
    if(OFF!==null){
      const t=new Date(Date.now()+OFF), h=t.getUTCHours(), m=t.getUTCMinutes(), s=t.getUTCSeconds()+t.getUTCMilliseconds()/1000;
      const set=(id,a)=>{ const e=$(id); if(e) e.setAttribute('transform',`rotate(${a.toFixed(3)} 60 60)`); };
      set('wS',s*6); set('wM',m*6+s*0.1); set('wH',(h%12)*30+m*0.5+s/120);
    }
    requestAnimationFrame(frame);
  }
  /* month calendar: Sunday first, Hebrew date letters, today, reporting deadlines and interest decisions */
  function renderCal(){
    const g=$('mcGrid'); if(!g||!VIEW) return;
    const [Y,M]=VIEW.split('-').map(Number), first=new Date(Date.UTC(Y,M-1,1)), n=new Date(Date.UTC(Y,M,0)).getUTCDate();
    $('mcTitle').textContent=new Intl.DateTimeFormat('he-IL',{timeZone:'UTC',month:'long',year:'numeric'}).format(first);
    const hm=d=>{ try{ const P=fHeb.formatToParts(d); return [P.find(x=>x.type==='month').value,+P.find(x=>x.type==='day').value,+P.find(x=>x.type==='year').value]; }catch(_){ return null; } };
    const a=hm(new Date(Date.UTC(Y,M-1,1,12))), b=hm(new Date(Date.UTC(Y,M-1,n,12)));
    $('mcHeb').textContent=a&&b?(a[0]===b[0]?`${a[0]} ${gem(a[2])}`:`${a[0]} – ${b[0]} ${gem(b[2])}`):'';
    const today=isoToday(), ev={};
    const D=DATA||{}, add=(iso,kind,txt)=>{ if(iso&&iso.slice(0,7)===VIEW) (ev[iso]=ev[iso]||[]).push({kind,txt}); };
    (D.deadlines||[]).forEach(x=>add(x.date,'dl',x.what));
    const last=(D.deadlines||[]).map(x=>x.date).sort().pop()||'';
    statutory(VIEW+'-01',6).forEach(x=>{ if(x.date>last) add(x.date,'dl',x.what+' (לפי המועד בחוק)'); });
    if(D.boi) [...new Set([...(D.boi.schedule||[]),...(D.boi.next?[D.boi.next]:[])])].forEach(d=>add(d,'rt','החלטת ריבית של בנק ישראל, 16:00'));
    g.textContent='';
    ['א','ב','ג','ד','ה','ו','ש'].forEach((w,i)=>{ const h=document.createElement('div'); h.className='mc-w'+(i>=5?' we':''); h.textContent=w; h.setAttribute('role','columnheader'); g.appendChild(h); });
    for(let i=0;i<first.getUTCDay();i++){ const e=document.createElement('div'); e.className='mc-d pad'; g.appendChild(e); }
    for(let d=1;d<=n;d++){
      const iso=`${VIEW}-${String(d).padStart(2,'0')}`, dt=new Date(Date.UTC(Y,M-1,d,12)), wd=dt.getUTCDay(), c=document.createElement('div');
      c.className='mc-d'+(wd>=5?' we':'')+(iso===today?' today':'')+(iso<today?' past':''); c.setAttribute('role','gridcell');
      const hd=hm(dt); const num=document.createElement('b'); num.textContent=d; const hb=document.createElement('small'); hb.textContent=hd?gem(hd[1]):'';
      c.append(num,hb);
      const es=ev[iso]; if(es){ const m=document.createElement('i'); m.className='mk '+(es.some(x=>x.kind==='rt')?'rt':'dl'); c.appendChild(m); c.title=es.map(x=>x.txt).join('\n'); c.classList.add('has'); }
      if(hd) c.setAttribute('aria-label',`${d} · ${gem(hd[1])} ב${hd[0]}`+(es?' · '+es.map(x=>x.txt).join(', '):''));
      g.appendChild(c);
    }
  }
  const shift=k=>{ let [y,m]=VIEW.split('-').map(Number); m+=k; if(m<1){m=12;y--;} if(m>12){m=1;y++;} VIEW=`${y}-${String(m).padStart(2,'0')}`; renderCal(); };
  const pop=$('calPop'), pb=$('calBtn');
  function setPop(open){ pop.hidden=!open; pb.setAttribute('aria-expanded',String(open)); if(open){ VIEW=isoToday().slice(0,7); renderCal(); } }
  pb.addEventListener('click',e=>{ e.stopPropagation(); setPop(pop.hidden); });
  document.addEventListener('click',e=>{ if(!pop.hidden&&!pop.contains(e.target)&&!pb.contains(e.target)) setPop(false); });
  document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&!pop.hidden){ setPop(false); pb.focus(); } });
  document.addEventListener('click',e=>{ const t=e.target.closest&&e.target.closest('#mcPrev,#mcNext,#mcToday'); if(!t) return;
    if(t.id==='mcPrev') shift(-1); else if(t.id==='mcNext') shift(1); else { VIEW=isoToday().slice(0,7); renderCal(); } });
  function tick(){
    const now=new Date(), t=fTime.format(now).split(':');
    $('clk').innerHTML=`${t[0]}:${t[1]}<small>:${t[2]}</small>`;
    /* offset between Israel wall time and UTC, so the watch can sweep smoothly between ticks */
    OFF=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate(),+t[0],+t[1],+t[2])-Math.floor(now.getTime()/1000)*1000;
    if(Math.abs(OFF)>86400000/2) OFF+= OFF>0?-86400000:86400000;
    const day=isoToday();
    if(day!==lastDay){ lastDay=day; $('clkDate').textContent=fDay.format(now); const wd=$('wDate'); if(wd) wd.textContent=String(+day.slice(8)); VIEW=day.slice(0,7); renderCal(); $('clkHeb').textContent=hebDate(now); if(DATA) render(DATA); }
    setTimeout(tick,1000-(Date.now()%1000)+5);
  }
  /* Statutory dates when the published list runs out: VAT and income-tax advances on the 15th, withholding on the 16th,
     detailed VAT report on the 23rd, moved past Friday and Saturday. Holidays can move them further. */
  function statutory(fromIso,count){
    const out=[], HM=['ינואר','פברואר','מרץ','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'];
    let [y,m]=fromIso.split('-').map(Number);
    for(let k=0;k<4&&out.length<count;k++){
      const prev=HM[(m+10)%12];
      for(const [d,what,kind] of [[15,'מקדמות מס הכנסה','adv'],[15,'מע"מ תקופתי','vat'],[15,'ביטוח לאומי','bl'],[16,'ניכויים מס הכנסה','wh'],[23,'דוח מע"מ מפורט (874)','vat874']]){
        const dt=new Date(Date.UTC(y,m-1,d)); while(dt.getUTCDay()===5||dt.getUTCDay()===6) dt.setUTCDate(dt.getUTCDate()+1);
        const iso=dt.toISOString().slice(0,10); if(iso>=fromIso) out.push({date:iso,what:`${what} · ${prev}`,kind,est:true});
      }
      m++; if(m>12){m=1;y++;}
    }
    return out;
  }
  function row(dt,dd,note){ const d=document.createElement('div'); const a=document.createElement('dt'); a.textContent=dt; const b=document.createElement('dd'); b.textContent=dd; d.append(a,b);
    if(note){ const n=document.createElement('dd'); n.className='note'; n.textContent=note; d.appendChild(n); } return d; }
  const pct=v=>(+v).toLocaleString('he-IL',{minimumFractionDigits:2,maximumFractionDigits:2})+'%';
  let DATA=null;
  function render(D){
    const f=$('facts'); f.textContent='';
    if(D.boi&&isFinite(D.boi.rate)){
      f.appendChild(row('ריבית בנק ישראל',pct(D.boi.rate),D.boi.since?`בתוקף מ־${dmy(D.boi.since)}`:''));
      f.appendChild(row('ריבית פריים',pct(D.boi.rate+1.5),'ריבית בנק ישראל + 1.5%'));
      if(D.boi.next){ const n=days(D.boi.next); if(n>=0) f.appendChild(row('החלטת הריבית הבאה',dmy(D.boi.next),n===0?'היום ב־16:00':inDays(n))); }
    }
    const fx=D.fx||{};
    for(const [k,name] of [['USD','דולר יציג'],['EUR','אירו יציג']]) if(fx[k]&&isFinite(fx[k].rate)) f.appendChild(row(name,'₪'+(+fx[k].rate).toFixed(3),fx[k].date?`לפי ${dmy(fx[k].date)}`:''));
    if(D.cpi&&isFinite(D.cpi.change)){
      const [y,m]=D.cpi.month.split('-'); const HM=['ינואר','פברואר','מרץ','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'];
      f.appendChild(row(`מדד ${HM[+m-1]} ${y}`,(D.cpi.change>0?'+':'')+(+D.cpi.change).toFixed(1)+'%',D.cpi.yearly!=null?`ב־12 החודשים האחרונים: ${(+D.cpi.yearly).toFixed(1)}%`:'מדד המחירים לצרכן'));
    }
    const today=isoToday();
    let list=(D.deadlines||[]).filter(x=>x.date>=today);
    if(list.length<8){ const last=list.length?list[list.length-1].date:today; list=list.concat(statutory(last>today?last.slice(0,8)+'01':today.slice(0,8)+'01',8).filter(x=>x.date>=today&&!list.some(y=>y.date===x.date&&y.what===x.what)&&(!list.length||x.date>list[list.length-1].date))); }
    window.__mhUpcoming=list.slice(0,8);
    const ul=$('dlist'); ul.textContent='';
    list.slice(0,8).forEach(x=>{ const n=days(x.date); const li=document.createElement('li'); if(n===0) li.className='today'; else if(n<=3) li.className='soon';
      const a=document.createElement('div'); const w=document.createElement('div'); if(x.kind){ const k=document.createElement('i'); k.className='dk k-'+x.kind; k.setAttribute('aria-hidden','true'); w.appendChild(k); } const pp=String(x.what).split(' · '); w.appendChild(document.createTextNode(pp[0])); const d=document.createElement('div'); d.className='when'; d.textContent=(pp[1]?pp[1]+' · ':'')+dmy(x.date)+(x.est?' · לפי החוק':''); a.append(w,d);
      const b=document.createElement('span'); b.className='left'; b.textContent=inDays(n); li.append(a,b); ul.appendChild(li); });
    renderCal();
    window.__mhRatesAt=D.updated||null; window.__mhRates=D; try{ window.dispatchEvent(new Event('mh:mail')); window.dispatchEvent(new Event('mh:rates')); }catch(_){}
    if(D.updated){ const u=new Date(D.updated); if(!isNaN(u)) $('factsSrc').textContent=`מקורות: בנק ישראל, הלשכה המרכזית לסטטיסטיקה, רשות המסים · עודכן ${new Intl.DateTimeFormat('he-IL',{timeZone:TZ,day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'}).format(u)}`; }
  }
  const FALLBACK={"updated": "2026-11-18T10:00:00+02:00", "boi": {"rate": 3.25, "since": "2026-10-21", "next": "2026-11-23", "auto": false}, "fx": {"USD": null, "EUR": null}, "cpi": null, "deadlines": [{"date": "2026-11-23", "what": "דוח מע\"מ מפורט (874) · אוקטובר", "kind": "vat874"}, {"date": "2026-12-15", "what": "מקדמות מס הכנסה · נובמבר", "kind": "adv"}, {"date": "2026-12-15", "what": "מע\"מ תקופתי · נובמבר", "kind": "vat"}, {"date": "2026-12-15", "what": "ביטוח לאומי · נובמבר", "kind": "bl", "est": true}, {"date": "2026-12-16", "what": "ניכויים מס הכנסה · נובמבר", "kind": "wh"}, {"date": "2026-12-23", "what": "דוח מע\"מ מפורט (874) · נובמבר", "kind": "vat874"}, {"date": "2027-01-18", "what": "מקדמות מס הכנסה · דצמבר", "kind": "adv"}, {"date": "2027-01-18", "what": "מע\"מ תקופתי · דצמבר", "kind": "vat"}, {"date": "2027-01-18", "what": "ניכויים מס הכנסה · דצמבר", "kind": "wh"}, {"date": "2027-01-26", "what": "דוח מע\"מ מפורט (874) · דצמבר", "kind": "vat874"}]};
  async function load(){
    for(const u of ['https://raw.githubusercontent.com/fouadrhail/mahdek/main/data/rates.json','./data/rates.json']){
      try{ const r=await fetch(u,{cache:'no-store'}); if(r.ok){ const j=await r.json(); if(j&&j.boi){ DATA=j; render(j); return; } } }catch(_){}
    }
    if(!DATA){ DATA=FALLBACK; render(DATA); }
  }
  DATA=FALLBACK; tick(); render(DATA); requestAnimationFrame(frame); load(); setInterval(load,60*60*1000);
})();
