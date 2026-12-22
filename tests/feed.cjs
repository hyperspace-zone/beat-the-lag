const assert = require('node:assert/strict');
let sockets=[], quote=[], states=[], timer, now=1900000000000;
global.window=global;
global.setInterval = f => {timer = f;return f};
global.clearInterval = f => {assert.equal(f,timer);timer=null};
Date.now=()=>now;
global.WebSocket=class {
  constructor(url) { this.url=url; sockets.push(this) }
  send(s){this.sent=JSON.parse(s)}
  receive(data){this.onmessage({data:JSON.stringify(data)})}
  close(){this.closed=true}
};
const owner='PriCems5tHihc6UDXDjzjeawomAwBduWMGAi8ZUjppd';
const feed='ENYwebBThHzmzwPLAQvCucUTsjyfBSZdD9ViXksS4jPu';
function mock(slot, amount=12345678901n, age=0, wrong=false) {
  let x=0n;
  for (const c of feed) x=x*58n+BigInt('123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'.indexOf(c));
  const b=Buffer.alloc(134);
  if (!wrong) Buffer.from(x.toString(16).padStart(64,'0'),'hex').copy(b,41);
  b.writeBigInt64LE(amount,73);
  b.writeInt32LE(8,89);
  b.writeBigInt64LE(BigInt((now-age)/1000),93);
  return {context:{slot}, value:{owner,data:[b.toString('base64'),'base64']}};
}
global.fetch=async()=>({ok:false});
require('../docs/feed.js');
const stop=startFeed(q=>quote.push(q),s=>states.push(s));
let s=sockets[0];
s.onopen();
assert.equal(s.sent.method,'accountSubscribe');
assert.equal(s.sent.params[0],feed);
s.receive({id:1,result:233});
function emit(result,subscription=233){s.receive({method:'accountNotification',params:{result,subscription}})}
const wrong=mock(1);
wrong.value.owner='someone';
emit(wrong);
emit(mock(2,-1n));
emit(mock(3,123n,6000));
emit(mock(4,123n,-3000));
emit(mock(5,123n,0,true));
emit(mock(6),234);
assert.equal(quote.length,0);
emit(mock(7)); emit(mock(7)); emit(mock(6)); emit(mock(8,12345678902n));
assert.equal(quote.length,2);
assert.deepEqual(quote[0],{price:123.45678901,published:now,slot:7,endpoint:'eu.magicblock.app'});
now+=4000;
global.fetch=async(url,opts)=>{assert.equal(JSON.parse(opts.body).method,'getAccountInfo');return {ok:true,json:async()=>({id:1,result:mock(1)})}};
timer();
assert.equal(s.closed,true);
assert.equal(sockets.length,2);
emit(mock(9));
setImmediate(()=>{
  assert.equal(quote.length,3);
  assert.equal(quote[2].endpoint,'devnet-eu.magicblock.app');
  stop();
  assert.equal(timer,null);
  assert.equal(sockets[1].closed,true);
  console.log('PASS: ID, owner, stale/future, sign, subscription, scale, duplicate, order, failover, HTTP, stop');
});
