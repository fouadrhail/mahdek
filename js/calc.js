(function(){
  /* Side column calculator: CPI linkage (known index), simple interest at the Bank of Israel / prime rate in effect on each day
     (data/rates.json boiHistory) or at any rate, and linkage plus interest together.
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
  /* the Bank of Israel rate over time: the saved history, plus today's rate if it changed after the history ends */
  function boiHist(D){
    const h=Array.isArray(D.boiHistory)?D.boiHistory.slice():[];
    const now=D.boi&&isFinite(D.boi.rate)?{from:D.boi.since||'',rate:+D.boi.rate}:null;
    if(h.length&&now&&now.from>h[h.length-1].from&&now.rate!==h[h.length-1].rate) h.push(now);
    return h;
  }
  function cpiErr(r){
    if(r.error==='nodata') return 'נתוני המדד עוד לא נטענו. הם מתעדכנים בריצה היומית של הנתונים.';
    if(r.error==='early') return 'יש נתוני מדד רק מ־'+mname(r.first)+'.';
    if(r.error==='late') return 'המדד הידוע בתאריך ההתחלה עוד לא פורסם.';
    return 'חסר מדד לאחד החודשים.';
  }
  const pct=v=>ltr((v>0?'+':'')+v.toFixed(2)+'%');
  function calc(){
    const kind=$('calcKind').value; $('calcRateL').hidden=kind!=='other'&&kind!=='cpiint';
    const amt=num($('calcAmt').value), from=$('calcFrom').value, to=$('calcTo').value||today();
    if(amt==null||!from){ out.textContent=''; return; }
    if(from>to) return say([['תאריך ההתחלה אחרי תאריך הסיום.','bad']]);
    const D=window.__mhRates||{};
    const linked=kind.startsWith('cpi'), hasRate=kind!=='cpi';
    const auto=kind==='prime'||kind==='boi'||kind==='cpiprime'||kind==='cpiboi', add=(kind==='prime'||kind==='cpiprime')?1.5:0;
    const rateName=add?'פריים':'בנק ישראל';
    let typed=null;
    if(kind==='other'||kind==='cpiint'){ typed=num($('calcRate').value); if(typed==null) return say([['מקלידים את הריבית השנתית.','bad']]); }
    /* automatic rates: the real rate on every day of the period; with no history yet, today's rate for the whole period */
    let H=auto?boiHist(D):null, flat=null;
    if(auto&&(!H.length||from<H[0].from)){
      const boi=D.boi&&isFinite(D.boi.rate)?+D.boi.rate:null;
      if(boi==null) return say([['ריבית בנק ישראל עוד לא נטענה.','bad']]);
      flat=boi+add; H=null;
    }
    let r;
    if(linked){
      r=!hasRate?C.linkage(D.cpiIndex,amt,from,to):H?C.linkedInterestHistory(D.cpiIndex,amt,H,add,from,to):C.linkedInterest(D.cpiIndex,amt,typed!=null?typed:flat,from,to);
      if(r.error) return say([[cpiErr(r),'bad']]);
    } else {
      r=H?C.interestHistory(amt,H,add,from,to):C.interest(amt,typed!=null?typed:flat,from,to);
      if(r.error) return say([['אין נתוני ריבית לתקופה הזו.','bad']]);
    }
    const known=linked?'מדד ידוע: '+mname(r.fromMonth)+' ('+idx(r.fromIndex)+') ← '+mname(r.toMonth)+' ('+idx(r.toIndex)+')'+(r.capped?', המדד האחרון שפורסם':''):null;
    if(!hasRate) return say([[ils(r.result),'big'],['הפרשי הצמדה: '+ils(r.diff)+' ('+pct(r.pct)+')'],[known]]);
    const rateLine=H?'ריבית '+rateName+' לפי הריבית שהייתה בכל יום · '+r.changes+' תקופות ריבית · ממוצע '+ltr(r.avgRate.toFixed(2)+'%')+' לשנה'
      :ltr((typed!=null?typed:flat).toFixed(2)+'%')+' לשנה'+(auto?' (ריבית '+rateName+' של היום לכל התקופה, היסטוריית הריבית עוד לא נטענה)':'');
    const intAmt=linked?r.interest:r.diff;
    const lines=[[ils(r.result),'big']];
    if(linked) lines.push(['הפרשי הצמדה: '+ils(r.linkDiff)+' ('+pct(r.pct)+') ← '+ils(r.linked)]);
    lines.push(['ריבית: '+ils(intAmt)+' · '+r.days+' ימים'+(linked?' · על הסכום המוצמד':'')],[rateLine]);
    if(linked) lines.push(['סה"כ תוספת: '+ils(r.diff)],[known]);
    lines.push(['ריבית פשוטה. זה לא החישוב של "הפרשי הצמדה וריבית כחוק".']);
    say(lines);
  }
  ['calcAmt','calcFrom','calcTo','calcRate'].forEach(id=>$(id).addEventListener('input',calc));
  $('calcKind').addEventListener('change',calc);
  window.addEventListener('mh:rates',calc);
  $('calcTo').placeholder=today();
})();
