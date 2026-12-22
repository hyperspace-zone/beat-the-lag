# Optional prize for a winning round

The host checks a winning result in Beat the Lag and chooses the winner manually. The browser never has access to the prize wallet. This is a Devnet demonstration with test tokens. There is no on-chain score verification, automatic payout or anti-cheat protection.

## Set up once

Use Node.js 22+ and run `npm ci --ignore-scripts`. The CLI uses `@solana/web3.js` v1 and `bs58`. Replace the example paths below with files in a private, unsynced directory outside the project. Create a disposable host wallet and request test USDC for its printed public key on **Solana Devnet** at [Circle Faucet](https://faucet.circle.com/). Never paste a private key into a website, fund this key with real assets or use a production wallet.

```sh
node payout.mjs --init ../blitz-host.json
```

A winner needs only a Solana wallet public key. If you have no second wallet for a demonstration, create a second disposable one and copy its printed public key.

```sh
node payout.mjs --init ../blitz-winner.json
```

## After a win

Replace WINNER_ADDRESS with that public key and 123 with the game's numeric round ID. Record the winner’s starting Devnet USDC balance. The default dry run requests a transaction from MagicBlock and simulates it on Solana Devnet. Both public keys go to MagicBlock. A sponsor may have already signed the transaction. The host signs nothing during this step.

```sh
node payout.mjs --keypair ../blitz-host.json --to WINNER_ADDRESS --round 123 --dry-run
```

Check the recipient and fees. Run the next command **once** to build a fresh transaction, repeat the checks and simulation, sign locally and submit the payout.

```sh
node payout.mjs --keypair ../blitz-host.json --to WINNER_ADDRESS --round 123 --send
```

- The target prize is 1 test USDC. Keep at least 2 test USDC available. The sponsored route debits 1.201 test USDC, including a 0.2 relay fee and 0.001 privacy fee. If sponsorship is unavailable, fund the host with Devnet SOL at the [Solana Faucet](https://faucet.solana.com/) and add `--self-paid` to both commands. The host then pays 1.001 test USDC plus Devnet SOL for setup, rent and network fees.
- Save the Explorer URL printed just before broadcast. A signature alone does not establish submission or success. Wait for confirmation, check for successful eSPL execution and verify the winner’s balance increased by 1 test USDC separately. Settlement follows queueing. After a timeout, check the original signature before considering another send. Repeat sends can pay twice, even with the same round ID.
- For a recording, keep private key files and the winner’s address off screen. The tool prints both public keys locally. The amount and timing can still be visible on-chain. Anyone with the host's secret key can use it. Keep the files out of uploads and Git.

## Integration details

The CLI asks the [MagicBlock transfer API](https://payments.magicblock.app/) for a private base-to-base transfer on `devnet-private` with `exactOut: true`. The round number is supplied as `clientRefId`. It checks the Devnet genesis hash, [Circle's Devnet USDC mint](https://developers.circle.com/stablecoins/usdc-contract-addresses#testnet), signers, fees, program IDs, instruction accounts and the exact amount in [eSPL instruction 25](https://github.com/magicblock-labs/ephemeral-spl-token/blob/main/program/src/processor/async_queued_private_transfer.rs). The encrypted recipient and round reference depend on the hosted builder. Only `--send` signs, after successful simulation on the pinned Devnet RPC. See MagicBlock's [privacy and fee model](https://docs.magicblock.gg/pages/ephemeral-spl-token/private-payments).
