#!/usr/bin/env node
// Optional host tool. No secret key is sent to the game or the payment builder.
import { readFile, realpath, writeFile } from 'node:fs/promises';
import { basename, dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Connection, Keypair, PublicKey, VersionedTransaction } from '@solana/web3.js';
import bs58 from 'bs58';

const API = 'https://payments.magicblock.app/v1/spl/transfer';
const RPC = 'https://api.devnet.solana.com';
const MINT = '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU';
const ESPL = 'SPLxh1LVZzEkX99H6rqYizhytLWPZVV296zyYDPagv2';
const DEVNET_GENESIS = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
const TEE = 'MTEWGuqxUpYZGFJQcp8tLN7x5v9BSeoFHYWQQ3n3xzo';
const TOKEN = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const ATA = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL';
const DELEGATION = 'DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh';
const SYSTEM = PublicKey.default.toBase58();
const USAGE = [
  'node payout.mjs --init PATH',
  'node payout.mjs --keypair PATH --to WINNER [--round 123] [--self-paid] [--dry-run | --send]',
  'Default: unsigned simulation of a one-test-USDC prize on Solana Devnet.',
].join('\n');

function check(ok, message) {
  if (!ok) throw new Error(message);
}

// Mirror the public account layout in MagicBlock's transferSpl SDK. Resolve
// v0 lookups on Devnet before checking every program, account and public amount.
function pda(program, ...seeds) {
  const bytes = seeds.map(seed => typeof seed === 'string' ? new PublicKey(seed).toBuffer() : seed);
  return PublicKey.findProgramAddressSync(bytes, new PublicKey(program))[0].toBase58();
}
const tokenAccount = owner => pda(ATA, owner, TOKEN, MINT);
const delegationAccounts = account => [
  pda(ESPL, Buffer.from('buffer'), account),
  pda(DELEGATION, Buffer.from('delegation'), account),
  pda(DELEGATION, Buffer.from('delegation-metadata'), account),
  DELEGATION,
];

