(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const {race,sample,auto} = window.lagGame;
  const buttons = [...document.querySelectorAll('[data-s]')];
  const DURATION = 20000, LAG = 1000;
  let live = false, autoPlay = false, active = false, ended = false, stop;
  let quotes = [], lastQuote = null, book = race(), started, id, elapsed = 0, index = 0, closed = false, count = -1;
  let latest = 0, message = '', frameTime = -1e5;
  const money = n => (n <= -.005 ? '−' : n >= .005 ? '+' : '') + '$' + Math.abs(n).toFixed(2);
  const side = n => n === 1 ? 'LONG' : n === -1 ? 'SHORT' : 'FLAT';
  function add(ms,price) {
    quotes.push({ms,price});
    if (quotes.length > 1900) quotes.shift();
    latest = price;
  }
  function isFresh(){
    return lastQuote && Date.now() - lastQuote.published < 5000 && performance.now() - lastQuote.arrived < 3000;
  }
  function status(){
    const ok = live && isFresh();
    $('badge').classList.toggle('live',Boolean(ok));
    $('badge').textContent = live ? ok ? 'LIVE · ER' : 'CONNECTING' : 'SIMULATED';
    $('source').textContent = live ? ok ? 'Pyth Lazer · ' + lastQuote.endpoint + ' · Slot ' + lastQuote.slot :
      (message || 'Reconnecting') + ' · Only fresh MagicBlock quotes are used.' :
      (autoPlay ? 'Walkthrough' : 'Practice') + ' · Synthetic SOL/USD prices';
    $('start').disabled = live && !ok;
    $('start').textContent = live ? ok ? 'Start live round →' : 'Waiting for MagicBlock…' : 'Start practice →';
  }
  function controls(){
    $('start').hidden = active;
    $('practice').disabled = $('live').disabled = active && !autoPlay;
    buttons.forEach(b => {
      b.hidden = !active;
      b.disabled = autoPlay || closed || +b.dataset.s === book.you.side;
    });
  }
  function switchMode(mode,replay=false){
    if (active && !autoPlay) return;
    if (stop) stop();
    stop = null;
    active = autoPlay = ended = false;
    live = mode;
    lastQuote = null;
    quotes = []; latest = 0; elapsed = 0; book = race(); count = -1;
    $('practice').setAttribute('aria-pressed',String(!live));
    $('live').setAttribute('aria-pressed',String(live));
    $('note').textContent = 'Higher P&L wins. A better price one second later can help the ghost.';
    $('log').open = false;
    if (live) {
      stop = window.startFeed(q => {
        if (!live || ended) return;
        const now = performance.now();
        if (active && !isFresh()) return abort();
        if (active) advance(now);
        if (ended) return;
        lastQuote = {...q,arrived:now};
        add(active ? elapsed : now,q.price);
        // Keep the new quote available for fills due before the next frame.
        if (active) book.tick(elapsed,q.price);
        status();
        if (replay) { replay=false; start(); }
      },s => {message=s;});
    } else {
      for(let ms=-10000;ms<=0;ms+=50) add(ms,sample(ms));
    }
    controls(); status(); draw();
    if (replay && !live) start();
  }
  function start(demo=false){
    if (active) return;
    if (ended) return switchMode(live,true);
    if (live && !isFresh()) return;
    autoPlay = demo; active = true; ended = false; closed = false;
    book = race(LAG); count = -1; elapsed = 0; started = performance.now(); id = Date.now(); index = 0;
    if (live) {
      quotes = quotes.map(q=>({ms:q.ms-started,price:q.price})).filter(q=>q.ms>=-10000);
      add(0,lastQuote.price);
    }
    $('log').open = false;
    $('note').textContent = demo ? 'Auto demo · Watch each violet fill arrive one second after yours.' :
      'Choose Long or Short. Change sides or close at any point.';
    controls(); status(); draw();
  }
  function abort(){
    active = false;
    switchMode(true);
    $('note').textContent = 'Round canceled because the live feed went stale. Try again when quotes resume.';
  }
  function advance(now) {
    if (!active) return;
    if (live && !isFresh()) return abort();
    elapsed = Math.min(now-started,DURATION+LAG);
    // Practice replays every 50 ms tick even if a frame was dropped.
    if (!live) {
      for (let t=quotes[quotes.length-1].ms+50; t<=elapsed; t+=50) {
        add(t,sample(t));
        book.tick(t,latest);
        if(autoPlay && index<auto.length && t>=auto[index][0]){
          book.trade(auto[index++][1],t,latest); controls();
        }
        if (t===DURATION) closeAll();
      }
    } else if (elapsed>=DURATION && !closed) closeAll();
    book.tick(elapsed,latest);
    if (elapsed>=DURATION+LAG) finish();
  }
  function closeAll(){
    book.trade(0,DURATION,latest); closed = true; controls();
    $('note').textContent = 'Time. Waiting for the ghost’s last fill…';
  }
  function act(direction){
    if(!active || autoPlay) return;
    advance(performance.now());
    if(!active || closed) return;
    if(book.trade(direction,elapsed,latest)) {
      $('note').textContent = (direction===0 ? 'Closed' : direction===1 ? 'Long' : 'Short') +
        ' at $' + latest.toFixed(5) + ' · Ghost follows in 1s';
      controls(); draw();
    }
  }
  function finish(){
    active=false; ended=true; controls();
    if (stop) stop(); stop = null;
    $('start').disabled = false;
    $('start').textContent = 'Play again →';
    if (live) $('badge').textContent = 'ER · FINAL';
    let a=book.you.cash,b=book.ghost.cash,gap=a-b,win=gap>=.005;
    $('verdict').textContent = !book.you.fills.length ? 'No trades' : win ? 'You beat the lag!' :
      gap<=-.005 ? 'Ghost wins' : 'Photo finish · Tie';
    $('round').textContent = (live?'LIVE ORACLE':autoPlay?'SIMULATED DEMO':'PRACTICE') + ' / ' + id;
    $('record').hidden = !live;
    if (live) $('record').textContent = new Date().toISOString().replace('T',' ').slice(0,19) + ' UTC · ' + $('source').textContent;
    $('recap').textContent = 'You ' + money(a) + '  ·  Ghost ' + money(b) + '. ' +
      (Math.abs(gap)<.005 ? 'The result was even to the nearest cent.' :
        'A one-second delay ' + (win?'cost the ghost ':'helped the ghost by ') + '$' + Math.abs(gap).toFixed(2) + ' in simulated P&L.');
    $('note').textContent = $('verdict').textContent + ' · ' + $('recap').textContent;
    $('wallet').value=''; $('cmd').textContent=''; $('prize').hidden = !(win && live);
    if ($('rules').open) $('rules').close();
    draw(); $('result').showModal();
  }
  function plot(){
    const c=$('chart'), w=c.clientWidth,h=c.clientHeight, dpr=Math.min(window.devicePixelRatio || 1,2);
    if(w<10||h<10) return;
    if(c.width!==Math.round(w*dpr)||c.height!==Math.round(h*dpr)) {
      c.width=Math.round(w*dpr); c.height=Math.round(h*dpr);
    }
    const ctx=c.getContext('2d'); ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    const right=w-66, top=18, bottom=h-25;
    const run=active||ended;
    const end=run?Math.max(500,elapsed):live?performance.now():0;
    const begin=run?-1800:end-10000;
    let points=quotes.filter(q=>q.ms>=begin);
    if(!points.length && quotes.length) points=quotes.slice(-1);
    const prices=points.map(p=>p.price);
    let hi=prices.length?Math.max(...prices):1,lo=prices.length?Math.min(...prices):0;
    const padding=Math.max(.00005,(hi-lo)*.15); hi+=padding;lo-=padding;
    const X=t=>6+(t-begin)/(end-begin)*(right-12),Y=p=>top+(hi-p)/(hi-lo)*(bottom-top);
    ctx.font='10px monospace'; ctx.lineWidth=1;
    for(let i=0;i<5;i++){
      const y=top+(bottom-top)*i/4;
      ctx.fillStyle='#959eb3'; ctx.textAlign='left';
      if(prices.length) ctx.fillText((hi-(hi-lo)*i/4).toFixed(hi-lo<.005?5:3),right+5,y+3);
      ctx.strokeStyle='#2c313d';ctx.beginPath();ctx.moveTo(6,y);ctx.lineTo(right,y);ctx.stroke();
      const t=begin+(end-begin)*i/4,x=X(t);
      ctx.textAlign=i===0?'left':i===4?'right':'center';
      ctx.fillText(i===4 ? ended?'End':'Now':(run?t/1000:(t-end)/1000).toFixed(1)+'s',x,h-5);
    }
    if(!prices.length) return;
    const line=()=>{ctx.beginPath();points.forEach((v,i)=>ctx[i?'lineTo':'moveTo'](X(v.ms),Y(v.price)));ctx.lineTo(X(end),Y(latest))};
    const grad=ctx.createLinearGradient(0,top,0,bottom);
    grad.addColorStop(0,'#83ffc933');grad.addColorStop(1,'#83ffc901');
    line();ctx.lineTo(X(end),bottom);ctx.lineTo(X(points[0].ms),bottom);ctx.closePath();ctx.fillStyle=grad;ctx.fill();
    line();ctx.strokeStyle='#8bffc6';ctx.lineWidth=2;ctx.lineJoin='round';ctx.stroke();
    ctx.beginPath();ctx.arc(X(end),Y(latest),4,0,2*Math.PI);ctx.fillStyle='#8bffc6';ctx.fill();
    const marks=(who,color,offset)=>{
      for(const f of who.fills){
        const x=X(f.ms),y=Y(f.price);
        ctx.beginPath();ctx.arc(x,y,5,0,Math.PI*2);ctx.strokeStyle='#10151b';ctx.stroke();ctx.fillStyle=color;ctx.fill();
        ctx.font='bold 11px monospace';ctx.textAlign='center';ctx.fillText(f.side>0?'L':f.side<0?'S':'×',x,y+offset);
      }
    };
    marks(book.ghost,'#b19aff',19); marks(book.you,'#8bffc6',-11);
  }
  function draw(){
    const a=book.pnl(book.you,latest),b=book.pnl(book.ghost,latest);
    $('price').textContent = latest ? '$'+latest.toFixed(5) : '—';
    $('you').textContent=money(a); $('ghost').textContent=money(b);
    $('sideA').textContent=side(book.you.side); $('sideB').textContent=side(book.ghost.side);
    $('lead').textContent=money(a-b); $('lead').style.color=Math.abs(a-b)<.005?'':a>b?'var(--mint)':'var(--purple)';
    $('phase').textContent = ended?'FINAL':active?(closed?'LAST FILL':autoPlay?'AUTO DEMO':'TIME LEFT'):'ROUND TIME';
    $('time').textContent=(Math.max(0,(closed && active?DURATION+LAG:DURATION)-elapsed)/1000).toFixed(1)+'s';
    $('bar').style.width=Math.max(0,100-elapsed/DURATION*100)+'%';
    $('delay').textContent=book.queue.length ? 'Next fill in '+Math.ceil(book.queue[0].due-elapsed)+' ms' : '+1,000 ms simulated';
    const n=book.you.fills.length+book.ghost.fills.length;
    if(count!==n){
      count=n;
      $('fills').textContent='Trade log · '+n+' fills';
      const who=(b,tag,style)=>b.fills.map(f=>({...f,tag,style}));
      $('history').innerHTML=who(book.you,'You','mint').concat(who(book.ghost,'Ghost','purple')).sort((a,b)=>a.ms-b.ms)
       .map(f=>'<div class="trade"><span>'+(f.ms/1000).toFixed(2)+'s</span><span class="'+f.style+'">'+f.tag+'</span><span>'+(f.side?side(f.side):'CLOSE')+'</span><span>$'+f.price.toFixed(5)+'</span></div>').join('');
    }
    plot();
  }
  function frame(now){
    if(now-frameTime >= (active?30:live?110:500)){
      frameTime = now;
      if (active) advance(Math.max(performance.now(),started+elapsed));
      if(!ended){status();draw();}
    }
    requestAnimationFrame(frame);
  }
  $('help').onclick = e=>{e.preventDefault();$('rules').showModal()};
  $('got').onclick=()=>$('rules').close();
  $('practice').onclick=()=>switchMode(false); $('live').onclick=()=>switchMode(true);
  $('start').onclick=()=>start();
  buttons.forEach(b=>b.onclick=()=>act(+b.dataset.s));
  $('again').onclick=()=>{ $('result').close();switchMode(live,true); };
  $('review').onclick=()=>{ $('result').close();$('log').open=true;$('log').scrollIntoView({behavior:'smooth'}) };
  $('wallet').oninput=()=>{
    const dest=$('wallet').value.trim();
    $('cmd').textContent=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(dest) ?
      'node payout.mjs --keypair ../blitz-host.json --to '+dest+' --round '+id+' --dry-run' :
      'Enter a public Solana address. Do not enter a secret key.';
  };
  window.addEventListener('resize',plot);
  const query=new URLSearchParams(location.search);
  switchMode(query.has('live') && !query.has('demo'));
  if(query.has('demo')) start(true);
  requestAnimationFrame(frame);
})();
