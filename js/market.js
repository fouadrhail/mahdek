(function(){
  /* S&P 500 mini chart: TradingView's free embeddable widget, loaded after the page is ready. No data from Mahdek is sent to it.
     Its script runs in market.html inside a sandboxed iframe (no allow-same-origin), so it cannot read this page's storage. */
  const box=document.getElementById('mktBox'); if(!box) return;
  const dark=()=>{ const t=document.documentElement.getAttribute('data-theme'); return t==='dark'||(t!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches); };
  let timer=0, shown='', frame=null;
  function fail(){ box.textContent=''; frame=null; const p=document.createElement('p'); p.className='mkt-fail'; p.appendChild(document.createTextNode('הגרף לא נטען כרגע. '));
    const a=document.createElement('a'); a.href='https://www.tradingview.com/symbols/SPX/'; a.target='_blank'; a.rel='noopener'; a.textContent='פתיחה ב־TradingView'; p.appendChild(a); box.appendChild(p); }
  function load(){
    const theme=dark()?'dark':'light'; if(shown===theme) return; shown=theme;
    box.textContent=''; const f=document.createElement('iframe');
    f.src='market.html?theme='+theme; f.title='S&P 500'; f.loading='lazy';
    f.setAttribute('sandbox','allow-scripts allow-popups allow-popups-to-escape-sandbox');
    f.setAttribute('referrerpolicy','no-referrer');
    f.style.cssText='border:0;width:100%;height:136px;display:block;background:transparent'; f.setAttribute('allowtransparency','true');
    frame=f; box.appendChild(f);
    clearTimeout(timer); timer=setTimeout(()=>{ if(frame===f) fail(); },12000);
  }
  window.addEventListener('message',e=>{ if(!frame||e.source!==frame.contentWindow||!e.data||!e.data.mahdekMarket) return;
    if(e.data.mahdekMarket==='ok'){ clearTimeout(timer); frame=null; } else { clearTimeout(timer); fail(); } });
  const start=()=>{ setTimeout(load,600); };
  if(document.readyState==='complete') start(); else window.addEventListener('load',start);
  try{ window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change',load); new MutationObserver(load).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']}); }catch(_){}
})();
