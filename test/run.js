// Local tests on an in-process Hardhat chain: node test/run.js
// A MockSystem is placed at the Reactive system address (0x8888…8888) and also acts as the
// Base callback proxy, so the full react() -> callback -> payout path runs in one chain.
const hre = require('hardhat');
const solc = require('solc'); const fs = require('fs'); const path = require('path'); const assert = require('assert');
const { ethers } = require('ethers');
const ROOT = path.join(__dirname, '..');
function compile() {
  const files = ['contracts/RainOracle.sol','contracts/BarishReactive.sol','contracts/RiderPool.sol','test/mocks/MockSystem.sol'];
  const sources = {}; files.forEach(f => sources[f] = { content: fs.readFileSync(path.join(ROOT, f), 'utf8') });
  const out = JSON.parse(solc.compile(JSON.stringify({ language: 'Solidity', sources, settings: { evmVersion: 'cancun', optimizer: { enabled: true, runs: 200 }, outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object'] } } } }),
    { import: p => { const f = path.join(ROOT, p); return fs.existsSync(f) ? { contents: fs.readFileSync(f, 'utf8') } : { error: 'not found ' + p }; } }));
  for (const e of out.errors || []) if (e.severity === 'error') throw new Error(e.formattedMessage);
  const get = (f, n) => out.contracts[f][n];
  return { Oracle: get(files[0], 'RainOracle'), Reactive: get(files[1], 'BarishReactive'), Pool: get(files[2], 'RiderPool'), Mock: get(files[3], 'MockSystem') };
}
const SYSTEM = '0x8888888888888888888888888888888888888888';
const zone = s => ethers.keccak256(ethers.toUtf8Bytes(s));
let passed = 0; const t = async (name, fn) => { await fn(); passed++; console.log('  ok  ', name); };

(async () => {
  const C = compile();
  const hp = hre.network.provider;
  const provider = new ethers.BrowserProvider({ request: ({ method, params }) => hp.request({ method: method === 'eth_requestAccounts' ? 'eth_accounts' : method, params }) });
  const [deployer, raju, imran, sunil, stranger] = await Promise.all([0, 1, 2, 3, 4].map(i => provider.getSigner(i)));
  const send = (m, p) => hre.network.provider.send(m, p);
  await send('hardhat_setCode', [SYSTEM, '0x' + C.Mock.evm.deployedBytecode.object]);
  await send('hardhat_impersonateAccount', [SYSTEM]);
  await send('hardhat_setBalance', [SYSTEM, '0x56BC75E2D63100000']);
  const sys = new ethers.JsonRpcSigner(provider, SYSTEM);
  const mock = new ethers.Contract(SYSTEM, C.Mock.abi, sys);
  const fac = (c, s) => new ethers.ContractFactory(c.abi, c.evm.bytecode.object, s);

  const oracle = await fac(C.Oracle, deployer).deploy();
  const topic0 = ethers.id('RainReported(bytes32,uint256,uint256,string)');
  const chainId = 31337n;
  const reactive = await fac(C.Reactive, deployer).deploy(chainId, await oracle.getAddress(), topic0, chainId, 150);
  const pool = await fac(C.Pool, deployer).deploy(SYSTEM, await reactive.getAddress(), ethers.parseEther('0.002'), ethers.parseEther('0.003'), { value: ethers.parseEther('0.02') });
  await (await reactive.setPool(await pool.getAddress())).wait();
  for (const [s, z] of [[raju, 'AND'], [imran, 'AND'], [sunil, 'DAD']]) await (await pool.connect(s).startShift(zone(z))).wait();

  const now = async () => (await provider.getBlock('latest')).timestamp;
  // Feed an oracle report into react() the way the Reactive network would.
  async function report(z, mmX10, observedAt) {
    const rc = await (await oracle.report(zone(z), mmX10, observedAt, 'test')).wait();
    const log = rc.logs[0];
    const rec = { chainId, contractAddress: log.address, topic0: BigInt(log.topics[0]), topic1: BigInt(log.topics[1]), topic2: BigInt(log.topics[2]), topic3: BigInt(log.topics[3]), data: log.data, blockNumber: rc.blockNumber, opCode: 4, blockHash: BigInt(rc.blockHash), txHash: BigInt(rc.hash), logIndex: 0 };
    const before = await mock.requests();
    await (await reactive.connect(sys).react(rec)).wait();
    return (await mock.requests()) > before;
  }
  const deliver = async () => { const rc = await (await mock.deliver(await pool.getAddress(), await reactive.getAddress(), await mock.lastPayload())).wait(); if (process.env.DEBUG) for (const l of rc.logs) { try { console.log('   ', pool.interface.parseLog(l).name, pool.interface.parseLog(l).args.toArray().map(String)); } catch {} } return rc; };

  console.log('BarishPay local tests');
  await t('only the system contract can call react()', async () => {
    await assert.rejects(reactive.connect(stranger).react({ chainId, contractAddress: await oracle.getAddress(), topic0: BigInt(topic0), topic1: 0n, topic2: 0n, topic3: 0n, data: '0x', blockNumber: 0, opCode: 4, blockHash: 0n, txHash: 0n, logIndex: 0 }));
  });
  await t('only the reporter can post readings', async () => {
    await assert.rejects(oracle.connect(stranger).report(zone('AND'), 200, await now(), 'x'));
  });
  await t('rain below 15.0 mm/hr does not trigger', async () => { assert.equal(await report('AND', 149, await now()), false); });
  await t('a stale reading (>3 h old) does not trigger', async () => { assert.equal(await report('AND', 200, (await now()) - 3 * 3600 - 10), false); });
  await t('a future-dated reading (>5 min ahead) does not trigger', async () => { assert.equal(await report('AND', 200, (await now()) + 3600), false); });
  await t('16.4 mm/hr triggers one callback', async () => { assert.equal(await report('AND', 164, await now()), true); });
  await t('callback pays both Andheri riders 0.002 ETH, not the Dadar rider', async () => {
    const rc = await deliver();
    const b = await Promise.all([raju, imran, sunil].map(s => provider.getBalance(s.address, rc.blockNumber - 1)));
    const a = await Promise.all([raju, imran, sunil].map(s => provider.getBalance(s.address, rc.blockNumber)));
    assert.equal(a[0] - b[0], ethers.parseEther('0.002')); assert.equal(a[1] - b[1], ethers.parseEther('0.002')); assert.equal(a[2] - b[2], 0n);
  });
  await t('a repeat report in the same zone-hour does not trigger again', async () => { assert.equal(await report('AND', 164, await now()), false); });
  await t('a replayed callback for a paid zone-hour pays nobody', async () => {
    const rc = await deliver(); assert.equal(await provider.getBalance(raju.address, rc.blockNumber), await provider.getBalance(raju.address, rc.blockNumber - 1));
  });
  await t('payout() rejects callers other than the proxy', async () => {
    const payload = await mock.lastPayload();
    await assert.rejects(stranger.sendTransaction({ to: await pool.getAddress(), data: payload }));
  });
  await t('payout() rejects a callback from another reactive contract', async () => {
    await assert.rejects(mock.deliver(await pool.getAddress(), stranger.address, await mock.lastPayload()));
  });
  await t('only the sponsor can withdraw', async () => {
    await assert.rejects(pool.connect(stranger).withdraw(1n));
    const rc = await (await pool.withdraw(ethers.parseEther('0.001'))).wait();
    const P = await pool.getAddress();
    assert.equal(await provider.getBalance(P, rc.blockNumber - 1) - await provider.getBalance(P, rc.blockNumber), ethers.parseEther('0.001'));
  });
  await t('endShift removes the rider from the zone', async () => {
    await (await pool.connect(imran).endShift()).wait();
    assert.deepEqual(await pool.ridersOnShift(zone('AND')), [raju.address]);
  });
  console.log(`${passed} passed`);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
