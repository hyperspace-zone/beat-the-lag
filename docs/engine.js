/* One position at a time. Both desks trade the same quantity and see the same quotes. */
(function(root) {
  function race(lag = 1000, size = 100) {
    const trader = () => ({side:0, entry:0, cash:0, fills:[]});
    const you = trader(), ghost = trader(), queue = [];
    let last = -1, lastPrice;
    function fill(who,side,ms,price){
      who.cash += who.side * (price - who.entry) * size;
      who.fills.push({ms,price,side});
      who.side = side;
      who.entry = price;
    }
    function tick(ms,price) {
      if(!Number.isFinite(price) || price <= 0 || !Number.isFinite(ms) || ms < last) throw Error('Invalid quote');
      // When a frame arrives late, the next quote was not yet known at the fill time.
      while(queue.length && queue[0].due <= ms) {
        const {side,due} = queue.shift();
        fill(ghost,side,due,due === ms ? price : lastPrice);
      }
      last = ms;
      lastPrice = price;
    }
    function trade(side,ms,price) {
      tick(ms,price);
      if(![-1,0,1].includes(side) || side === you.side) return false;
      fill(you,side,ms,price);
      queue.push({due:ms+lag,side});
      return true;
    }
    const pnl = (who, price) => who.cash + who.side * (price-who.entry) * size;
    return {you,ghost,queue,tick,trade,pnl,lag,size};
  }
  // Synthetic practice tape, fixed for the walkthrough. Same starting price for both desks.
  function sample(ms) {
    const nodes=[-0.16,-0.03,-0.09,0.07,0.17,0.10,0.24,0.19,0.08,0.15,0,-0.08,0.16,0.30,0.25,0.41,0.14,0.05,0.12,-0.15,-0.28,-0.18,-0.04,0.03,0.24,0.15,0.33,0.51,0.26,0.19,0.31,0.21];
    const s = Math.min(30.999,Math.max(0,ms/1000+10)), i = Math.floor(s);
    return +(142.53+nodes[i]+(nodes[i+1]-nodes[i])*(s-i)+0.016*Math.sin(s*22)+0.009*Math.sin(s*47)).toFixed(5);
  }
  const auto = [[1000,1],[5000,-1],[10000,1],[17000,0]];
  root.lagGame = {race,sample,auto};
})(typeof window === 'undefined' ? globalThis : window);
