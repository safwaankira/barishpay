const solc=require('solc'),fs=require('fs'),path=require('path');
const files=['RainOracle','BarishReactive','RiderPool'];
const sources={};files.forEach(f=>sources[`contracts/${f}.sol`]={content:fs.readFileSync(`contracts/${f}.sol`,'utf8')});
const input={language:'Solidity',sources,settings:{optimizer:{enabled:true,runs:200},evmVersion:'cancun',outputSelection:{'*':{'*':['abi','evm.bytecode.object']}}}};
const out=JSON.parse(solc.compile(JSON.stringify(input),{import:p=>{const f=path.resolve(p);return fs.existsSync(f)?{contents:fs.readFileSync(f,'utf8')}:{error:'nf '+p}}}));
let bad=false;(out.errors||[]).forEach(e=>{console.log(e.severity,e.formattedMessage);if(e.severity==='error')bad=true});
if(bad)process.exit(1);
fs.mkdirSync('out',{recursive:true});
files.forEach(f=>{const c=out.contracts[`contracts/${f}.sol`][f];fs.writeFileSync(`out/${f}.json`,JSON.stringify({abi:c.abi,bytecode:'0x'+c.evm.bytecode.object}));console.log(f,c.evm.bytecode.object.length/2,'bytes')});
