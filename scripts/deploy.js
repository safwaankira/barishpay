// Deploys the full BarishPay loop. Needs a funded testnet key in .deployer (never commit it).
// Order follows the Reactive docs: oracle -> reactive -> pool -> reactive.setPool(pool).
const L=require('./lib');
const CALLBACK_PROXY_BASE_SEPOLIA='0x476F44b11F5C942c58f4c8E3d0300E5710743585';
const TRIGGER_X10=150;                 // 15.0 mm/hr
const COVER=L.parseEther('0.002');     // per rider per storm hour (testnet stand-in for ₹600)
const FEE_RESERVE=L.parseEther('0.003');
(async()=>{const st=L.state();
 const s=L.w('sepolia'),l=L.w('lasna'),b=L.w('base');
 const O=L.art('RainOracle'),R=L.art('BarishReactive'),P=L.art('RiderPool');
 const o=await new L.ContractFactory(O.abi,O.bytecode,s).deploy();await o.waitForDeployment();st.oracle=await o.getAddress();
 st.rainTopic0=L.id('RainReported(bytes32,uint256,uint256,string)');
 const r=await new L.ContractFactory(R.abi,R.bytecode,l).deploy(11155111,st.oracle,st.rainTopic0,84532,TRIGGER_X10,{value:L.parseEther('1.5')});await r.waitForDeployment();st.reactive=await r.getAddress();
 const p=await new L.ContractFactory(P.abi,P.bytecode,b).deploy(CALLBACK_PROXY_BASE_SEPOLIA,st.reactive,COVER,FEE_RESERVE,{value:L.parseEther('0.03')});await p.waitForDeployment();st.pool=await p.getAddress();
 await (await r.setPool(st.pool)).wait();
 L.save(st);console.log(st);
})().catch(e=>{console.error(e.shortMessage||e.message);process.exit(1)});
