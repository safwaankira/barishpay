// Deploys BarishPay v2: oracle (Sepolia) -> reactive (Lasna) -> pool (Base Sepolia) -> reactive.setPool(pool),
// then puts the demo riders on shift. Needs a funded testnet key in .deployer (gitignored).
const L=require('./lib');const fs=require('fs');
(async()=>{const s=L.w('sepolia'),l=L.w('lasna'),b=L.w('base');
for(const [n,w] of [['sep',s],['lasna',l],['base',b]])console.log(n,L.formatEther(await w.provider.getBalance(w.address)));
const st={version:2};
const O=L.art('RainOracle'),R=L.art('BarishReactive'),P=L.art('RiderPool');
const o=await new L.ContractFactory(O.abi,O.bytecode,s).deploy();await o.waitForDeployment();st.oracle=await o.getAddress();st.oracleDeployTx=o.deploymentTransaction().hash;console.log('oracle',st.oracle);
st.rainTopic0=L.id('RainReported(bytes32,uint256,uint256,string)');
const r=await new L.ContractFactory(R.abi,R.bytecode,l).deploy(11155111,st.oracle,st.rainTopic0,84532,150,{value:L.parseEther('1.0')});await r.waitForDeployment();st.reactive=await r.getAddress();st.reactiveDeployTx=r.deploymentTransaction().hash;console.log('reactive',st.reactive);
const p=await new L.ContractFactory(P.abi,P.bytecode,b).deploy('0x476F44b11F5C942c58f4c8E3d0300E5710743585',st.reactive,L.parseEther('0.002'),L.parseEther('0.003'),{value:L.parseEther('0.02')});await p.waitForDeployment();st.pool=await p.getAddress();st.poolDeployTx=p.deploymentTransaction().hash;console.log('pool',st.pool);
const t=await r.setPool(st.pool);st.setPoolTx=(await t.wait()).hash;
// Demo rider wallets live in .riders (gitignored). Each needs a little Base Sepolia ETH for startShift().
const R2=JSON.parse(fs.readFileSync(__dirname+'/../.riders'));st.riders=[];
for(const x of R2){const rw=new L.Wallet(x.key,b.provider);const c=new L.Contract(st.pool,P.abi,rw);const tx=await c.startShift(L.keccak256(L.toUtf8Bytes(x.zone)));const rc=await tx.wait();st.riders.push({name:x.name,zone:x.zone,address:x.address,shiftTx:rc.hash});console.log(x.name,rc.hash)}
L.save(st);console.log('ok')
})().catch(e=>{console.error(e.shortMessage||e.message);process.exit(1)})
