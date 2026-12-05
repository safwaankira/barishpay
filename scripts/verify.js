// Re-checks the recorded full loop against the three chains. No key needed.
// node scripts/verify.js
const {JsonRpcProvider,Interface,formatEther}=require('ethers');
// node scripts/verify.js      -> v2 run (current contracts)
// node scripts/verify.js v1   -> the first run, on the v1 contracts
const d=require(process.argv[2]==='v1'?'../data/deployment-v1.json':'../data/deployment.json');
const P={s:new JsonRpcProvider('https://ethereum-sepolia-rpc.publicnode.com'),l:new JsonRpcProvider('https://lasna-rpc.rnk.dev/'),b:new JsonRpcProvider('https://sepolia.base.org')};
const ts=async(p,h)=>{const r=await p.getTransactionReceipt(h);if(!r||r.status!==1)throw new Error('missing/failed '+h);return (await p.getBlock(r.blockNumber)).timestamp};
(async()=>{
 const trig=d.replay.find(r=>r.mm>=15&&!r.futureTest), react=d.lasna.find(x=>x.triggered), pay=d.base.find(x=>x.ev==='StormPayout');
 const t0=await ts(P.s,trig.tx), t1=await ts(P.l,react.tx), t2=await ts(P.b,pay.tx);
 console.log(`origin  Sepolia ${trig.tx}  t=${t0}  (${trig.zone} ${trig.mm} mm/hr)`);
 console.log(`react   Lasna   ${react.tx}  +${t1-t0}s`);
 console.log(`payout  Base    ${pay.tx}  +${t2-t0}s`);
 const I=new Interface(['event RiderPaid(address indexed rider, bytes32 indexed zone, uint256 amount, uint256 mmPerHrX10)']);
 const rc=await P.b.getTransactionReceipt(pay.tx);
 for(const lg of rc.logs){try{const e=I.parseLog(lg);const n=d.riders.find(r=>r.address.toLowerCase()===e.args.rider.toLowerCase());console.log(`  paid ${n?n.name:e.args.rider} ${formatEther(e.args.amount)} ETH`)}catch{}}
 console.log(`full loop: ${t2-t0}s by block timestamps`);
})().catch(e=>{console.error(e.message);process.exit(1)});
