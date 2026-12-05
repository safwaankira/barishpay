# BarishPay

**Rain cover that pays Mumbai's delivery riders while it's still raining. No claim, no form, no keeper bot.**

On Mumbai's flood morning of 18 Aug 2025, Andheri East logged 16.4 mm of rain in one hour (Open-Meteo hourly data, [data/rain-2025-08-18.json](data/rain-2025-08-18.json)). Orders stop, roads flood, and a rider like Raju loses the evening's earnings. Insurance that needs a claim pays weeks later, if at all.

We replayed that morning through BarishPay on testnet. **3 seconds** after the Ethereum Sepolia block carrying the 16.4 mm/hr reading, both riders on shift in Andheri East were paid on Base Sepolia. The rider on shift in Dadar, where it rained 11.0 mm/hr, was not paid. A first run on the v1 contracts took 2 seconds.

| Step | Chain | Tx (v2 run) | Block time |
|---|---|---|---|
| Rain reading, Andheri E, 16.4 mm/hr | Ethereum Sepolia | [0x748a20…909b](https://sepolia.etherscan.io/tx/0x748a203e95d1a5453bd7bd8110e5306ae68a69526176331187eff195f540909b) | t |
| Reactive contract decides to pay | Reactive Lasna | [0x114541…d272](https://lasna.reactscan.net/tx/0x11454191626fe650f51e588bbbe5bfdd7eef986ffe51cbde62d3e7dfb964d272) | t + 1 s |
| Raju and Imran paid 0.002 ETH each | Base Sepolia | [0xb92d39…57cf](https://sepolia.basescan.org/tx/0xb92d39b71fd09745313d273410c212b2b0917fc2691ab1d9ceb99f7d106557cf) | t + 3 s |

Check it yourself, no key needed: `npm i && node scripts/verify.js` (or `node scripts/verify.js v1` for the first run).

Live evidence page: https://safwaankira.github.io/barishpay/ (checks the Base payout live; every step links to its explorer)
Demo video: [docs/barishpay-demo.mp4](docs/barishpay-demo.mp4)

Track: **Set It and Forget It**. A rider starts a shift once. After that, nothing they do decides whether they get paid; the rain does.

## How it works

```
Ethereum Sepolia            Reactive Lasna                    Base Sepolia
RainOracle  ── RainReported ─▶ BarishReactive ── callback ──▶ RiderPool
(gauge feed)   zone, mm/hr,     • reading fresh, not future?    • pays riders on shift
               observedAt       • >= 15.0 mm/hr?                  in that zone, fixed cover
                                • first trigger this zone-hour? • guardrails in code
                                • requests payout(zone, mm…)
```

- **[RainOracle.sol](contracts/RainOracle.sol)** (Ethereum Sepolia): one trusted reporter posts hourly rainfall per zone. Here the reporter replays real Open-Meteo data; in production it would be an IMD or municipal gauge feed.
- **[BarishReactive.sol](contracts/BarishReactive.sol)** (Lasna): subscribes to `RainReported`, rejects stale or future-dated readings, keeps per-zone trigger history, and requests the payout callback only when rain crosses 15.0 mm/hr, once per zone-hour.
- **[RiderPool.sol](contracts/RiderPool.sol)** (Base Sepolia): riders `startShift(zone)` / `endShift()`. The callback is authenticated twice (callback proxy + our reactive contract) and pays riders on shift in the zone. The sponsor can `withdraw()` unspent money.

Why Reactive and not a single contract: the rain feed and the money live on different chains, and nobody on either side has to call anything when it rains. A keeper bot would be a server someone has to keep running through a monsoon.

### Guardrails (all in code)

| Rule | Where |
|---|---|
| Pays only at or above 15.0 mm/hr | `BarishReactive.triggerX10` |
| One payout per zone per hour, checked on both chains | `BarishReactive.lastTriggeredHour`, `RiderPool.paidHour` |
| Readings older than 3 hours or dated more than 5 minutes ahead are ignored, on both chains | `MAX_READING_AGE`, `MAX_FUTURE_SKEW` |
| Fixed cover per rider, at most 25 riders per storm hour | `RiderPool.coverPerRider`, `MAX_RIDERS_PER_EVENT` |
| Keeps a reserve for callback fees, stops paying when low | `RiderPool.feeReserve` |
| Only our reactive contract, via the official proxy, can trigger a payout | `onlyServiceProvider` + `onlyCallbackSender` |
| Re-entry guard on shifts, payouts and withdraw | `RiderPool.nonReentrant` |
| Only the sponsor can withdraw unspent money | `RiderPool.withdraw` |

## The recorded v2 run

Six readings ([data/deployment.json](data/deployment.json)). The first five replay 18 Aug 2025; the sixth is a deliberate future-dated test.

| Reading | mm/hr | Reactive decision on Lasna |
|---|---|---|
| Andheri E, 08:00 | 8.6 | below trigger |
| Andheri E, 09:00 | 11.2 | below trigger |
| Dadar, 10:00 | 11.0 | below trigger, so Sunil (on shift in Dadar) is not paid |
| Andheri E, 10:00 | 16.4 | **pay**: Raju and Imran |
| Andheri E, 10:00, repeated | 16.4 | ignored, this zone-hour is already paid |
| Kurla, dated 1 hour ahead | 20.0 | ignored, future-dated reading |

Also on-chain: the sponsor's [withdraw of 0.001 ETH](https://sepolia.basescan.org/tx/0x83c800cd22b23bc1cd479129dea43687897cdc13e8542d48a6e5e6d9ecd914b3). A rider calling `withdraw` reverts with `NotSponsor`: checked with a simulated call against the deployed pool ([scripts/collect.js](scripts/collect.js)) and in `npm test`.

How the replay is timed: each reading is stamped with the time it was posted, because the contracts reject readings older than 3 hours. The original 2025 hour is kept in the event's `source` string ([scripts/replay.js](scripts/replay.js)).

## Deployed contracts (v2)

| Contract | Network | Address |
|---|---|---|
| RainOracle | Ethereum Sepolia (11155111) | [0x94A2102937fD42b60A6f3e5ECA07B480C0Ac82D0](https://sepolia.etherscan.io/address/0x94A2102937fD42b60A6f3e5ECA07B480C0Ac82D0) |
| BarishReactive | Reactive Lasna (5318007) | [0x15A07cB0958d0Ca660596Ac19EdfEA4e81450807](https://lasna.reactscan.net/address/0x15A07cB0958d0Ca660596Ac19EdfEA4e81450807) |
| RiderPool | Base Sepolia (84532) | [0xf92AecA8F4d6bC8607Ac30404E8218f5E84a4eEe](https://sepolia.basescan.org/address/0xf92AecA8F4d6bC8607Ac30404E8218f5E84a4eEe) |

The v1 contracts and their run (2 s loop) are recorded in [data/deployment-v1.json](data/deployment-v1.json). v2 added the stale and future-date checks on both chains, the re-entry guard, and the sponsor withdraw, after a pre-submission review.

## Tests

`npm test` runs 13 local tests on an in-process Hardhat chain ([test/run.js](test/run.js)). A mock of the Reactive system contract ([test/mocks/MockSystem.sol](test/mocks/MockSystem.sol)) sits at `0x8888…8888` and also plays the callback proxy, so `react()` → callback → `payout()` runs end to end. Covered: only the system can call `react()`, only the reporter can post, the 15.0 mm/hr trigger, stale and future-dated readings, one trigger per zone-hour, correct riders paid, replayed callbacks pay nobody, proxy and reactive-sender checks on `payout()`, sponsor-only withdraw, and `endShift()`.

## Run it

```bash
npm i
npm test                         # local tests, no network
node scripts/compile.js          # solc 0.8.30, writes out/
# put a funded testnet key in .deployer and demo rider wallets in .riders (both gitignored)
node scripts/deploy.js           # oracle -> reactive -> pool -> setPool, riders start shifts
node scripts/replay.js           # posts the 18 Aug 2025 readings plus the future-dated test
node scripts/collect.js          # records Lasna decisions and Base payouts into data/deployment.json
node scripts/verify.js           # times the loop from block timestamps
```

Lasna gas: send Base Sepolia ETH to the Reactive faucet `0x2afaFD298b23b62760711756088F75B7409f5967` with `request(address)` (1 ETH = 100 lREACT).

## Honest limits

- The rain feed is a single trusted reporter replaying historical data, not a live IMD feed. "No keeper" means nobody has to trigger payouts; someone still has to post the rain readings.
- The loop time is measured from the Sepolia block that carries the reading, using each chain's block timestamps. Sepolia blocks come every ~12 s, so time from the rain itself is longer.
- Payouts are testnet ETH; 0.002 ETH stands in for ₹600 of cover. There is no premium model yet.
- Pays at most 25 riders per storm hour. Each payment gets 10,000 gas, so a rider wallet that is a smart contract needing more is skipped, not paid.
- Each storm hour is decided once. If the pool runs out of money partway through a payout, the riders not yet paid for that hour are not retried later.
- `withdraw()` lets the sponsor go below the callback fee reserve; if they do, the next payout callback fails until the pool is topped up.
- Anyone can start a shift, and shifts don't expire. A shift started after a rain reading still gets paid, and wallets left on shift hold payout slots. A real deployment needs a shift-start cutoff, shift expiry and rider verification.
- A payment that fails (for example to a smart-contract wallet that needs more than 10,000 gas) is skipped without its own event or a later claim.
- Block timestamps on different chains can be about 1 second apart, so the loop time is accurate to about a second.
- Rider names belong to demo wallets, not real people.

## Built on

[reactive-lib-omni](https://github.com/Reactive-Network/reactive-lib-omni) (vendored in `contracts/lib-reactive`) and the patterns in [reactive-smart-contract-demos](https://github.com/Reactive-Network/reactive-smart-contract-demos). Rainfall: [Open-Meteo](https://open-meteo.com) historical API.
