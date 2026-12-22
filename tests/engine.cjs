const assert = require('node:assert/strict');
require('../docs/engine.js');
const {race,auto,sample} = globalThis.lagGame;
let b=race();
assert(b.trade(1,0,20));
assert(!b.trade(1,990,22));
assert.equal(b.ghost.side,0);
b.tick(1000,23);
assert.equal(b.ghost.entry,23);
b.trade(0,2000,22); b.tick(3000,21);
assert.equal(b.you.cash,200);assert.equal(b.ghost.cash,-200);
assert.throws(()=>b.tick(2000,21));
b=race();
b.trade(-1,0,37); b.trade(1,150,30); b.trade(0,350,31);
b.tick(1000,38); b.tick(1150,30); b.tick(1350,32);
assert.equal(b.ghost.cash,1000);assert.equal(b.you.cash,800);
assert.equal(b.queue.length,0);
b=race();
b.trade(1,23,10);b.trade(-1,37,11);b.trade(0,50,12);
b.tick(1000,14);b.tick(1050,15);
assert.deepEqual(b.ghost.fills,[
  {ms:1023,side:1,price:14},
  {ms:1037,side:-1,price:14},
  {ms:1050,side:0,price:15}
]);
b=race();
for(let t=0;t<=21000;t+=50){
  b.tick(t,sample(t));
  for (const [ms,s] of auto) if(t===ms)b.trade(s,t,sample(t));
}
assert.equal(b.you.cash.toFixed(2),'197.56');
assert.equal(b.ghost.cash.toFixed(2),'73.88');
assert.deepEqual(b.ghost.fills.map(f=>f.ms),[2000,6000,11000,18000]);
console.log('PASS: long, short, delayed copy, flips, ghost wins, replay');
