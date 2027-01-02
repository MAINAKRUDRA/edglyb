const test = require("node:test");
const assert = require("node:assert/strict");
const { record, cleanBusiness } = require("../src/business.cjs");
const { cleanStore } = require("../src/policy.cjs");
test("business records validate categories and size and survive workspace reload",()=>{
  const item=record({type:"client",title:"Example client",details:"Follow up",status:"active"});
  assert.equal(cleanStore({business:[item]}).business[0].id,item.id);
  assert.throws(()=>record({type:"script",title:"Bad",details:""}));
  assert.throws(()=>record({type:"task",title:"",details:""}));
  assert.throws(()=>record({type:"note",title:"Large",details:"x".repeat(12001)}));
  assert.deepEqual(cleanBusiness([null,{bad:true}]),[]);
  assert.deepEqual(cleanStore().business,[]);
});