async function validateTransfer(connection, msg, result, request) {
  const { from, gasless } = request;
  const payer = msg.staticAccountKeys[0].toBase58();
  check(result.from === 'base' && result.validator === TEE, 'Expected a private Devnet base transfer.');
  check(String(result.fees?.tokens) === (gasless ? '201000' : '1000'), 'Unexpected test USDC fee.');
  // The hosted API has reported both values for the same Devnet setup charge.
  check(['4539280', '2039280'].includes(String(result.fees?.lamports)), 'Unexpected setup fee.');
  const tables = await Promise.all(msg.addressTableLookups.map(async lookup => {
    const { value } = await connection.getAddressLookupTable(lookup.accountKey);
    check(value?.isActive(), 'Missing or inactive Devnet address lookup table.');
    return value;
  }));
  const keys = msg.getAccountKeys({ addressLookupTableAccounts: tables });
  const instructions = msg.compiledInstructions.map(ix => ({
    program: keys.get(ix.programIdIndex).toBase58(),
    accounts: Array.from(ix.accountKeyIndexes, i => keys.get(i).toBase58()),
    data: Buffer.from(ix.data),
  }));
  function expect(program, opcode, accounts) {
    const ix = instructions.shift();
    check(ix?.program === program && ix.data[0] === opcode, 'Unexpected instruction. Expected ' + program + ' / ' + opcode);
    check(ix.accounts.length === accounts.length && accounts.every((a, i) => a === ix.accounts[i]),
      'Unexpected accounts for ' + program + ' / ' + opcode);
    return ix.data;
  }
  const source = tokenAccount(from);
  if (gasless) {
    const relay = expect(TOKEN, 3, [source, tokenAccount(payer), from]);
    check(relay.length === 9 && relay.readBigUInt64LE(1) === 200_000n, 'Unexpected sponsor reimbursement.');
  }
  const ata = expect(ATA, 1, [payer, source, from, MINT, SYSTEM, TOKEN]);
  const ephemeral = pda(ESPL, from, MINT);
  const init = expect(ESPL, 0, [ephemeral, payer, from, MINT, SYSTEM]);
  check(ata.length === 1 && init.length === 1, 'Unexpected account initialization data.');
  const delegate = expect(ESPL, 4, [payer, ephemeral, ESPL, ...delegationAccounts(ephemeral), SYSTEM]);
  check(delegate.subarray(1).equals(new PublicKey(TEE).toBuffer()), 'Unexpected delegation validator.');
  const rent = pda(ESPL, Buffer.from('rent'));
  const vault = pda(ESPL, MINT);
  const queue = pda(ESPL, Buffer.from('queue'), MINT, TEE);
  // Older self-paid SDK builds may process a pending queue refill without a host signer.
  if (!gasless && instructions[0]?.data[0] === 28) {
    const lamports = pda(ESPL, Buffer.from('lamports'), rent, queue, queue);
    const refill = expect(ESPL, 28, [pda(ESPL, Buffer.from('queue-refill'), queue), queue, rent,
      lamports, ESPL, ...delegationAccounts(lamports), SYSTEM, pda(DELEGATION, Buffer.from('delegation'), queue)]);
    check(refill.length === 1, 'Unexpected queue refill data.');
  }
  const shuttleId = instructions[0]?.data.subarray(1, 5);
  check(shuttleId?.length === 4, 'Missing queued transfer.');
  const shuttle = pda(ESPL, from, MINT, shuttleId);
  const shuttleAta = pda(ESPL, shuttle, MINT);
  const transfer = expect(ESPL, 25, [payer, rent, shuttle, shuttleAta, tokenAccount(shuttle), from,
    ESPL, ...delegationAccounts(shuttleAta), ATA, SYSTEM, MINT, TOKEN, vault, source, tokenAccount(vault), queue]);
  check(!instructions.length && transfer.length > 128 && transfer[127] === transfer.length - 128,
    'Unexpected extra instructions or private transfer layout.');
  check(transfer.readBigUInt64LE(5) === 1_000_000n && transfer[13] === 1, 'Expected exactly 1 test USDC out.');
  check(transfer[94] === 1 && transfer.subarray(95, 127).equals(new PublicKey(TEE).toBuffer()),
    'Unexpected private transfer validator.');
}

async function externalPath(path, creating = false) {
  const resolved = creating ? join(await realpath(dirname(path)), basename(path)) : await realpath(path);
  const local = relative(dirname(fileURLToPath(import.meta.url)), resolved);
  check(local.startsWith('..' + sep) || local === '..', 'Keep the keypair outside the project directory.');
  return resolved;
}

