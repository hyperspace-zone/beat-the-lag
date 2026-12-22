// UI state transitions in Node with a minimal stub DOM. No network or browser needed.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const els={};
for(const [,name] of fs.readFileSync(require.resolve('../docs/index.html'),'utf8').matchAll(/id="([^"]+)"/g)){
  els[name]={style:{},classList:{toggle(){}},setAttribute(){},showModal(){this.open=true},close(){this.open=false},scrollIntoView(){}};
}
const btns=[1,0,-1].map(s=>({dataset:{s}}));
const noop=()=>{};
els.chart.clientWidth=510;els.chart.clientHeight=255;
els.chart.getContext=()=>new Proxy({createLinearGradient:()=>({addColorStop:noop})},{get:(t,k)=>t[k]||noop});
let frame,now=0,emit;
global.window=global;global.document={getElementById:id=>els[id],querySelectorAll:()=>btns};
global.performance={now:()=>now}; global.requestAnimationFrame=f=>frame=f;
global.location={search:'?demo=1'};global.addEventListener=noop;
global.startFeed=f=>{emit=price=>f({price,published:Date.now(),endpoint:'stub',slot:1});return noop};
require('../docs/engine.js');require('../docs/ui.js');
function step(ms){now+=ms;frame(now)}
for(let i=0;i<212;i++)step(100);
assert(els.result.open);assert.equal(els.you.textContent,'+$197.56');assert(els.prize.hidden);
els.review.onclick();els.live.onclick();assert(els.start.disabled);emit(99);els.start.onclick();btns[0].onclick();
step(400);emit(101);step(700);emit(102);step(200);btns[1].onclick();
for(let i=0;i<21;i++){step(1000);emit(102)}
assert(els.result.open);assert.equal(els.ghost.textContent,'+$100.00');assert.equal(els.you.textContent,'+$300.00');
assert(els.record.textContent.includes('UTC · Pyth Lazer · stub · Slot 1'));
assert(els.history.innerHTML.includes('1.00s'));assert(els.history.innerHTML.includes('2.30s'));
assert.equal(els.prize.hidden,false);els.wallet.value='a'.repeat(43);els.wallet.oninput();assert(els.cmd.textContent.endsWith('--dry-run'));
els.again.onclick();assert(els.start.disabled);emit(120);assert(els.start.hidden);
assert(!btns[0].disabled);step(4000);
assert(els.note.textContent.includes('stale'));assert(els.start.disabled);
els.practice.onclick();els.start.onclick();step(1800);btns[2].onclick();step(19300);
assert(els.result.open);assert.equal(els.sideA.textContent,'FLAT');assert.equal(els.sideB.textContent,'FLAT');
assert(els.record.hidden);els.review.onclick();els.start.onclick();assert(els.start.hidden);
console.log('PASS: demo, mocked live round, prize command, stale-feed abort, auto-close');
