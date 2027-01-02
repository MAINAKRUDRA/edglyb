"use strict";
const fs=require("node:fs");const os=require("node:os");const path=require("node:path");
const {Hub}=require("../src/hub.cjs");
const ALLOWED=new Set(["email.list","gmail.list","calendar.list","attio.list","hubspot.list","ghl.list","social.accounts","social.posts","stripe.balance","stripe.charges"]);
function configuration(connections,actions){
  if(typeof connections!=="string"||connections.length>60000||typeof actions!=="string"||actions.length>4000)throw Error("Missing or oversized hosted configuration.");
  const values=JSON.parse(connections),jobs=JSON.parse(actions);
  if(!values||Array.isArray(values)||typeof values!=="object"||!Array.isArray(jobs)||jobs.length<1||jobs.length>10||jobs.some(a=>!ALLOWED.has(a)))throw Error("Configure 1–10 supported read-only actions.");
  return {values,jobs};
}
async function runHosted(config,fetchImpl){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"edglyb-hosted-"));let passed=0,failed=0;
  try{
    // Credentials come from GitHub Actions secrets and remain in process memory.
    const vault={values:config.values,locked:false,available:()=>false,get:id=>config.values[id]};
    const hub=new Hub({dir,credentialVault:vault,confirm:async()=>false,fetchImpl});
    for(const action of config.jobs){try{await hub.run(action,{}, {automatic:true});passed++;}catch{failed++;}}
    return {passed,failed};
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
if(require.main===module)(async()=>{
  try{const c=configuration(process.env.EDGLYB_CONNECTIONS_JSON,process.env.EDGLYB_HOSTED_ACTIONS_JSON);delete process.env.EDGLYB_CONNECTIONS_JSON;delete process.env.EDGLYB_HOSTED_ACTIONS_JSON;
    const result=await runHosted(c);console.log(`Edglyb hosted checks: ${result.passed} passed; ${result.failed} failed. No account data is published.`);if(result.failed)process.exitCode=1;
  }catch{console.error("Hosted monitor configuration or execution failed. Check repository secrets. No credentials or account data are logged.");process.exitCode=1;}
})();
module.exports={configuration,runHosted};
