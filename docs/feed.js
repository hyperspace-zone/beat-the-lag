// MagicBlock ER SOL/USD reader. No signing, wallet access or price simulation.
// https://docs.magicblock.gg/pages/tools/oracle/implementation
(() => {
  'use strict';
  const ADDRESS = 'ENYwebBThHzmzwPLAQvCucUTsjyfBSZdD9ViXksS4jPu';
  const OWNER = 'PriCems5tHihc6UDXDjzjeawomAwBduWMGAi8ZUjppd';
  // ADDRESS decoded to 32 bytes. MagicBlock stores the feed PDA as feed_id.
  const FEED_ID = atob('xq0+hB2cDySK3/kM93b4Of1Z8cvY/7yPlAKIPqFuhCA=');
  const REGIONS = ['eu', 'devnet-eu', 'us', 'devnet-us', 'as', 'devnet-as'];
  const rpc = method => JSON.stringify({
    jsonrpc: '2.0', id: 1, method,
    params: [ADDRESS, { encoding: 'base64', commitment: 'processed' }]
  });

  function decode(result, endpoint) {
    const value = result?.value, slot = result?.context?.slot;
    if (value?.owner !== OWNER || value.data?.[1] !== 'base64' ||
        !Number.isSafeInteger(slot) || slot < 0) return;
    let bytes;
    try { bytes = atob(value.data[0]); } catch { return; }
    if (bytes.length < 101 || bytes.slice(41, 73) !== FEED_ID) return;
    const data = new DataView(Uint8Array.from(bytes, c => c.charCodeAt(0)).buffer);
    const raw = Number(data.getBigInt64(73, true));
    // SOL/USD Lazer ID 6 uses -8, irrespective of the account exponent.
    const published = Number(data.getBigInt64(93, true)) * 1000;
    const age = Date.now() - published;
    if (age > 5000 || age < -2000 || !Number.isSafeInteger(raw) || raw <= 0) return;
    return { price: raw / 1e8, slot, published, endpoint };
  }

  window.startFeed = function startFeed(onQuote, onState = () => {}) {
    let stopCurrent, index = 0, lastPublished = 0;

    function connect() {
      const endpoint = REGIONS[index++ % REGIONS.length] + '.magicblock.app';
      let socket, subscription, inflight, closed = false, previous;
      let lastUpdate = Date.now(), lastWS = 0;

      function accept(result, fromWS) {
        if (closed) return;
        const quote = decode(result, endpoint);
        if (!quote || quote.published < lastPublished) return;
        if (previous && (quote.slot < previous.slot ||
            (quote.slot === previous.slot && quote.price === previous.price &&
             quote.published === previous.published))) return;
        previous = quote;
        lastPublished = quote.published;
        lastUpdate = Date.now();
        if (fromWS) lastWS = lastUpdate;
        onQuote(quote);
      }

      async function poll() {
        if (closed || inflight || Date.now() - lastWS < 1000) return;
        inflight = new AbortController();
        let data;
        try {
          const response = await fetch('https://' + endpoint, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: rpc('getAccountInfo'), signal: inflight.signal
          });
          if (response.ok) data = await response.json();
        } catch { /* The watchdog rotates the server if both transports fail. */ }
        finally { inflight = undefined; }
        if (data?.id === 1) accept(data.result, false);
      }

      const watchdog = setInterval(() => {
        if (Date.now() - lastUpdate > 3500) {
          stopCurrent();
          connect();
        } else {
          poll();
        }
      }, 500);

      stopCurrent = () => {
        closed = true;
        clearInterval(watchdog);
        inflight?.abort();
        socket?.close();
      };
      onState(index === 1 ? 'Connecting' : 'Looking for fresh quotes');
      if (closed) return;
      try {
        socket = new WebSocket('wss://' + endpoint);
        socket.onopen = () => { if (!closed) socket.send(rpc('accountSubscribe')); };
        socket.onmessage = event => {
          let msg;
          try { msg = JSON.parse(event.data); } catch { return; }
          if (msg?.id === 1 && Number.isSafeInteger(msg.result)) subscription = msg.result;
          if (msg?.method === 'accountNotification' && subscription !== undefined &&
              msg.params?.subscription === subscription) accept(msg.params.result, true);
        };
        socket.onclose = () => { if (!closed) { lastWS = 0; poll(); } };
      } catch { /* HTTPS polling also works without WebSocket support. */ }
      poll();
    }

    connect();
    return () => stopCurrent();
  };
})();
