const L=require('./lib');const {Interface}=require('ethers');
(async()=>{const st=L.state();const lp=L.w('lasna').provider,bp=L.w('base').provider;
const re=new L.Contract(st.reactive,L.art('BarishReactive').abi,lp);const lb=await lp.getBlockNumber();
const ev=await re.queryFilter('Reading',lb-2000,lb);st.lasna=[];
for(const e of ev){const b=await lp.getBlock(e.blockNumber);st.lasna.push({tx:e.transactionHash,ts:b.timestamp,mmX10:Number(e.args[1]),observedAt:Number(e.args[2]),triggered:e.args[3]});console.log('lasna',e.transactionHash,b.timestamp,Number(e.args[1]),e.args[3])}
const I=new Interface(L.art('RiderPool').abi);const latest=await bp.getBlock('latest');const target=Math.min(...st.replay.map(r=>r.ts));
let from=latest.number-Math.ceil((latest.timestamp-target)/0.2)-50;st.base=[];
for(let b=from;b<=latest.number;b+=200){const logs=await bp.send('eth_getLogs',[{address:st.pool,fromBlock:'0x'+b.toString(16),toBlock:'0x'+Math.min(b+199,latest.number).toString(16)}]);
 for(const l of logs){const p=I.parseLog(l);if(['StormPayout','RiderPaid','PayoutSkipped'].includes(p.name)){const blk=await bp.getBlock(parseInt(l.blockNumber));st.base.push({ev:p.name,tx:l.transactionHash,block:parseInt(l.blockNumber),ts:blk.timestamp,args:p.args.map(x=>x.toString())});console.log(p.name,l.transactionHash,blk.timestamp,p.args.map(x=>x.toString()).join(' '))}}}
// withdraw test
const pool=new L.Contract(st.pool,L.art('RiderPool').abi,L.w('base'));const t=await pool.withdraw(L.parseEther('0.001'));const rc=await t.wait();st.withdrawTx=rc.hash;console.log('withdraw',rc.hash,rc.status);
// non-sponsor withdraw must revert
const fs=require('fs');const R=JSON.parse(fs.readFileSync('.riders'));const pr=new L.Contract(st.pool,L.art('RiderPool').abi,new L.Wallet(R[0].key,bp));
try{await pr.withdraw.staticCall(L.parseEther('0.001'));console.log('BAD: rider could withdraw')}catch(e){console.log('rider withdraw reverts:',e.revert?e.revert.name:e.shortMessage)}
L.save(st)})().catch(e=>{console.error(e.shortMessage||e.message);process.exit(1)})
