# BarishPay

**Rain insurance that pays Mumbai's delivery riders while it's still raining. No claim, no form, no keeper.**

On Mumbai's flood morning of 18 Aug 2025, Andheri East logged 16.4 mm of rain in one hour (Open-Meteo hourly data, [data/rain-2025-08-18.json](data/rain-2025-08-18.json)). Orders stop, roads flood, and a rider like Raju loses the evening's earnings. Insurance that needs a claim pays weeks later, if at all.

We replayed that morning through BarishPay on testnet. **2 seconds** after the 16.4 mm/hr reading landed on Ethereum Sepolia, both riders on shift in Andheri East were paid on Base Sepolia. The rider on shift in Dadar, where it rained 11.0 mm/hr, was not.

| Step | Chain | Tx | Block time |
|---|---|---|---|
| Rain reading, Andheri E, 16.4 mm/hr | Ethereum Sepolia | [0x3bf6b1…cfd](https://sepolia.etherscan.io/tx/0x3bf6b118ba38ef4d8c68b79a56f0905bd99e787ae8975da5af430f3b76c84cfd) | t |
| Reactive contract decides to pay | Reactive Lasna | [0xa97273…467](https://lasna.reactscan.net/tx/0xa9727341c4294928c7fc28447ba1d0ddb12eaa572869e3a7e8de1a5a636f2467) | t + 1 s |
| Raju and Imran paid 0.002 ETH each | Base Sepolia | [0x12c46f…729](https://sepolia.basescan.org/tx/0x12c46f27028a832363f951344faf3ea4ecc891dfaedf44a3c4bd5c0277f18729) | t + 2 s |

Check it yourself, no key needed: `npm i && node scripts/verify.js`

Live evidence page: https://safwaankira.github.io/barishpay/ (reads all three chains in your browser)

Track: **Set It and Forget It**. A rider starts a shift once. After that, nothing they do decides whether they get paid; the rain does.

## How it works

```
Ethereum Sepolia            Reactive Lasna                    Base Sepolia
RainOracle  ── RainReported ─▶ BarishReactive ── callback ──▶ RiderPool
(gauge feed)   zone, mm/hr     • reading >= 15.0 mm/hr?        • pays every rider on shift
                               • first trigger this zone-hour?   in that zone, fixed cover
                               • requests payout(zone, mm…)    • guardrails in code
```

- **[RainOracle.sol](contracts/RainOracle.sol)** (Ethereum Sepolia): one trusted reporter posts hourly rainfall per zone. Here the reporter replays real Open-Meteo data; in production it would be an IMD or municipal gauge feed.
- **[BarishReactive.sol](contracts/BarishReactive.sol)** (Lasna): subscribes to `RainReported`, keeps per-zone trigger history, and requests the payout callback only when rain crosses 15.0 mm/hr, once per zone-hour. This is the decision logic, not a relay.
- **[RiderPool.sol](contracts/RiderPool.sol)** (Base Sepolia): riders `startShift(zone)` / `endShift()`. The callback is authenticated twice (callback proxy + our reactive contract) and pays each on-shift rider in the zone.

Why Reactive and not a single contract: the rain feed and the money live on different chains, and nobody on either side has to call anything when it rains. A keeper bot would be a server someone has to keep up through a monsoon.

### Guardrails (all in code)

| Rule | Where |
|---|---|
| Pays only at or above 15.0 mm/hr | `BarishReactive.triggerX10` |
| One payout per zone per hour, enforced twice | `BarishReactive.lastTriggeredHour`, `RiderPool.paidHour` |
| Fixed cover per rider, max 25 riders per event | `RiderPool.coverPerRider`, `MAX_RIDERS_PER_EVENT` |
| Readings older than 3 hours are ignored | `RiderPool.MAX_READING_AGE` |
| Keeps a reserve for callback fees, stops paying when low | `RiderPool.feeReserve` |
| Only our reactive contract via the official proxy can trigger payouts | `onlyServiceProvider` + `onlyCallbackSender` |

## The recorded run

Five readings replayed from 18 Aug 2025 ([data/deployment.json](data/deployment.json)):

| Reading | mm/hr | Reactive decision |
|---|---|---|
| Andheri E 08:00 | 8.6 | below trigger |
| Andheri E 09:00 | 11.2 | below trigger |
| Dadar 10:00 | 11.0 | below trigger |
| Andheri E 10:00 | 16.4 | **pay** |
| Andheri E 10:00 (duplicate report) | 16.4 | ignored, zone-hour already paid |

Each reading's Lasna reaction is recorded in `data/deployment.json` with its tx hash.

## Deployed contracts

| Contract | Network | Address |
|---|---|---|
| RainOracle | Ethereum Sepolia (11155111) | [0x2af7a920898CCBB6B845F7585950e6E9e336Beb2](https://sepolia.etherscan.io/address/0x2af7a920898CCBB6B845F7585950e6E9e336Beb2) |
| BarishReactive | Reactive Lasna (5318007) | [0x2af7a920898CCBB6B845F7585950e6E9e336Beb2](https://lasna.reactscan.net/address/0x2af7a920898CCBB6B845F7585950e6E9e336Beb2) |
| RiderPool | Base Sepolia (84532) | [0xdE4781e7887A563a77d604522563f939067556BB](https://sepolia.basescan.org/address/0xdE4781e7887A563a77d604522563f939067556BB) |

The oracle and reactive contract share an address because each was the deployer's first transaction on its chain.

## Run it

```bash
npm i
node scripts/compile.js          # solc 0.8.30, writes out/
# put a funded testnet key in .deployer (gitignored)
node scripts/deploy.js           # oracle -> reactive -> pool -> setPool
node scripts/replay.js           # posts the 18 Aug 2025 readings
node scripts/verify.js           # times the loop from block timestamps
```

Lasna gas: send Base Sepolia ETH to the Reactive faucet `0x2afaFD298b23b62760711756088F75B7409f5967` with `request(address)` (1 ETH = 100 lREACT).

## Honest limits

- The rain feed is a single trusted reporter replaying historical data, not a live IMD feed.
- Payouts are testnet ETH; 0.002 ETH stands in for a ₹600 cover.
- Rider names are demo wallets; the riders are not real people.
- Sepolia blocks are ~12 s, so the 2 s is measured from the Sepolia block that carries the reading, not from when the rain fell.

## Built on

[reactive-lib-omni](https://github.com/Reactive-Network/reactive-lib-omni) (vendored in `contracts/lib-reactive`) and the patterns in [reactive-smart-contract-demos](https://github.com/Reactive-Network/reactive-smart-contract-demos). Rainfall: [Open-Meteo](https://open-meteo.com) historical API.
