# Beat the Lag by Hyperspace

[Play now](https://lag.hyperspace.zone/) · [Live SOL/USD](https://lag.hyperspace.zone/?live=1) · [Watch the pitch](https://lag.hyperspace.zone/pitch) · [Replay a practice round](https://lag.hyperspace.zone/?demo=1)

The Solana Blitz V11 submission also runs on GitHub Pages. [Play the submitted game](https://hyperspace-zone.github.io/beat-the-lag/) or [watch the 27-second demo](https://hyperspace-zone.github.io/beat-the-lag/pitch.html).

**Can you beat a copy of yourself that trades one second late?** Play a 20-second round on SOL/USD. Go long, short or flat. A ghost takes exactly the same decisions with a one-second delay. The score is your simulated profit minus the ghost’s. Being late sometimes helps.

## Proof of integration

In live round `1797924667699` on December 22, 2026 at 07:31:28 UTC, a long position earned **+$0.93** against **+$0.66** for the ghost. The **$0.27** difference came from two sets of simulated fills on the same Pyth Lazer SOL/USD feed (ID 6, MagicBlock EU, final observed ER slot `1373068645`).

| Action | Player | Ghost |
| --- | --- | --- |
| Long | 7.65s at $56.86105 | 8.65s at $56.86433 |
| Close | 15.33s at $56.87038 | 16.33s at $56.87091 |

[View the finalized Solana Devnet transaction](https://explorer.solana.com/tx/S2qUf2S1NRQiWovYB6yFZrGfgDCHAyPbi2g65etoNmcoRxyoqHnYyEvY7GGx3UUoHm8mBWq6uGt35gpX1dgonaQ?cluster=devnet). The host used [MagicBlock Private Payments](https://docs.magicblock.gg/pages/ephemeral-spl-token/private-payments) after reviewing the win. In slot `535789370`, MagicBlock’s eSPL program (`SPLxh1LVZzEkX99H6rqYizhytLWPZVV296zyYDPagv2`) queued the payment with instruction 25. The host spent 1.201 test USDC including fees. A separate Devnet balance check confirmed that the recipient went from 0 to **1 test USDC**. Both wallets belong to this test. The browser computes the score locally.

[Host instructions](PAYOUT.md) · [Oracle documentation](https://docs.magicblock.gg/pages/tools/oracle/implementation) · [Source video](docs/pitch.mp4)

## Play

Open `docs/index.html` in a recent browser. The static game has no install step, wallet requirement or backend. Alternatively, serve the public folder with `python -m http.server 8000 --directory docs` and open [localhost](http://localhost:8000).

| Route | Mode |
| --- | --- |
| `/` | Practice with a deterministic synthetic tape. |
| `/?live=1` | Read current SOL/USD quotes from MagicBlock and play manually. |
| `/?demo=1` | Scripted practice replay using the same scoring engine. |
| `/pitch.html` | Short captioned pitch video and links to both modes. |

Each position is 100 virtual SOL. Flipping sides closes the old position and opens the new one at the same quote. The ghost uses the most recent quote available when its delayed order executes. At 20 seconds the player auto-closes any open position. The ghost gets one last second to finish. A difference under half a cent is a draw. The trade log records each fill. Only the relative score matters. Prices, simulated P&L and replay results do not represent actual trading performance.

## What runs where

- **MagicBlock Ephemeral Rollup** provides the live price. The SOL/USD account is `ENYwebBThHzmzwPLAQvCucUTsjyfBSZdD9ViXksS4jPu`. The client subscribes via WebSocket, with HTTPS polling and region failover. It checks the oracle owner and feed ID, reads the signed little-endian price at offset 73 at scale 10^-8 and checks the publish timestamp at offset 93. A missing or stale feed stops a live round. Live mode never substitutes synthetic prices. The reader tries public mainnet and devnet ER endpoints. No wallet signs market data reads.
- **The browser** runs paper trading and scoring. One second is an intentional game parameter. The app does not measure VPN performance, submit exchange orders, custody player funds or claim an on-chain score.
- **The optional host CLI** uses MagicBlock [Private Payments](https://docs.magicblock.gg/pages/ephemeral-spl-token/private-payments) with `devnet-private` for a 1 test USDC prize. On a winning live round the user can enter a public devnet address to generate a dry-run command with the round reference. The host checks the round manually before sending. The host wallet stays outside the web directory and source tree. No automated claims, competitive anti-cheat or real-money payouts are supported.

For a reproducible demo, open the replay. Then try the live round and compare the two sets of fills. The replay uses the same fixed practice path every time. Live fills and prizes are separate from the video.

## Developer setup

The game needs no dependencies. Node 22+ runs the offline tests with `npm test`. For optional devnet payouts install the pinned dependencies with `npm ci --ignore-scripts` and follow [PAYOUT.md](PAYOUT.md). Keep all key files outside this project.

GitHub Pages publishes `/docs` from `main`. The independent site at `lag.hyperspace.zone` uses Cloudflare Workers Static Assets. When the game changes, upload the public HTML, JavaScript, SVG and MP4 files from `docs/` to the `beat-the-lag` Worker to keep both sites in sync. Keep the CLI, tests and wallet files out of the web root.
