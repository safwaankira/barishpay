// Replays real Open-Meteo hourly rainfall for Mumbai, 18 Aug 2025 (data/rain-2025-08-18.json).
// Each reading is stamped with the current time (the contracts reject readings older than
// 3 hours); the original 2025 hour is kept in the event's `source` string.
// The last step is a deliberately future-dated reading, which the contracts must ignore.
const L=require('./lib');
const st=L.state();const s=L.w('sepolia');const o=new L.Contract(st.oracle,L.art('RainOracle').abi,s);
const steps=[['MUM-ANDHERI-E','08:00',8.6,0],['MUM-ANDHERI-E','09:00',11.2,0],['MUM-DADAR','10:00',11.0,0],['MUM-ANDHERI-E','10:00',16.4,0],['MUM-ANDHERI-E','10:00',16.4,0],['MUM-KURLA','test',20.0,3600]];
(async()=>{st.replay=[];
for(const [z,t,mm,future] of steps){const now=Math.floor(Date.now()/1000)+future;
 const src=future?'future-dated test reading (must be ignored)':`open-meteo 2025-08-18T${t} IST replay`;
 const tx=await o.report(L.keccak256(L.toUtf8Bytes(z)),Math.round(mm*10),now,src);const r=await tx.wait();
 const blk=await s.provider.getBlock(r.blockNumber);st.replay.push({zone:z,hour:t,mm,observedAt:now,futureTest:!!future,tx:r.hash,block:r.blockNumber,ts:blk.timestamp});L.save(st);console.log(z,t,mm,r.hash,blk.timestamp)}
})().catch(e=>{console.error(e.shortMessage||e.message);process.exit(1)})
