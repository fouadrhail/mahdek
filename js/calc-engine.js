/* Mahdek calculator engine (pure functions, no DOM): CPI linkage and simple interest.
   CPI: data/rates.json cpiIndex = {base, months:[{month:'YYYY-MM', value}]}, every month chained into the same base.
   The index for a month is published on the 15th of the next month, so the "known index" on a day is
   the last month published by then. */
var MhCalc=(function(){
  const r2=n=>Math.round(n*100)/100;
  const ym=(y,m)=>{ while(m<1){m+=12;y--;} while(m>12){m-=12;y++;} return y+'-'+String(m).padStart(2,'0'); };
  /* the month whose index was the latest published on this day (YYYY-MM-DD) */
  function knownMonth(iso){ const y=+iso.slice(0,4), m=+iso.slice(5,7), d=+iso.slice(8,10); return d>=15?ym(y,m-1):ym(y,m-2); }
  function indexOf(cpi,month){ const x=cpi&&cpi.months&&cpi.months.find(o=>o.month===month); return x?x.value:null; }
  /* amount linked from the known index on `from` to the known index on `to` (or the latest published, if `to` is later) */
  function linkage(cpi,amount,from,to){
    if(!cpi||!cpi.months||!cpi.months.length) return {error:'nodata'};
    const last=cpi.months[cpi.months.length-1].month, first=cpi.months[0].month;
    const mFrom=knownMonth(from); let mTo=knownMonth(to), capped=false;
    if(mTo>last){ mTo=last; capped=true; }
    if(mFrom<first) return {error:'early',first};
    if(mFrom>last) return {error:'late',last};
    const a=indexOf(cpi,mFrom), b=indexOf(cpi,mTo);
    if(a==null||b==null) return {error:'gap'};
    const result=r2(amount*b/a);
    return {result,diff:r2(result-amount),pct:Math.round((b/a-1)*10000)/100,fromMonth:mFrom,toMonth:mTo,fromIndex:a,toIndex:b,capped};
  }
  /* simple interest at a yearly rate (percent), counted by days / 365 */
  function interest(amount,ratePct,from,to){
    const days=Math.round((Date.parse(to+'T00:00:00Z')-Date.parse(from+'T00:00:00Z'))/864e5);
    if(!(days>=0)) return {error:'order'};
    const diff=r2(amount*ratePct/100*days/365);
    return {result:r2(amount+diff),diff,days};
  }
  /* CPI linkage plus a yearly interest rate: first link the amount, then simple interest (days / 365) on the linked amount */
  function linkedInterest(cpi,amount,ratePct,from,to){
    const l=linkage(cpi,amount,from,to); if(l.error) return l;
    const i=interest(l.result,ratePct,from,to); if(i.error) return i;
    return {...l,linked:l.result,linkDiff:l.diff,interest:i.diff,days:i.days,result:i.result,diff:r2(i.result-amount)};
  }
  return {knownMonth,indexOf,linkage,interest,linkedInterest};
})();
window.MhCalc=MhCalc;