async function main() {
  const str = { type: 'string' }, flag = { type: 'boolean' };
  const { values: args } = parseArgs({ options: {
    init: str, keypair: str, to: str, round: str, 'self-paid': flag, send: flag, 'dry-run': flag, help: flag,
  }});
  if (args.help || !Object.keys(args).length) return console.log(USAGE);
  if (args.init) {
    check(Object.keys(args).length === 1, USAGE);
    const path = await externalPath(args.init, true);
    const wallet = Keypair.generate();
    await writeFile(path, JSON.stringify([...wallet.secretKey]), { flag: 'wx', mode: 0o600 });
    console.log('Disposable wallet public key:', wallet.publicKey.toBase58());
    return console.log('Fund only the host with test USDC at https://faucet.circle.com/ using Solana Devnet.');
  }
  check(args.keypair && args.to && !(args.send && args['dry-run']), USAGE);
  if (args.round !== undefined) {
    check(/^[0-9]{1,19}$/.test(args.round) && BigInt(args.round) < 2n ** 63n, 'Use a numeric round ID below 2^63.');
  }
  const winner = new PublicKey(args.to);
  check(PublicKey.isOnCurve(winner.toBytes()) && !winner.equals(PublicKey.default), 'Use the winner’s wallet public key.');
  const file = await externalPath(args.keypair);
  let host;
  try {
    const bytes = JSON.parse(await readFile(file, 'utf8'));
    check(Array.isArray(bytes) && bytes.length === 64 && bytes.every(n => Number.isInteger(n) && n >= 0 && n <= 255), 'Invalid key');
    host = Keypair.fromSecretKey(Uint8Array.from(bytes));
  } catch {
    throw new Error('Expected a local 64-byte Solana JSON keypair. Use --init with a new path.');
  }
  check(!winner.equals(host.publicKey), 'Use a separate winner wallet.');
  const gasless = !args['self-paid'];
  const request = {
    from: host.publicKey.toBase58(), to: winner.toBase58(), mint: MINT,
    amount: 1_000_000, exactOut: true, gasless, cluster: 'devnet-private',
    visibility: 'private', fromBalance: 'base', toBalance: 'base',
    initAtasIfMissing: true, split: 1, clientRefId: args.round,
  };
  console.log('Host signer:', request.from, '\nWinner:', request.to);
  console.log('Prize: 1 test USDC on Devnet. Gas:', gasless ? 'sponsored with test USDC fee' : 'self-paid in dev SOL');
  if (args.round) console.log('Round:', args.round);
  const response = await fetch(API, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request), signal: AbortSignal.timeout(25000), redirect: 'error',
  });
  const result = await response.json().catch(() => ({}));
  check(response.ok, 'MagicBlock builder HTTP ' + response.status + ' ' + JSON.stringify(result.error ?? result.message ?? '').slice(0, 400));
  check(result.kind === 'transfer' && result.sendTo === 'base' && result.transactionBase64, 'Unexpected transfer route.');
  const tx = VersionedTransaction.deserialize(Buffer.from(result.transactionBase64, 'base64'));
  const msg = tx.message;
  const keys = msg.staticAccountKeys.map(key => key.toBase58());
  const signers = keys.slice(0, msg.header.numRequiredSignatures);
  check(signers.includes(request.from) && signers.length === (gasless ? 2 : 1), 'Unexpected signers.');
  check(gasless ? keys[0] !== request.from && tx.signatures[0].some(Boolean) : keys[0] === request.from, 'Unexpected fee payer or missing sponsor signature.');
  check(msg.recentBlockhash === result.recentBlockhash, 'Unexpected blockhash.');
  // Pin both simulation and broadcast to Solana Devnet.
  const connection = new Connection(RPC, 'confirmed');
  check(await connection.getGenesisHash() === DEVNET_GENESIS, 'Expected Solana Devnet.');
  await validateTransfer(connection, msg, result, request);
  console.log('Verified Devnet eSPL queued transfer. Fee in USDC base units:', result.fees.tokens,
    'Reported setup lamports:', result.fees.lamports);
  const sim = await connection.simulateTransaction(tx, { sigVerify: false, commitment: 'confirmed' });
  check(!sim.value.err, 'Devnet simulation failed: ' + JSON.stringify(sim.value.err) + '\n' + (sim.value.logs ?? []).slice(-5).join('\n'));
  if (!args.send) return console.log('Dry run passed. No host signature or submission. Add --send to pay once.');
  // VersionedTransaction supports both legacy and v0 messages, preserving the sponsor signature.
  tx.sign([host]);
  const signature = bs58.encode(Buffer.from(tx.signatures[0]));
  console.log('Signed. Save this link before checking submission status:', 'https://explorer.solana.com/tx/' + signature + '?cluster=devnet');
  const submitted = await connection.sendRawTransaction(tx.serialize(), {
    skipPreflight: false, preflightCommitment: 'confirmed', maxRetries: 3,
  });
  check(submitted === signature, 'Unexpected RPC signature. Verify the signed transaction before any retry.');
  for (let i = 0; i < 30; i++) {
    await new Promise(resolve => setTimeout(resolve, 1800));
    const { value } = await connection.getSignatureStatus(signature);
    check(!value?.err, 'Devnet transaction failed: ' + JSON.stringify(value.err));
    if (['confirmed', 'finalized'].includes(value?.confirmationStatus)) {
      return console.log('Private payout queued on Devnet. Check the winner’s USDC balance separately for settlement.');
    }
  }
  throw new Error('Confirmation pending. Check Explorer before any retry.');
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
