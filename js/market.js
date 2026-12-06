(function(){
  /* S&P 500 mini chart: TradingView's free embeddable widget, loaded after the page is ready. No data from Mahdek is sent to it. */
  const box=document.getElementById('mktBox'); if(!box) return;
  const dark=()=>{ const t=document.documentElement.getAttribute('data-theme'); return t==='dark'||(t!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches); };
  let timer=0, shown='';
  function fail(){ box.textContent=''; const p=document.createElement('p'); p.className='mkt-fail'; p.appendChild(document.createTextNode('הגרף לא נטען כרגע. '));
    const a=document.createElement('a'); a.href='https://www.tradingview.com/symbols/SPX/'; a.target='_blank'; a.rel='noopener'; a.textContent='פתיחה ב־TradingView'; p.appendChild(a); box.appendChild(p); }
  function load(){
    const theme=dark()?'dark':'light'; if(shown===theme) return; shown=theme;
    box.textContent=''; const wrap=document.createElement('div'); wrap.className='tradingview-widget-container';
    const w=document.createElement('div'); w.className='tradingview-widget-container__widget'; wrap.appendChild(w);
    const sc=document.createElement('script'); sc.async=true; sc.src='https://s3.tradingview.com/external-embedding/embed-widget-mini-symbol-overview.js';
    sc.text=JSON.stringify({symbol:'FOREXCOM:SPXUSD',width:'100%',height:130,locale:'he_IL',dateRange:'1D',colorTheme:theme,isTransparent:true,autosize:false,largeChartUrl:'',chartOnly:false,noTimeScale:false});
    sc.onerror=fail; wrap.appendChild(sc); box.appendChild(wrap);
    clearTimeout(timer); timer=setTimeout(()=>{ if(!box.querySelector('iframe')) fail(); },10000);
  }
  const start=()=>{ setTimeout(load,600); };
  if(document.readyState==='complete') start(); else window.addEventListener('load',start);
  try{ window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change',load); new MutationObserver(load).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']}); }catch(_){}
})();
