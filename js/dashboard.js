(function(){
  /* Dashboard: today's list (built by the manager from the team's work) + the team. Workers write agents/<id>.json to the private repo;
     the manager also writes agent/brief.json and the prep clerk days/<day>/actions.json. Until they have run, numbers come live from the other Mahdek screens. */
  const $=id=>document.getElementById(id);
  const el=(t,c,x)=>{ const e=document.createElement(t); if(c) e.className=c; if(x!=null) e.textContent=x; return e; };
  const TZ='Asia/Jerusalem', BK='mahdek.agent.brief.v1', AK='mahdek.agents.v1', BDK='mahdek.agent.board.v1', TDK='mahdek.today.done.v1';
  const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:TZ}).format(new Date());
  const dmy=iso=>{ const [y,m,d]=String(iso).slice(0,10).split('-'); return `${+d}.${+m}`+(y!==today().slice(0,4)?'.'+y:''); };
  const days=iso=>Math.round((Date.parse(iso+'T12:00:00Z')-Date.parse(today()+'T12:00:00Z'))/864e5);
  const fmt=(d,o)=>new Intl.DateTimeFormat('he-IL',{timeZone:TZ,...o}).format(d);

  const TEAM=[
    {id:'manager',name:'נועם',role:'מנהל המשרד',color:'#2c3a57',run:'07:48',go:null,g:'m'},
    {id:'mail',name:'מאיה',role:'אחראית המיילים',color:'#3f6fb5',run:'07:06',go:'mail',g:'f'},
    {id:'files',name:'איתי',role:'מעבדת זיהוי ועזרה בקבצים',color:'#c0576a',run:'07:40',go:'join',g:'m'},
    {id:'reports',name:'דנה',role:'דיווחים',color:'#3a9266',run:'07:34',go:null,g:'f'},
    {id:'payroll',name:'עומר',role:'חשב שכר',color:'#c58b1f',run:'07:44',go:null,g:'m'}];

  /* Pixel office: a worker with work sits at the desk with the laptop open (still); without work, walks around the office. */
  const OF=(function(){
    const W=400,H=240, off=document.createElement('canvas'); off.width=W; off.height=H; const g=off.getContext('2d');
    const R=(x,y,w,h,c)=>{ g.fillStyle=c; g.fillRect(x,y,w,h); };
    const OB=(x,y,w,h,fill,ol)=>{ R(x,y,w,h,ol); R(x+1,y+1,w-2,h-2,fill); };
    const sh=(hex,a)=>{ const n=parseInt(hex.slice(1),16); let r=n>>16,gg=n>>8&255,b=n&255; const f=v=>Math.max(0,Math.min(255,Math.round(a<0?v*(1+a):v+(255-v)*a))); return '#'+[f(r),f(gg),f(b)].map(v=>v.toString(16).padStart(2,'0')).join(''); };
    const OL='#2b2433';

    /* ---- character sprites (16 x 30) ---- */
    const HEAD={
      short:["....oooooooo....","...ohhhhhhhho...","..ohhhHHhhhhho..","..ohhhhhhhhhho..","..ohhsssssshho..","..ohssssssssho..","..ossessssesso..","..ossessssesso..","..osrssssssrso..","..ossssmmsssso..","...oSssssssSo...","....ooSssSoo...."],
      long:["....oooooooo....","...ohhhhhhhho...","..ohhhHHhhhhho..",".ohhhhhhhhhhhho.",".ohhhsssssshhho.",".ohhsssssssshho.",".ohssessssessho.",".ohssessssessho.",".ohsrssssssrsho.",".ohssssmmssssho.",".ohhoSssssSohho.",".ohho.oSSo.ohho."],
      bun:["....oooooooo....","...ohhhhhhhho...","..ohhhHHhhhhho..","..ohhhhhhhhhho..","..ohhsssssshho..","..ohssssssssho..","..ossessssesso..","..ossessssesso..","..osrssssssrso..","..ossssmmsssso..","...oSssssssSo...","....ooSssSoo...."],
      beard:["....oooooooo....","...ohhhhhhhho...","..ohhhHHhhhhho..","..ohhhhhhhhhho..","..ohhsssssshho..","..ohssssssssho..","..ossessssesso..","..ossessssesso..","..osssssssssso..","..ohhhhmmhhhho..","...ohhhhhhhho...","....ooSssSoo...."]};
    const BODY=["...occcwwccco...","..occccwwcccco..","..oCccccccccCo..","..oCccccccccCo..","..oCccccccccCo..","..oCccccccccCo..","..oCccccccccCo..","..osCccccccCso..","...oppppppppo...","...opppoopppo...","...opppoopppo...","...opppoopppo...","...oPPPooPPPo...","...obbboobbbo...","....ooo..ooo...."];
    const LOOK={
      manager:{hs:'short',hair:'#9aa0aa',skin:'#efc19d',shirt:'#2c3a57',pants:'#2f3442',glass:1,tie:'#c0463e'},
      mail:{hs:'long',hair:'#5a3524',skin:'#f3c9a6',shirt:'#3f6fb5',pants:'#3d4658'},
      files:{hs:'short',hair:'#2b2522',skin:'#c98e67',shirt:'#c0576a',pants:'#3a3f4b',glass:1},
      prep:{hs:'long',hair:'#d8a648',skin:'#f6d2b6',shirt:'#7a63b0',pants:'#3d4658'},
      reports:{hs:'bun',hair:'#8a4b2a',skin:'#e9b48e',shirt:'#3a9266',pants:'#3d4658'},
      payroll:{hs:'beard',hair:'#1f1a18',skin:'#a8714e',shirt:'#c58b1f',pants:'#3a3f4b'}};
    /* extra views: back, side, and walking legs */
    const BACKHEAD={
      short:["....oooooooo....","...ohhhhhhhho...","..ohhhHHhhhhho..","..ohhhhhhhhhho..","..ohhhhhhhhhho..","..ohhhhhhhhhho..","..ohhhhhhhhhho..","..ohhhhhhhhhho..","..oshhhhhhhhso..","..oshhhhhhhhso..","...oSssssssSo...","....ooSssSoo...."],
      long:["....oooooooo....","...ohhhhhhhho...","..ohhhHHhhhhho..",".ohhhhhhhhhhhho.",".ohhhhhhhhhhhho.",".ohhhhhhhhhhhho.",".ohhhhhhhhhhhho.",".ohhhhhhhhhhhho.",".ohhhhhhhhhhhho.",".ohhhhhhhhhhhho.",".ohhhhhhhhhhhho.",".ohhhhhhhhhhhho."]};
    BACKHEAD.bun=BACKHEAD.short; BACKHEAD.beard=BACKHEAD.short;
    const SIDEHEAD=["......oooooo....",".....ohhhhhho...","....ohhhHHhhho..","....ohhhhhhhho..","....osshhhhhho..","...osssshhhhho..","...oesssshhhho..","...oesssssshho..","...ossssssssho..","...omsssssssho..","....oSsssssSo...",".....ooSSoo....."];
    const SIDEBODY=[".....occcco.....","....occcccco....","....occCccco....","....occCccco....","....occCccco....","....occCccco....","....occCccco....","....occsccco....",".....oppppo....."];
    const SLEG=[[".....oppppo.....",".....oppppo.....",".....oppppo.....",".....oPPPPo.....","....obbbbbo.....",".....ooooo......"],
                ["....oppo.oppo...","...oppo...oppo..","...oppo...oppo..","...oPPo...oPPo..","..obbbo...obbbo.","..oooo.....ooo.."]];
    const FLEG=[null,["...obbbooPPPo...","...oooo.obbbo...",".........ooo...."],["...oPPPoobbbo...","...obbbo.oooo...","....ooo........."]];
    const cache={};
    function sprite(id,mode){
      if(mode===true) mode='seat'; if(mode===false) mode='d0';
      const k=id+mode; if(cache[k]) return cache[k];
      if(mode[0]==='r'){ const src=sprite(id,'l'+mode[1]), cv=document.createElement('canvas'); cv.width=16; cv.height=30; const x=cv.getContext('2d'); x.translate(16,0); x.scale(-1,1); x.drawImage(src,0,0); return cache[k]=cv; }
      const L=LOOK[id], rows=Array.from({length:30},()=>Array(16).fill('.'));
      const put=(r,str)=>{ [...str].forEach((ch,i)=>{ if(ch!=='.'&&r>=0&&r<30&&i<16) rows[r][i]=ch; }); };
      const view=mode==='seat'?'d':mode[0], fr=mode==='seat'?0:+mode[1];
      if(view==='l'){
        SIDEHEAD.forEach((s,i)=>put(3+i,s)); SIDEBODY.forEach((s,i)=>put(15+i,s)); SLEG[fr?1:0].forEach((s,i)=>put(24+i,s));
        if(L.hs==='long') for(let r=7;r<19;r++) put(r,"...........hhho.");
        if(L.hs==='bun'){ put(1,"..........ooo..."); put(2,".........ohhho.."); put(3,".........ohhho.."); }
        if(L.hs==='beard'){ put(12,"....hhhh........"); put(13,"....hhhhh......."); }
        if(L.glass){ put(9,"...g.gg........."); put(10,"...ggg.........."); }
      } else {
        (view==='u'?BACKHEAD[L.hs]:HEAD[L.hs]).forEach((s,i)=>put(3+i,s)); BODY.forEach((s,i)=>put(15+i,view==='u'?s.replace(/w/g,'c'):s));
        if(FLEG[fr]) FLEG[fr].forEach((s,i)=>{ for(let c=0;c<16;c++) rows[27+i][c]='.'; put(27+i,s); });
        if(L.hs==='bun'){ put(0,".....oooooo....."); put(1,"....ohhHhhho...."); put(2,"....ohhhhhho...."); }
        if(L.hs==='long'){ if(view==='u'){ for(let r=15;r<19;r++) put(r,".ohhhhhhhhhhhho."); put(19,"..oooooooooooo.."); } else { put(15,".ohh........hho."); put(16,".ohh........hho."); put(17,".ohh........hho."); put(18,"..oo........oo.."); } }
        if(L.glass&&view==='d'){ put(9,"....g.gggg.g...."); put(10,"....ggg..ggg...."); }
        if(L.tie&&view==='d'){ for(let r=16;r<21;r++) put(r,".......tt......."); put(15,"......wwww......"); }
      }
      const pal={o:OL,h:L.hair,H:sh(L.hair,.22),s:L.skin,S:sh(L.skin,-.12),e:OL,r:'#ee9f98',m:'#b3533f',c:L.shirt,C:sh(L.shirt,-.2),w:'#f4f4f6',t:L.tie||'#c0463e',p:L.pants,P:sh(L.pants,-.25),b:'#3b3440',g:'#5a5466'};
      const n=mode==='seat'?26:30, cv=document.createElement('canvas'); cv.width=16; cv.height=n; const x=cv.getContext('2d');
      for(let r=0;r<n;r++) for(let c=0;c<16;c++){ const ch=rows[r][c]; if(ch==='.'||!pal[ch]) continue; x.fillStyle=pal[ch]; x.fillRect(c,r,1,1); }
      return cache[k]=cv;
    }

    /* ---- layout ---- */
    const ROWA=106, ROWB=180;
    const SPOT={manager:{c:58,T:114},mail:{c:176,T:ROWA},files:{c:256,T:ROWA},prep:{c:336,T:ROWA},reports:{c:176,T:ROWB},payroll:{c:256,T:ROWB}};
    const TEAMP=['manager','mail','files','reports','payroll'];

    function plant(x,y,big){ const s=big?1:0;
      OB(x,y+10+s*4,12+s*2,10,'#c8794f','#7e4129'); R(x+1,y+11+s*4,10+s*2,2,'#d98d62');
      const L=[[x+5,y,3,12],[x+1,y+3,4,8],[x+8,y+2,4,9],[x+3,y-3+(big?-6:0),3,8+(big?6:0)],[x+9,y-1+(big?-4:0),3,6+(big?4:0)]];
      L.forEach(([a,b,w,h])=>OB(a,b,w,h,'#4f9a6a','#2f6b45')); R(x+6,y+1,1,8,'#6cbb86'); R(x+2,y+4,1,5,'#6cbb86'); }
    function windowBox(x,y,w,h){
      OB(x,y,w,h,'#fbfaf7','#b9ad99');
      const gx=x+3, gy=y+3, gw=w-6, gh=h-6;
      R(gx,gy,gw,gh,'#cfe8f7'); R(gx,gy+Math.round(gh*.45),gw,Math.round(gh*.55),'#bfe0f4');
      R(gx+6,gy+5,10,3,'#fff'); R(gx+8,gy+3,6,2,'#fff'); R(gx+gw-22,gy+8,12,3,'#fff');
      let bx=gx; const hs=[14,22,10,26,16,20,12,24,18]; let i=0;
      while(bx<gx+gw){ const bw=Math.min(9,gx+gw-bx), bh=hs[i++%hs.length]; R(bx,gy+gh-bh,bw,bh,i%2?'#a9c3d8':'#97b4cc'); for(let yy=gy+gh-bh+3;yy<gy+gh-2;yy+=4) for(let xx=bx+2;xx<bx+bw-1;xx+=3) R(xx,yy,1,2,'#e8f1f8'); bx+=bw+1; }
      R(x+Math.floor(w/2)-1,y+2,2,h-4,'#fbfaf7'); R(x+2,y+Math.floor(h/2)-1,w-4,2,'#fbfaf7');
      R(x-2,y+h,w+4,3,'#d8cdb9'); R(x-2,y+h+3,w+4,1,'#b9ad99');
    }
    function deskArt(c,T,big){
      const w=big?72:58, x=c-w/2;
      R(x+2,T+27,w-4,3,'rgba(70,45,20,.18)');
      OB(x,T,w,10,'#e6c69d',OL); R(x+1,T+1,w-2,2,'#f3dbb8');
      OB(x+1,T+9,w-2,18,'#c99e70',OL); R(x+2,T+10,w-4,1,'#b58a5d');
      OB(x+w-20,T+13,15,10,'#bf9264','#6e4f36'); R(x+w-15,T+17,5,2,'#ecd6b2');
      if(big){ OB(x+5,T+13,15,10,'#bf9264','#6e4f36'); R(x+10,T+17,5,2,'#ecd6b2'); }
    }
    function chair(c,T){ OB(c-11,T-17,22,19,'#4a5568',OL); R(c-10,T-16,20,2,'#5f6d83'); R(c-10,T-14,1,15,'#57647a'); }
    function laptop(c,T,open,color){
      if(open){ OB(c-11,T-8,22,10,'#d3d9e2',OL); R(c-10,T-7,20,1,'#e6eaf0'); OB(c-2,T-5,5,4,color,sh(color,-.35)); OB(c-11,T+1,22,4,'#9aa3b0',OL); }
      else { OB(c-11,T+1,22,4,'#c3cad5',OL); R(c-10,T+2,20,1,'#dfe4ea'); }
    }
    function hands(c,T,skin){ OB(c-8,T+2,5,4,skin,OL); OB(c+3,T+2,5,4,skin,OL); }
    function mug(x,y,col){ OB(x,y,6,6,col||'#fff',OL); R(x+6,y+2,2,1,OL); R(x+7,y+2,1,3,OL); R(x+6,y+4,2,1,OL); R(x+1,y+1,4,1,'#6b4f3a'); }
    function papers(x,y,n){ for(let i=0;i<(n||3);i++) OB(x+i,y-i*2,14,5,i%2?'#f4f6fa':'#fff','#8a93a3'); }
    function lamp(x,y){ OB(x+2,y+10,8,3,'#3b3f4b',OL); R(x+5,y+3,2,7,'#3b3f4b'); OB(x,y,10,5,'#e0b04a',OL); R(x+2,y+5,6,1,'rgba(255,230,150,.7)'); }

    const PROPS={
      manager:(c,T)=>{ mug(c+20,T-4); papers(c-30,T-1,2); lamp(c+26,T-12); },
      mail:(c,T)=>{ OB(c-27,T-6,15,7,'#d9e4f5','#5e7aa8'); R(c-25,T-4,11,2,'#fff'); OB(c-27,T-11,15,6,'#d9e4f5','#5e7aa8'); R(c-25,T-9,11,2,'#fff'); mug(c+17,T-5,'#e8eef9'); },
      files:(c,T)=>{ const cs=['#c0576a','#3f6fb5','#e0b04a','#3a9266']; cs.forEach((col,i)=>OB(c-28+i*4,T-14,4,15,col,OL)); papers(c+14,T-1,3); },
      prep:(c,T)=>{ OB(c-28,T-9,13,10,'#fff','#6b5a96'); for(let i=0;i<3;i++){ R(c-26,T-7+i*3,2,2,'#7a63b0'); R(c-23,T-7+i*3,6,1,'#b9b0d1'); } OB(c+14,T-10,15,11,'#e9ecf1','#6b7280'); R(c+16,T-8,11,2,'#5b6573'); R(c+17,T-11,9,2,'#fff'); },
      reports:(c,T)=>{ OB(c-28,T-14,14,15,'#fff','#6f8f7b'); R(c-27,T-13,12,4,'#d0574a'); for(let r=0;r<2;r++) for(let k=0;k<3;k++) R(c-26+k*4,T-7+r*3,2,2,(r===1&&k===1)?'#d0574a':'#9cc2aa'); mug(c+18,T-5,'#e6f3ea'); },
      payroll:(c,T)=>{ OB(c-27,T-10,12,11,'#5b6573',OL); R(c-25,T-8,8,3,'#cfe3d6'); for(let r=0;r<2;r++) for(let k=0;k<3;k++) R(c-25+k*3,T-4+r*2,2,1,'#d5d9e0'); OB(c+10,T-8,16,9,'#fff','#c58b1f'); R(c+11,T-7,14,3,'#c58b1f'); }
    };

    function bg(){
      /* floor */
      for(let y=60,k=0;y<H;y+=8,k++){ R(0,y,W,8,k%2?'#d6b088':'#dbb68e'); R(0,y,W,1,'#c69f75'); for(let x=((k*37)%48);x<W;x+=48) R(x,y,1,8,'#c9a279'); }
      /* back wall */
      R(0,0,W,60,'#f1ebe0'); R(0,0,W,3,'#e2d9ca'); R(0,38,W,20,'#e6dccb'); for(let x=8;x<W;x+=24) R(x,40,1,16,'#d8ccb8'); R(0,37,W,2,'#d2c5af'); R(0,56,W,4,'#a8957a'); R(0,60,W,2,'rgba(60,40,20,.15)');
      windowBox(146,6,72,30); windowBox(298,6,72,30);
      /* sign */
      OB(234,8,48,22,'#2c3a57',OL); OB(250,11,16,16,'#f4f4f6','#c8cdd6'); R(254,9,8,4,'#8a94a3'); R(253,16,10,1,'#3f6fb5'); R(253,19,10,1,'#c0576a'); R(253,22,7,1,'#3a9266');
      /* clock */
      OB(385,9,12,12,'#fff',OL); [[385,9],[396,9],[385,20],[396,20]].forEach(([a,b])=>R(a,b,1,1,'#f1ebe0')); R(390,11,1,5,OL); R(390,15,4,1,OL);
      /* manager room */
      R(0,60,124,110,'#c7d2c2'); for(let y=60;y<170;y+=8) for(let x=((y/8)%2)*8;x<124;x+=16) R(x,y,8,8,'#bfcbba');
      OB(14,92,92,58,'#a9bba9','#8ea290'); R(17,95,86,52,'#b3c4b2'); R(20,98,80,46,'#a9bba9');
      OB(6,8,40,44,'#a98059','#6e4f36'); for(let s=0;s<3;s++){ R(7,20+s*14,38,2,'#7a5a3e'); const cs=['#c0576a','#3f6fb5','#3a9266','#e0b04a','#7a63b0','#e8e3d6','#c0576a','#3f6fb5']; let bx=8; cs.forEach((col,i)=>{ const bw=3+(i+s)%2, bh=9+((i*3+s)%3); if(bx+bw<44){ OB(bx,20+s*14-bh,bw,bh,col,OL); } bx+=bw+1; }); }
      windowBox(56,8,40,26);
      plant(104,40,true);
      /* glass walls */
      const GL='rgba(176,212,238,.38)', POST='#6b7a90';
      R(124,58,3,112,POST); R(127,58,3,112,GL); R(0,168,82,3,POST); R(104,168,23,3,POST); R(0,171,82,2,GL); R(104,171,23,2,GL); R(82,166,1,8,POST); R(103,166,1,8,POST);
      for(let y=66;y<160;y+=22){ R(127,y,2,2,'rgba(255,255,255,.7)'); R(128,y+2,1,4,'rgba(255,255,255,.5)'); }
      /* lounge (below the manager room) */
      OB(8,190,104,44,'#8aa0c6','#6d82ab'); for(let i=0;i<6;i++) R(14+i*16,194,8,2,'#9db1d4');
      OB(18,200,62,9,'#4f7480',OL); OB(16,207,66,18,'#78a3b2',OL); R(18,208,62,2,'#8fb6c4'); R(48,209,1,14,'#5f8796'); OB(14,204,6,21,'#5f8796',OL); OB(78,204,6,21,'#5f8796',OL);
      OB(88,214,18,8,'#c99e70',OL); R(89,215,16,2,'#e6c69d'); mug(92,209,'#fff');
      plant(110,206,true);
      /* printer + water cooler station (row B, third slot) */
      g.save(); g.translate(0,12);
      OB(306,166,60,30,'#c99e70',OL); R(307,167,58,3,'#e6c69d'); OB(310,176,24,16,'#bf9264','#6e4f36'); OB(338,176,24,16,'#bf9264','#6e4f36'); R(320,183,5,2,'#ecd6b2'); R(348,183,5,2,'#ecd6b2');
      OB(312,146,34,21,'#e9ecf1','#6b7280'); R(313,147,32,5,'#5b6573'); OB(318,140,22,7,'#fff','#8a93a3'); R(316,158,26,2,'#c3cad5'); R(339,154,4,2,'#3a9266');
      OB(348,154,14,13,'#fff','#8a93a3'); R(350,152,10,3,'#fff');
      OB(378,170,14,32,'#e7ebf1','#7d8794'); OB(380,148,10,23,'#a7d6f2','#5e8fb0'); R(382,150,2,17,'#d4ecf9'); R(381,180,2,4,'#3f6fb5'); R(386,180,2,4,'#d0574a');
      g.restore();
      plant(384,92,true); plant(132,200,false);
      /* entrance mat */
      OB(150,226,36,10,'#8a6a5a','#5d4337');
    }

    /* ---- walking ---- */
    const NODE=[[136,80],[216,80],[296,80],[382,80],[136,148],[216,148],[296,148],[382,148],[136,226],[216,226],[296,226],[382,226],[136,186],[92,186],[40,188],[92,154],[30,154],[102,141],[216,133],[296,133],[376,133],[216,207],[336,226],[60,232]];
    const EDGE=[[0,1],[1,2],[2,3],[4,5],[5,6],[6,7],[8,9],[9,10],[10,22],[22,11],[0,4],[1,5],[2,6],[3,7],[4,12],[12,8],[5,21],[21,9],[6,10],[12,13],[13,14],[13,15],[15,16],[15,17],[18,5],[19,6],[20,7],[14,23],[8,23]];
    const ADJ=NODE.map(()=>[]); EDGE.forEach(([a,b])=>{ ADJ[a].push(b); ADJ[b].push(a); });
    const STAND={manager:17,mail:18,files:19,prep:20,reports:21};
    const SPOTS=[[0,'u'],[1,'u'],[2,'u'],[3,'u'],[11,'u'],[22,'u'],[14,'d'],[23,'d'],[5,'d'],[6,'d'],[13,'d'],[9,'d']];
    const MGR=[[16,'d'],[15,'d'],[17,'d'],[14,'d'],[0,'u']];
    function near(x,y){ let bi=0,bd=1e9; NODE.forEach(([a,b],i)=>{ const d=Math.abs(a-x)+Math.abs(b-y); if(d<bd){ bd=d; bi=i; } }); return bi; }
    function route(from,to){ const prev=Array(NODE.length).fill(-1), q=[from], seen=new Set([from]);
      while(q.length){ const n=q.shift(); if(n===to) break; ADJ[n].forEach(m=>{ if(!seen.has(m)){ seen.add(m); prev[m]=n; q.push(m); } }); }
      const p=[]; for(let n=to;n!==-1&&n!==from;n=prev[n]) p.unshift(n); return p.map(i=>NODE[i].slice()); }

    const cv=document.getElementById('ofCv'), labs=document.getElementById('ofLabs'), box=document.getElementById('ofScene');
    const RM=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
    const T0=Date.now();
    let base=null, cx2=null, onClick=null, info={}, work={}, S={}, running=false, last=0, lastDraw=0, vis=true;
    const taken=id=>Object.keys(S).filter(k=>k!==id).map(k=>S[k].goal);
    function pickGoal(id){ const L=id==='manager'?MGR:SPOTS, t=taken(id), free=L.filter(([n])=>!t.includes(n)&&n!==S[id].node); return free.length?free[Math.floor(Math.random()*free.length)]:L[0]; }
    function goTo(id,n,face){ const s=S[id]; s.path=route(near(s.x,s.y),n); s.goal=n; s.face=face||'d'; }
    function ensure(id,first){
      if(S[id]) return S[id];
      const n=first&&work[id]?STAND[id]:(id==='manager'?MGR:SPOTS)[(TEAMP.indexOf(id)*5)%(id==='manager'?MGR:SPOTS).length][0];
      S[id]={x:NODE[n][0],y:NODE[n][1],node:n,goal:n,dir:'d',face:'d',ph:0,path:[],wait:1+Math.random()*3,sit:false,go:false};
      return S[id];
    }
    function apply(id,first){
      const s=ensure(id,first), w=!!work[id];
      if(w&&!s.sit){ if(first||RM){ s.sit=true; s.path=[]; const n=STAND[id]; s.x=NODE[n][0]; s.y=NODE[n][1]; s.node=n; } else if(!s.go){ s.go=true; goTo(id,STAND[id],'d'); } }
      if(!w&&(s.sit||s.go)){ if(s.sit){ const n=STAND[id]; s.x=NODE[n][0]; s.y=NODE[n][1]; s.node=n; } s.sit=false; s.go=false; s.path=[]; s.wait=.8+Math.random()*1.5; s.goal=s.node; }
    }
    function step(id,dt){
      const s=S[id]; if(!s||s.sit) return;
      if(!s.path.length){
        s.dir=s.face||'d'; s.ph=0;
        if(s.go){ s.go=false; s.sit=true; return; }
        s.wait-=dt; if(s.wait<=0){ const [n,f]=pickGoal(id); goTo(id,n,f); s.wait=2.5+Math.random()*5; }
        return;
      }
      const [tx,ty]=s.path[0], dx=tx-s.x, dy=ty-s.y, d=Math.hypot(dx,dy), v=(s.go?46:20)*dt;
      if(d<=v){ s.x=tx; s.y=ty; s.path.shift(); s.node=near(tx,ty); }
      else { s.x+=dx/d*v; s.y+=dy/d*v; }
      s.dir=Math.abs(dx)>Math.abs(dy)?(dx<0?'l':'r'):(dy<0?'u':'d'); s.ph+=dt*7;
    }
    function walkerSprite(id,s){ const moving=s.path.length>0, f=moving?[1,0,2,0][Math.floor(s.ph)%4]:0;
      if(s.dir==='l'||s.dir==='r') return sprite(id,s.dir+(moving&&f!==0?1:0)); return sprite(id,s.dir+f); }

    function draw(){
      if(!base){ bg(); base=document.createElement('canvas'); base.width=W; base.height=H; base.getContext('2d').drawImage(off,0,0); }
      g.drawImage(base,0,0);
      const items=[];
      TEAMP.forEach(id=>{
        const {c,T}=SPOT[id], inf=info[id], soon=inf&&inf.soon, s=S[id], sit=!!(s&&s.sit)&&!soon, L=LOOK[id];
        items.push({y:T+27,f:()=>{
          if(sit) chair(c,T); else { OB(c-9,T-9,18,11,'#5d6b80',OL); R(c-8,T-8,16,2,'#7584a0'); }
          if(sit) g.drawImage(sprite(id,'seat'),c-8,T-27);
          deskArt(c,T,id==='manager'); laptop(c,T,sit,inf?inf.color:'#888'); if(sit) hands(c,T,L.skin); PROPS[id](c,T);
          if(soon){ OB(c-6,T-6,13,7,'#fff','#8a93a3'); R(c-5,T-5,11,2,inf?inf.color:'#c58b1f'); } }});
        if(s&&!sit&&!soon){ const x=Math.round(s.x), y=Math.round(s.y); items.push({y:y+.5,f:()=>{ R(x-6,y,12,2,'rgba(60,40,20,.22)'); g.drawImage(walkerSprite(id,s),x-8,y-28); }}); }
      });
      items.sort((a,b)=>a.y-b.y).forEach(o=>o.f());
      if(cx2){ cx2.imageSmoothingEnabled=false; cx2.clearRect(0,0,cv.width,cv.height); cx2.drawImage(off,0,0,cv.width,cv.height); }
      labs.childNodes.forEach(b=>{ const id=b.dataset.id, s=S[id], sp=SPOT[id]; const atDesk=!s||s.sit||(info[id]&&info[id].soon);
        const lx=atDesk?sp.c:Math.min(W-14,Math.max(14,s.x)), ly=atDesk?sp.T+30:Math.min(H-12,s.y+3);
        const L=(lx/W*100).toFixed(2)+'%', T=(ly/H*100).toFixed(2)+'%'; if(b._l!==L){ b.style.left=L; b._l=L; } if(b._t!==T){ b.style.top=T; b._t=T; } });
    }
    function frame(ts){ if(!running) return; requestAnimationFrame(frame); if(ts-lastDraw<33) return; const dt=Math.min(.1,(ts-(last||ts))/1000); last=ts; lastDraw=ts; TEAMP.forEach(id=>step(id,dt)); draw(); }
    function want(){ return !RM&&vis&&!document.hidden&&!document.getElementById('s-home').hidden&&TEAMP.some(id=>S[id]&&!S[id].sit&&!(info[id]&&info[id].soon)); }
    function ctl(){ const w=want(); if(w&&!running){ running=true; last=0; requestAnimationFrame(frame); } else if(!w&&running) running=false; }
    function size(){ const r=box.getBoundingClientRect(); if(!r.width) return; const dpr=window.devicePixelRatio||1; const sc=Math.min(8,Math.max(1,Math.ceil(r.width*dpr/W))); if(cv.width!==W*sc){ cv.width=W*sc; cv.height=H*sc; } cx2=cv.getContext('2d'); draw(); }
    function buildLabels(team){
      labs.textContent=''; team.forEach(t=>{ const b=document.createElement('button'); b.type='button'; b.className='of-lab'; b.dataset.id=t.id; b.style.setProperty('--c',t.color);
        b.innerHTML='<b></b><small></small>'; b.addEventListener('click',()=>{ if(onClick) onClick(t.id); }); labs.appendChild(b); });
    }
    function sync(team,workMap){
      if(labs.childNodes.length!==team.length) buildLabels(team);
      const first=!Object.keys(S).length;
      team.forEach(t=>{ info[t.id]=t; const w=!!workMap[t.id]&&!t.soon, ch=w!==work[t.id]; work[t.id]=w; if(!t.soon) apply(t.id,first||(ch&&Date.now()-T0<5000)); });
      labs.childNodes.forEach(b=>{ const t=team.find(x=>x.id===b.dataset.id); if(!t) return;
        b.firstChild.textContent=t.name; b.lastChild.textContent=t.soon?'בקרוב':work[t.id]?(t.g==='f'?'עובדת':'עובד'):(t.g==='f'?'פנויה':'פנוי'); b.title=t.name+' · '+t.role; });
      if(!cx2) size(); else draw(); ctl();
    }
    window.addEventListener('resize',size);
    if(window.ResizeObserver) new ResizeObserver(()=>size()).observe(box);
    if(window.IntersectionObserver) new IntersectionObserver(e=>{ vis=e[0].isIntersecting; ctl(); }).observe(box);
    document.addEventListener('visibilitychange',ctl); window.addEventListener('hashchange',()=>setTimeout(ctl,50));
    return {sync,size,click:f=>{ onClick=f; },state:S};
  })();

  let brief=null, agents={}, board=null, labRep=null;
  try{ brief=JSON.parse(localStorage.getItem(BK)||'null'); }catch(_){}
  try{ agents=JSON.parse(localStorage.getItem(AK)||'{}')||{}; }catch(_){ agents={}; }
  try{ board=JSON.parse(localStorage.getItem(BDK)||'null'); }catch(_){}
  window.__mhBrief=brief;
  let loading=false, lastLoad=0, openAg=null;
  const nameOf=id=>(TEAM.find(t=>t.id===id)||{name:id}).name;
  const ACTL={reply:'לענות','ask-client':'לבקש מהלקוח',print:'להדפסה',report:'לדוח',check:'לבדיקה',wait:'ממתין'};

  function hello(){
    const h=+fmt(new Date(),{hour:'numeric',hour12:false});
    $('hmHello').textContent=(h<12?'בוקר טוב':h<17?'צהריים טובים':h<21?'ערב טוב':'לילה טוב')+' פואד';
    $('hmDate').textContent=fmt(new Date(),{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  }

  async function load(force){
    const M=window.__mhMail; if(!M||!M.hasToken()||loading) return; if(!force&&Date.now()-lastLoad<120000) return;
    loading=true;
    try{
      const [b,bd,lb,lr,...rest]=await Promise.all([M.get('agent/brief.json',true).catch(()=>null),M.get('team/board.json',true).catch(()=>null),M.get('agents/lab.json',true).catch(()=>null),M.get('team/lab.json',true).catch(()=>null),...TEAM.map(t=>M.get(`agents/${t.id}.json`,true).catch(()=>null))]);
      lastLoad=Date.now();
      if(b&&b.kind==='agent-brief'){ brief=b; window.__mhBrief=b; try{ localStorage.setItem(BK,JSON.stringify(b)); }catch(_){} }
      if(lb&&lb.kind==='agent-status'){ agents.lab=lb; }
      if(lr&&lr.kind==='ocr-lab'){ labRep=lr; }
      if(bd&&bd.kind==='team-board'){ board=bd; try{ localStorage.setItem(BDK,JSON.stringify(bd)); }catch(_){} }
      TEAM.forEach((t,i)=>{ const a=rest[i]; if(a&&a.kind==='agent-status') agents[t.id]=a; });
      try{ localStorage.setItem(AK,JSON.stringify(agents)); }catch(_){}
    }catch(_){}
    loading=false; render();
  }

  /* live numbers from Mahdek itself */
  const openMails=()=>{ const M=window.__mhMail; return M&&M.hasToken()?M.mails().filter(m=>!M.isDone(m)):[]; };
  const needsAct=m=>m.act&&m.act.do&&m.act.do!=='none'&&m.act.do!=='wait';
  function live(id){
    const M=window.__mhMail, T=window.__mhTasks, conn=!!(M&&M.hasToken());
    if(id==='mail'){ if(!conn) return {sum:'תיבת הדואר עוד לא מחוברת במחשב הזה.',st:[]};
      const all=M.mails(), open=all.filter(m=>!M.isDone(m)), t=all.filter(m=>m.date===today()).length;
      return {sum:`${all.length} מיילים בתיבה, ${open.length} עוד לא טופלו.`,st:[['לא טופלו',open.length],['היום',t]]}; }
    if(id==='files'){ if(!conn) return {sum:'מחכה לקבצים מתיבת הדואר.',st:[]};
      const all=M.mails(); let n=0,bad=0,mails=0; all.forEach(m=>{ const f=(m.files||[]).filter(x=>x.path); if(f.length) mails++; n+=f.length; bad+=f.filter(x=>x.flag).length; });
      return {sum:`${n} קבצים מצורפים ב־${mails} מיילים.`,st:[['קבצים',n],['עם הערה',bad,bad>0]]}; }
    if(id==='prep'){ if(!conn) return {sum:'מחכה למיילים מהתיבה.',st:[]};
      const o=openMails().filter(needsAct), pr=o.filter(m=>m.act.print&&m.act.print.ready).length, dr=o.filter(m=>m.act.reply&&m.act.reply.body).length;
      return {sum:o.length?`${o.length} מיילים מחכים לפעולה, ${pr} מוכנים להדפסה, ${dr} עם טיוטת תשובה.`:'אין עוד פעולות מוכנות.',st:o.length?[['לפעולה',o.length],['להדפסה',pr],['טיוטות',dr]]:[]}; }
    if(id==='reports'){ const up=(window.__mhUpcoming||[]).filter(x=>x.date>=today());
      if(!up.length) return {sum:'אין מועדים קרובים ברשימה.',st:[]};
      const d=up[0].date, n=days(d), same=up.filter(x=>x.date===d).map(x=>String(x.what).split(' · ')[0]);
      const in30=up.filter(x=>days(x.date)<=30).length;
      return {sum:`המועד הקרוב: ${same.join(', ')} ב־${dmy(d)}.`,st:[['בעוד',n===0?'היום':n===1?'מחר':n+' ימים',n<=3],['ב־30 יום',in30]]}; }
    if(id==='manager'){ const st=[]; if(T){ const c=T.counts().day, tot=c.open+c.done; st.push(['משימות היום',tot?`${c.done}/${tot}`:'0']); if(c.post) st.push(['נדחו',c.post,true]); }
      const H=window.__mhHealth; if(H&&H.total) st.push(['מערכת',H.bad?`${H.bad} תקלות`:'תקינה',H.bad>0]);
      return {sum:brief&&brief.message?brief.message:'עוד אין דוח בוקר. הצוות מתחיל לעבוד בימים ראשון–חמישי ב־07:06.',st}; }
    return {sum:'',st:[]};
  }

  function statusOf(t){
    if(t.soon) return {cls:'',txt:'מצטרף בקרוב'};
    const a=t.id==='manager'?(agents.manager||(brief&&{at:brief.at,status:'ok'})):agents[t.id];
    if(!a||!a.at) return {cls:'',txt:`עוד לא עבד · ${t.run}`};
    const at=new Date(a.at), same=fmt(at,{year:'numeric',month:'2-digit',day:'2-digit'})===fmt(new Date(),{year:'numeric',month:'2-digit',day:'2-digit'});
    if(a.status==='error') return {cls:'err',txt:'נתקל בבעיה · '+fmt(at,{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'})};
    return {cls:same?'ok':'',txt:(same?'סיים היום ב־':'עבד לאחרונה ')+fmt(at,same?{hour:'2-digit',minute:'2-digit'}:{weekday:'short',hour:'2-digit',minute:'2-digit'})};
  }

  /* who is sitting: has work */
  function working(id){
    const M=window.__mhMail, T=window.__mhTasks, conn=!!(M&&M.hasToken()), open=openMails();
    if(id==='mail') return conn&&open.length>0;
    if(id==='files') return open.some(m=>(m.files||[]).some(f=>f.path));
    if(id==='prep') return open.some(needsAct)||(conn&&open.length>0&&!M.mails().some(m=>m.act));
    if(id==='reports'){ const up=(window.__mhUpcoming||[]).filter(x=>x.date>=today()); return !!up.length&&days(up[0].date)<=10; }
    if(id==='manager'){ const c=T&&T.counts?T.counts().day:null; return !!(c&&c.open>0)||todayItems().some(x=>!x.done); }
    return false;
  }
  function syncOffice(){
    const map={}; TEAM.forEach(t=>{ map[t.id]=working(t.id); });
    OF.sync(TEAM.map(t=>({id:t.id,name:t.name,role:t.role,color:t.color,soon:!!t.soon,g:t.g})),map);
  }

  /* today list */
  function tdDone(){ try{ return new Set(JSON.parse(localStorage.getItem(TDK)||'[]')); }catch(_){ return new Set(); } }
  function tdSet(k,on){ const s=tdDone(); on?s.add(k):s.delete(k); try{ localStorage.setItem(TDK,JSON.stringify([...s].slice(-300))); }catch(_){} }
  function todayItems(){
    const M=window.__mhMail, all=M?M.mails():[], byId=new Map(all.map(m=>[m.id,m]));
    let list=[];
    const fresh=brief&&brief.at&&fmt(new Date(brief.at),{year:'numeric',month:'2-digit',day:'2-digit'})===fmt(new Date(),{year:'numeric',month:'2-digit',day:'2-digit'});
    if(brief&&Array.isArray(brief.today)&&brief.today.length) list=brief.today.map(x=>({text:x.text||'',mail:x.mail||''}));
    else list=all.filter(m=>!M.isDone(m)&&needsAct(m)).sort((a,b)=>(a.act.rank||99)-(b.act.rank||99)).map(m=>({text:`${m.client||m.sender||''} – ${m.act.title||m.brief||m.subject}`,mail:m.id}));
    return list.slice(0,8).map(x=>{ const m=x.mail?byId.get(x.mail):null, key=m?null:today()+'|'+x.text, done=m?M.isDone(m):tdDone().has(key); return {...x,m,key,done,stale:!fresh&&brief&&brief.today&&brief.today.length>0}; });
  }
  function copyBtn(b,text,pre){ b.onclick=async()=>{ try{ await navigator.clipboard.writeText(text||''); b.textContent='הועתק ✓'; }catch(_){ const r=document.createRange(); r.selectNodeContents(pre); const sel=getSelection(); sel.removeAllRanges(); sel.addRange(r); b.textContent='סמנתי, אפשר להעתיק'; } setTimeout(()=>{ b.textContent='העתקת הנוסח'; },2500); }; }
  const openDr=new Set();
  function todayRender(){
    const ul=$('hmToday'), M=window.__mhMail; ul.textContent=''; const items=todayItems(); const none=!items.length;
    const nDone=items.filter(x=>x.done).length;
    $('hmTodayN').textContent=none?'':`${nDone} מתוך ${items.length}`;
    const e=$('hmTodayEmpty'); e.hidden=!none;
    if(none) e.textContent=M&&M.hasToken()?'אין עכשיו פעולות מוכנות. הרשימה נבנית בכל בוקר אחרי עבודת הצוות.':'כדי לראות כאן את הרשימה צריך לחבר את תיבת הדואר במסך "תיבת דואר".';
    items.forEach((x,i)=>{
      const li=el('li','td'+(x.done?' done':'')), ck=el('button','td-ck',x.done?'✓':''); ck.type='button'; ck.setAttribute('aria-label',x.done?'לבטל סימון':'סימון כטופל'); ck.setAttribute('aria-pressed',String(x.done));
      ck.onclick=()=>{ if(x.m) M.setDone(x.m,!x.done); else { tdSet(x.key,!x.done); } render(); };
      li.appendChild(ck);
      const b=el('div','td-b'); b.appendChild(el('div','td-t',x.text));
      const act=x.m&&x.m.act, meta=el('div','td-m');
      if(act&&ACTL[act.do]) meta.appendChild(el('span','tag',ACTL[act.do]));
      if(act&&act.steps&&act.steps.length) meta.appendChild(document.createTextNode(act.steps[0]));
      if(meta.childNodes.length) b.appendChild(meta);
      li.appendChild(b);
      const a=el('div','td-a');
      if(x.m){ const o=el('button','hm-link','פתיחה'); o.type='button'; o.onclick=()=>M.open(x.m.id); a.appendChild(o); }
      if(act&&act.print&&act.print.ready&&(x.m.files||[]).some(f=>f.path)){ const p=el('button','hm-link pri','הדפסה'); p.type='button'; p.title=act.print.note||'כל הקבצים של המייל בקובץ אחד'; p.onclick=()=>M.print(x.m.id); a.appendChild(p); }
      if(act&&act.reply&&act.reply.body){ const r=el('button','hm-link'+(openDr.has(x.m.id)?'':' pri'),openDr.has(x.m.id)?'הסתרת טיוטה':'טיוטת תשובה'); r.type='button'; r.onclick=()=>{ openDr.has(x.m.id)?openDr.delete(x.m.id):openDr.add(x.m.id); todayRender(); }; a.appendChild(r); }
      li.appendChild(a);
      if(act&&act.reply&&act.reply.body&&openDr.has(x.m.id)){ const d=el('div','td-dr'); d.appendChild(el('span','to',act.reply.to||'')); const pre=el('pre',null,act.reply.body); d.appendChild(pre); const c=el('button','hm-link','העתקת הנוסח'); c.type='button'; copyBtn(c,act.reply.body,pre); d.appendChild(c); li.appendChild(d); }
      ul.appendChild(li);
    });
    const msg=$('hmMsg'), txt=brief&&brief.message; msg.hidden=!txt; msg.textContent=txt||'';
  }

  /* strip + detail */
  function plan(){
    const strip=$('ofStrip');
    if(strip.children.length!==TEAM.length){ strip.textContent=''; TEAM.forEach(t=>{ const b=el('button','of-chip'); b.type='button'; b.dataset.ag=t.id; b.addEventListener('click',()=>{ openAg=openAg===t.id?null:t.id; render(); }); strip.appendChild(b); }); }
    TEAM.forEach((t,i)=>{ const b=strip.children[i], S=statusOf(t); b.className='of-chip'+(t.soon?' soon':'')+(openAg===t.id?' on':''); b.textContent='';
      const n=el('b'); n.appendChild(el('i',S.cls)); n.appendChild(document.createTextNode(t.name)); b.appendChild(n); b.appendChild(el('span',null,t.role)); b.appendChild(el('span',null,S.txt)); });
    detail(); syncOffice();
  }
  function detail(){
    const box=$('ofDetail'), t=TEAM.find(x=>x.id===openAg); box.hidden=!t; box.textContent=''; if(!t) return;
    const a=agents[t.id], L=live(t.id);
    box.appendChild(el('h3',null,`${t.name} · ${t.role}`));
    if(t.soon){ box.appendChild(el('p',null,'עומר יצטרף כשנבנה את מסך השכר: בדיקת שעות רגילות ונוספות, תלושים ותזכורות לשידור קבצי XML לקופות.')); return; }
    box.appendChild(el('p',null,(a&&a.summary&&t.id!=='manager')?a.summary:L.sum));
    const st=(a&&Array.isArray(a.stats)&&a.stats.length?a.stats.map(x=>[x.label,x.value,!!x.bad]):L.st);
    if(st.length){ const sb=el('div','of-st'); st.slice(0,4).forEach(([k,v,bad])=>{ const s=el('span',bad?'bad':''); s.appendChild(document.createTextNode(k+' ')); s.appendChild(el('b',null,String(v))); sb.appendChild(s); }); box.appendChild(sb); }
    const items=(a&&a.items)||[];
    if(items.length){ const ul=el('ul'), M=window.__mhMail; items.slice(0,8).forEach(x=>{ const li=el('li'); li.appendChild(el('span',null,x.text||''));
      if(x.mail&&M&&M.mails().some(m=>m.id===x.mail)){ const b=el('button','hm-link','למייל'); b.type='button'; b.onclick=()=>M.open(x.mail); li.appendChild(b); } else li.appendChild(el('i'));
      ul.appendChild(li); }); box.appendChild(ul); }
    else if(t.id!=='manager') box.appendChild(el('p','hm-hint',`עוד אין דוח מ${t.name}. הריצה הקבועה: ראשון–חמישי ב־${t.run}.`));
    if(a&&a.tip&&a.tip.text) box.appendChild(el('p','hm-hint','💡 '+a.tip.text+(a.tip.source?' ('+a.tip.source+')':'')));
    const lab=agents.lab; if(t.id==='files'){ const lp=el('p','hm-hint'); lp.textContent=lab&&lab.summary?'🔬 מעבדת זיהוי ('+fmt(new Date(lab.at),{day:'numeric',month:'numeric'})+'): '+lab.summary:'🔬 מעבדת זיהוי: איתי בודק כמה טוב מהדק מזהה מסמכים ומחפש שיפורים. כדי לבדוק מסמכים משלך, פותחים את מסך "מעבדה".'; box.appendChild(lp);
      const rec=(labRep&&Array.isArray(labRep.recent))?labRep.recent:[];
      if(rec.length){ const sets=[...new Set(rec.map(x=>x.set))].slice(0,2); sets.forEach(sn=>{ const rows=rec.filter(x=>x.set===sn), ok=rows.filter(x=>x.ok).length; const d=el('details','lab-set'); d.appendChild(el('summary',null,`המסמכים מ־${String(sn).replace('set-','').split('-').reverse().join('.')}: מהדק זיהה ${ok} מתוך ${rows.length}`));
        const ul=el('ul'); rows.forEach(x=>{ const li=el('li'); const s=el('span'); s.appendChild(el('b',null,(x.ok?'✓ ':'✗ ')+(x.file||''))); s.appendChild(el('small',null,`נכון: ${x.truth||''} · מהדק: ${x.mahdek||'–'}`+(x.book&&x.book!==x.mahdek?` · עם ספר הספקים: ${x.book}`:'')+(x.why?` · ${x.why}`:''))); li.appendChild(s); li.appendChild(el('i')); ul.appendChild(li); }); d.appendChild(ul); box.appendChild(d); }); } }
    const mine=((board&&board.items)||[]).filter(x=>x.to===t.id&&x.status!=='done');
    if(mine.length){ box.appendChild(el('p','hm-hint','ממתין לו מהצוות:')); const ul=el('ul'); mine.slice(0,5).forEach(x=>{ const li=el('li'); li.appendChild(el('span',null,`${nameOf(x.from)}: ${x.title}`)); li.appendChild(el('i')); ul.appendChild(li); }); box.appendChild(ul); }
    const acts=el('div','of-acts');
    if(t.go){ const b=el('button','hm-link',t.id==='files'?'למסך ההידוק':'לתיבת הדואר'); b.type='button'; b.onclick=()=>{ location.hash=t.go; }; acts.appendChild(b); }
    if(t.id==='reports'){ const b=el('button','hm-link','ליומן המועדים'); b.type='button'; b.onclick=()=>{ const c=$('calBtn'); if(c) c.click(); }; acts.appendChild(b); }
    if(acts.childNodes.length) box.appendChild(acts);
  }

  function surprise(){
    const s=brief&&brief.surprise, w=brief&&brief.weekly, box=$('hmSurBox'); const ok=!!(s&&s.title)||!!(w&&w.lines&&w.lines.length);
    box.hidden=!ok; if(!ok) return;
    $('surT').textContent=((s&&s.emoji)||'📋')+' '+(s&&s.title?'הפתעת היום: '+s.title:(w&&w.title)||''); $('surP').textContent=(s&&s.text)||'';
    const act=$('surAct'); act.textContent=''; const M=window.__mhMail;
    if(s&&s.mail&&M&&M.mails().some(m=>m.id===s.mail)){ const b=el('button','hm-link','למייל'); b.type='button'; b.style.marginTop='8px'; b.onclick=()=>M.open(s.mail); act.appendChild(b); }
    const wk=$('surWk'); wk.textContent=''; wk.hidden=!(w&&w.lines&&w.lines.length);
    if(w&&w.lines){ const h=el('li',null,'📌 '+(w.title||'סיכום השבוע')); h.style.fontWeight='600'; wk.appendChild(h); w.lines.slice(0,5).forEach(x=>wk.appendChild(el('li',null,x))); }
  }
  function boardRender(){
    const ul=$('hmBo'); ul.textContent=''; const list=((board&&board.items)||[]).slice().sort((a,b)=>(a.status==='done')-(b.status==='done')||String(b.day).localeCompare(String(a.day)));
    $('hmBoBox').hidden=!list.length; $('hmBoN').textContent=list.filter(x=>x.status!=='done').length||'';
    list.slice(0,8).forEach(x=>{ const li=el('li',x.status==='done'?'done':''); li.appendChild(el('i')); const d=el('div',null,x.title||''); d.appendChild(el('small',null,`${nameOf(x.from)} ביקש/ה מ${nameOf(x.to)}`+(x.status==='done'&&x.result?' · '+x.result:'')));
      li.appendChild(d); ul.appendChild(li); });
  }

  function health(){
    const ul=$('hmHealth'); ul.textContent=''; const items=[]; const M=window.__mhMail;
    const ra=window.__mhRatesAt?new Date(window.__mhRatesAt):null;
    if(ra&&!isNaN(ra)){ const h=(Date.now()-ra)/36e5; items.push({ok:h<30?1:0,name:'ריבית ושערים',detail:'עודכנו '+fmt(ra,{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'})}); }
    if(M&&M.hasToken()){ const ls=M.lastSync(); items.push({ok:ls?1:-1,name:'תיבת הדואר',detail:ls?'סונכרנה '+fmt(new Date(ls),{hour:'2-digit',minute:'2-digit'}):'עוד לא סונכרנה בפתיחה הזו'}); }
    else items.push({ok:-1,name:'תיבת הדואר',detail:'לא מחוברת במחשב הזה'});
    TEAM.filter(t=>!t.soon).forEach(t=>{ const a=t.id==='manager'?(agents.manager||(brief&&{at:brief.at})):agents[t.id]; if(!a||!a.at) return;
      const h=(Date.now()-Date.parse(a.at))/36e5, wd=new Date().getDay(), fresh=h<26||wd===5||wd===6||(wd===0&&h<74);
      items.push({ok:a.status==='error'?0:fresh?1:0,name:`הריצה של ${t.name}`,detail:'אחרונה '+fmt(new Date(a.at),{weekday:'short',hour:'2-digit',minute:'2-digit'})}); });
    (brief&&brief.health||[]).forEach(x=>items.push({ok:x.ok?1:0,name:x.name,detail:x.detail}));
    const bad=items.filter(x=>x.ok===0).length; window.__mhHealth={bad,total:items.length};
    const n=$('hmHeN'); n.textContent=bad?`${bad} תקלות`:'הכול תקין'; n.className=bad?'bad':'';
    items.forEach(x=>{ const li=el('li',x.ok===1?'ok':x.ok===0?'bad':'na'); li.appendChild(el('i',null,x.ok===1?'✓':x.ok===0?'!':'–')); const d=el('div',null,x.name); if(x.detail) d.appendChild(el('small',null,x.detail)); li.appendChild(d); ul.appendChild(li); });
  }

  function sugs(){
    const ul=$('hmSug'); ul.textContent=''; const Tk=window.__mhTasks;
    const list=[...((brief&&brief.tasks)||[])]; TEAM.slice(1).forEach(t=>{ const a=agents[t.id]; if(a&&Array.isArray(a.tasks)) a.tasks.forEach(x=>{ if(!list.some(y=>y.title===x.title)) list.push({...x,by:t.name}); }); });
    $('hmSugBox').hidden=!list.length; $('hmSugN').textContent=list.length||'';
    list.slice(0,10).forEach(x=>{ const li=el('li'), t=el('div','t',x.title||''); const meta=[x.client,x.by&&('מ'+x.by)].filter(Boolean).join(' · '); if(meta) t.appendChild(el('span','c',meta)); li.appendChild(t);
      const has=Tk&&Tk.has(x.title); const b=el('button','hm-add',has?'נוסף ✓':'הוספה'); b.type='button'; b.disabled=!!has||!Tk;
      b.onclick=()=>{ if(!Tk) return; Tk.add({title:x.title,client:x.client||'',scope:x.scope||'day',due:x.due||today(),prio:x.prio||0,note:x.note||''}); b.textContent='נוסף ✓'; b.disabled=true; };
      li.appendChild(b); ul.appendChild(li); });
  }

  function drafts(){
    const box=$('hmDrafts'); box.textContent=''; const list=[...((brief&&brief.drafts)||[])]; TEAM.forEach(t=>{ const ag=agents[t.id]; if(ag&&Array.isArray(ag.drafts)) ag.drafts.forEach(x=>{ if(!list.some(y=>y.subject===x.subject&&y.to===x.to)) list.push(x); }); });
    $('hmDrBox').hidden=!list.length; $('hmDrN').textContent=list.length||'';
    list.forEach(x=>{ const d=el('details','hm-dr'), s=el('summary',null,x.subject||'טיוטה'); s.appendChild(el('small',null,x.to||'')); d.appendChild(s);
      const pre=el('pre',null,x.body||''); d.appendChild(pre);
      const b=el('button','hm-link','העתקת הנוסח'); b.type='button'; copyBtn(b,x.body,pre);
      d.appendChild(b); box.appendChild(d); });
  }

  function render(){ hello(); health(); surprise(); plan(); boardRender(); sugs(); drafts(); }
  window.addEventListener('mh:mail',()=>{ render(); load(false); });
  window.addEventListener('mh:tasks',()=>render());
  window.addEventListener('hashchange',()=>{ if(!location.hash||location.hash==='#home'){ render(); load(false); } });
  OF.click(id=>{ openAg=openAg===id?null:id; render(); if(openAg){ const d=$('ofDetail'); if(d&&d.scrollIntoView) d.scrollIntoView({block:'nearest',behavior:'smooth'}); } });
  render(); setTimeout(()=>{ render(); load(true); },1200);
  setInterval(()=>{ if(!document.hidden&&!$('s-home').hidden){ render(); load(false); } },60000);
})();
