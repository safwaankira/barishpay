const L=require('./lib');const st=L.state();const {Interface}=require('ethers');
(async()=>{const bp=L.w('base').provider;const I=new Interface(L.art('RiderPool').abi);
const latest=await bp.getBlock('latest');const target=Math.min(...st.replay.map(r=>r.ts));
// estimate block at target via rate
const ref=await bp.getBlock(latest.number-5000);const rate=(latest.timestamp-ref.timestamp)/5000;
let from=latest.number-Math.ceil((latest.timestamp-target)/rate)-50;const out=[];
for(let b=from;b<=latest.number;b+=200){const logs=await bp.send('eth_getLogs',[{address:st.pool,fromBlock:'0x'+b.toString(16),toBlock:'0x'+Math.min(b+199,latest.number).toString(16)}]);
 for(const l of logs){const p=I.parseLog(l);if(['StormPayout','RiderPaid','PayoutSkipped'].includes(p.name)){const blk=await bp.getBlock(parseInt(l.blockNumber));out.push({ev:p.name,tx:l.transactionHash,block:parseInt(l.blockNumber),ts:blk.timestamp,args:p.args.map(x=>x.toString())})}}
 if(out.some(o=>o.ev==='StormPayout'))break}
st.base=out;L.save(st);console.log('rate',rate);out.forEach(o=>console.log(o.ev,o.tx,o.block,o.ts,o.args.join(' ')))})().catch(e=>{console.error(e.shortMessage||e.message);process.exit(1)})
