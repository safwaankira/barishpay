const L=require('./lib');const st=L.state();
(async()=>{
const lp=L.w('lasna').provider, bp=L.w('base').provider;
const re=new L.Contract(st.reactive,L.art('BarishReactive').abi,lp);
const lb=await lp.getBlockNumber();
const ev=await re.queryFilter('Reading',lb-3000,lb);
st.lasna=[];for(const e of ev){const b=await lp.getBlock(e.blockNumber);st.lasna.push({tx:e.transactionHash,ts:b.timestamp,mm:Number(e.args[1]),triggered:e.args[3]});console.log('lasna',e.transactionHash,b.timestamp,Number(e.args[1]),e.args[3])}
console.log('readings',await re.readings(),'triggers',await re.triggers());
const pool=new L.Contract(st.pool,L.art('RiderPool').abi,bp);const bb=await bp.getBlockNumber();
const sp=await pool.queryFilter('StormPayout',bb-1900,bb);const rp=await pool.queryFilter('RiderPaid',bb-1900,bb);const sk=await pool.queryFilter('PayoutSkipped',bb-1900,bb);
st.base=[];for(const e of sp){const b=await bp.getBlock(e.blockNumber);st.base.push({tx:e.transactionHash,ts:b.timestamp,riders:Number(e.args[3]),total:L.formatEther(e.args[4]),originTx:'0x'+e.args[5].toString(16).padStart(64,'0')});console.log('base payout',e.transactionHash,b.timestamp,Number(e.args[3]),L.formatEther(e.args[4]))}
rp.forEach(e=>console.log(' paid',e.args[0],L.formatEther(e.args[2])));sk.forEach(e=>console.log(' skipped',e.args[2]));
L.save(st);
})().catch(e=>{console.error(e.shortMessage||e.message);process.exit(1)})
