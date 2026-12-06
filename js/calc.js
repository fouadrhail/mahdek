(function(){
  /* Side column calculator: CPI linkage (known index) and simple interest at the Bank of Israel / prime / any rate.
     Figures come from data/rates.json (window.__mhRates, set by the side column). */
  const C=window.MhCalc, $=id=>document.getElementById(id); if(!C||!$('calcF')) return;
  const HM=['ינואר','פברואר','מרץ','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'];
  const mname=m=>HM[+m.slice(5,7)-1]+' '+m.slice(0,4);
  /* numbers kept left-to-right inside the Hebrew line (LRI … PDI), so "+0.76%" and "₪76.19" are not turned around */
  const ltr=t=>'\u2066'+t+'\u2069';
  const ils=v=>ltr('₪'+v.toLocaleString('he-IL',{minimumFractionDigits:2,maximumFractionDigits:2}));
  const idx=v=>ltr(v.toLocaleString('he-IL',{minimumFractionDigits:1,maximumFractionDigits:3}));
  const dmy=iso=>{ const [y,m,d]=iso.split('-'); return `${+d}.${+m}.${y}`; };
  const num=s=>{ const v=parseFloat(String(s||'').replace(/[,₪\s]/g,'')); return isFinite(v)?v:null; };
  const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const out=$('calcOut');
  function say(parts){ out.textContent=''; parts.forEach(([t,cls])=>{ const e=document.createElement(cls==='big'?'b':'span'); if(cls) e.className=cls; e.textContent=t; out.appendChild(e); if(cls!=='big') out.appendChild(document.createElement('br')); }); }
  function calc(){
    const kind=$('calcKind').value; $('calcRateL').hidden=kind!=='other'&&kind!=='cpiint';
    const amt=num($('calcAmt').value), from=$('calcFrom').value, to=$('calcTo').value||today();
    if(amt==null||!from){ out.textContent=''; return; }
    if(from>to) return say([['תאריך ההתחלה אחרי תאריך הסיום.','bad']]);
    const D=window.__mhRates||{};
    if(kind==='cpi'||kind==='cpiint'){
      const rt=kind==='cpiint'?num($('calcRate').value):0;
      if(rt==null) return say([['מקלידים את הריבית השנתית.','bad']]);
      const r=kind==='cpiint'?C.linkedInterest(D.cpiIndex,amt,rt,from,to):C.linkage(D.cpiIndex,amt,from,to);
      if(r.error==='nodata') return say([['נתוני המדד עוד לא נטענו. הם מתעדכנים בריצה היומית של הנתונים.','bad']]);
      if(r.error==='early') return say([['יש נתוני מדד רק מ־'+mname(r.first)+'.','bad']]);
      if(r.error==='late') return say([['המדד הידוע בתאריך ההתחלה עוד לא פורסם.','bad']]);
      if(r.error) return say([['חסר מדד לאחד החודשים.','bad']]);
      const known='מדד ידוע: '+mname(r.fromMonth)+' ('+idx(r.fromIndex)+') ← '+mname(r.toMonth)+' ('+idx(r.toIndex)+')'+(r.capped?', המדד האחרון שפורסם':'');
      if(kind==='cpiint') return say([[ils(r.result),'big'],['הפרשי הצמדה: '+ils(r.linkDiff)+' ('+ltr((r.pct>0?'+':'')+r.pct.toFixed(2)+'%')+') ← '+ils(r.linked)],
        ['ריבית: '+ils(r.interest)+' · '+r.days+' ימים · '+ltr(rt.toFixed(2)+'%')+' לשנה על הסכום המוצמד'],
        ['סה"כ תוספת: '+ils(r.diff)],[known],['ריבית פשוטה על הסכום המוצמד. זה לא החישוב של "הפרשי הצמדה וריבית כחוק".']]);
      return say([[ils(r.result),'big'],['הפרשי הצמדה: '+ils(r.diff)+' ('+ltr((r.pct>0?'+':'')+r.pct.toFixed(2)+'%')+')'],
        ['מדד ידוע: '+mname(r.fromMonth)+' ('+idx(r.fromIndex)+') ← '+mname(r.toMonth)+' ('+idx(r.toIndex)+')'+(r.capped?', המדד האחרון שפורסם':'')]]);
    }
    const boi=D.boi&&isFinite(D.boi.rate)?+D.boi.rate:null;
    const rate=kind==='boi'?boi:kind==='prime'?(boi==null?null:boi+1.5):num($('calcRate').value);
    if(rate==null) return say([[kind==='other'?'מקלידים את הריבית השנתית.':'ריבית בנק ישראל עוד לא נטענה.','bad']]);
    const r=C.interest(amt,rate,from,to);
    say([[ils(r.result),'big'],['ריבית: '+ils(r.diff)+' · '+r.days+' ימים · '+ltr(rate.toFixed(2)+'%')+' לשנה'],
      [kind==='other'?'ריבית פשוטה עד '+dmy(to)+'.':'ריבית פשוטה לפי הריבית של היום לכל התקופה, בלי שינויי ריבית בדרך.']]);
  }
  ['calcAmt','calcFrom','calcTo','calcRate'].forEach(id=>$(id).addEventListener('input',calc));
  $('calcKind').addEventListener('change',calc);
  window.addEventListener('mh:rates',calc);
  $('calcTo').placeholder=today();
})();
