const {JsonRpcProvider,Wallet,ContractFactory,Contract,formatEther,parseEther,id,keccak256,toUtf8Bytes}=require('ethers');
const fs=require('fs');
const RPC={sepolia:'https://ethereum-sepolia-rpc.publicnode.com',base:'https://sepolia.base.org',lasna:'https://lasna-rpc.rnk.dev/'};
const key=fs.readFileSync((process.env.DEPLOYER_KEY_FILE||__dirname+'/../.deployer'),'utf8').trim();
const w=n=>new Wallet(key,new JsonRpcProvider(RPC[n]));
const art=n=>JSON.parse(fs.readFileSync(__dirname+'/../out/'+n+'.json'));
const state=()=>fs.existsSync(__dirname+'/../data/deployment.json')?JSON.parse(fs.readFileSync(__dirname+'/../data/deployment.json')):{};
const save=s=>fs.writeFileSync(__dirname+'/../data/deployment.json',JSON.stringify(s,null,2));
module.exports={RPC,w,art,state,save,ContractFactory,Contract,formatEther,parseEther,id,keccak256,toUtf8Bytes,Wallet,JsonRpcProvider};
