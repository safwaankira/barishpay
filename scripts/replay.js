const L=require('./lib');const fs=require('fs');
const st=L.state();const s=L.w('sepolia');const o=new L.Contract(st.oracle,L.art('RainOracle').abi,s);
const steps=[['MUM-ANDHERI-E','08:00',8.6],['MUM-ANDHERI-E','09:00',11.2],['MUM-DADAR','10:00',11.0],['MUM-ANDHERI-E','10:00',16.4],['MUM-ANDHERI-E','10:00',16.4]];
(async()=>{st.replay=[];
for(const [z,t,mm] of steps){const now=Math.floor(Date.now()/1000);
 const tx=await o.report(L.keccak256(L.toUtf8Bytes(z)),Math.round(mm*10),now,`open-meteo 2025-08-18T${t} IST replay`);const r=await tx.wait();
 const blk=await s.provider.getBlock(r.blockNumber);st.replay.push({zone:z,hour:t,mm,tx:r.hash,block:r.blockNumber,ts:blk.timestamp});L.save(st);console.log(z,t,mm,r.hash,blk.timestamp)}
})().catch(e=>{console.error(e.shortMessage||e.message);process.exit(1)})
