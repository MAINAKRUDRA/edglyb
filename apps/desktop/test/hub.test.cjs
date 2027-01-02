const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Hub, Vault, PROVIDERS, validate } = require('../src/hub.cjs');
// The fake keychain tests storage boundaries; it is never used by the app.
const safe = { isEncryptionAvailable: () => true, encryptString: s => Buffer.from(s), decryptString: b => b.toString(), getSelectedStorageBackend: () => 'test-keychain' };
function fixture(t, options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'edglyb-hub-test-'));
  t.after(() => fs.rmSync(dir,{recursive:true,force:true}));
  const calls = [];
  const hub = new Hub({dir,safeStorage:safe,confirm:async()=>true,fetchImpl:async(url,init)=>{ calls.push({url,init}); return new Response(JSON.stringify(url.includes('oauth2') ? {access_token:'short-lived'} : {data:[],message:{content:'Draft only'}})); },...options});
  for (const [id,p] of Object.entries(PROVIDERS)) hub.configure({provider:id,credentials:Object.fromEntries(p.fields.map(f=>[f,f==='host'?'imap.example.com':f==='smtpHost'?'smtp.example.com':f==='user'?'owner@example.com':'test-secret']))});
  return {hub,dir,calls};
}
test('vault refuses insecure Linux storage and never exposes credentials in state',t=>{
  const {hub,dir}=fixture(t);
  assert.ok(!JSON.stringify(hub.state()).includes('test-secret'));
  const bad=new Vault(dir,{...safe,getSelectedStorageBackend:()=> 'basic_text'});
  assert.equal(bad.locked,true);
  assert.throws(()=>bad.save('stripe',{token:'key'}),/keychain/);
  assert.throws(()=>bad.get('stripe'),/locked/);
  hub.configure({provider:'stripe',credentials:null});
  assert.equal(new Vault(dir,safe).get('stripe'),undefined);
});
test('API requests use fixed provider hosts and correct write bodies',async t=>{
  const {hub,calls}=fixture(t);
  for(const action of ['calendar.list','attio.list','hubspot.list','ghl.list','social.accounts','social.posts','stripe.balance','stripe.charges']) await hub.run(action);
  await hub.run('calendar.create',{title:'Meeting',start:'2027-01-02T15:00:00+05:30',end:'2027-01-02T16:00:00+05:30',description:'Plan'});
  for(const action of ['attio.upsert','hubspot.create','ghl.upsert']) await hub.run(action,{email:'person@example.com',firstName:'A',lastName:'B'});
  await hub.run('social.publish',{platform:'linkedin',accountId:'account_123',text:'Reviewed post',imageUrl:''});
  await hub.run('stripe.link',{priceId:'price_123'});
  await hub.run('agent.run',{model:'llama3.2:3b',prompt:'Draft a plan'});
  assert.ok(calls.every(c=>c.init.redirect==='error'));
  const calendar=calls.find(c=>c.url.includes('sendUpdates=none'));
  assert.equal(JSON.parse(calendar.init.body).start.dateTime,'2027-01-02T15:00:00+05:30');
  const attio=calls.find(c=>c.init.method==='PUT'); assert.deepEqual(JSON.parse(attio.init.body).data.values.email_addresses,['person@example.com']);
  const stripe=calls.find(c=>c.url.endsWith('/payment_links')); assert.match(stripe.init.body,/price_123/); assert.ok(stripe.init.headers['Idempotency-Key']);
  const social=calls.find(c=>c.url.endsWith('/v2/posts')); assert.equal(JSON.parse(social.init.body).publishNow,true);
  assert.equal(hub.runs.length,15);
});
test('external writes require approval; scheduler cannot send or publish',async t=>{
  let approvals=0;
  const {hub,calls}=fixture(t,{confirm:async()=>{approvals++;return false;}});
  assert.deepEqual(await hub.run('stripe.link',{priceId:'price_123'}),{cancelled:true});
  assert.equal(approvals,1); assert.equal(calls.length,0);
  await assert.rejects(hub.run('social.publish',{platform:'linkedin',accountId:'abc',text:'post',imageUrl:''},{automatic:true}),/cannot execute/);
  assert.throws(()=>hub.saveJob({title:'Unsafe',steps:[{action:'email.send',input:{}}],interval:15,enabled:true}),/read actions/);
});
test('failed requests never persist raw credential-bearing errors',async t=>{
  const {hub}=fixture(t,{fetchImpl:async()=>{throw Error('test-secret network exception');}});
  await assert.rejects(hub.run('stripe.balance'),/Action failed/);
  assert.ok(!JSON.stringify(hub.state()).includes('test-secret'));
  assert.equal(hub.state().busy,false);
});
test('scheduled read workflows persist, run once when due and pause',async t=>{
  let now=1000000;
  const {hub,dir,calls}=fixture(t,{now:()=>now});
  const id=hub.saveJob({title:'Daily brief',steps:[{action:'stripe.balance',input:{}},{action:'agent.run',input:{model:'llama3.2:3b',prompt:'Summarize'}}],interval:15,enabled:true});
  await hub.tick();assert.equal(calls.length,0);
  now+=900001;await hub.tick();assert.equal(calls.length,2);
  assert.match(JSON.parse(calls[1].init.body).messages[1].content,/Previous step output/);
  await hub.tick();assert.equal(calls.length,2);
  hub.saveJob({...hub.jobs[0],enabled:false});now+=900001;await hub.tick();assert.equal(calls.length,2);
  const restored=new Hub({dir,safeStorage:safe,confirm:async()=>false});assert.equal(restored.jobs[0].id,id);
  hub.deleteJob(id);assert.equal(hub.jobs.length,0);
});
test('input validation blocks unknown actions, bad dates and header injection',()=>{
  assert.throws(()=>validate('shell.exec',{}),/Unknown/);
  assert.throws(()=>validate('email.send',{to:'x@example.com',subject:'a\r\nBcc:x',text:'b'}),/one line/);
  assert.throws(()=>validate('calendar.create',{title:'x',start:'tomorrow',end:'later'}),/ISO/);
  assert.throws(()=>validate('social.publish',{platform:'instagram',accountId:'abc',text:'x'}),/requires an image/);
  assert.throws(()=>validate('stripe.link',{priceId:'http://bad'}),/price ID/);
});
test('mail lists headers without marking read and SMTP returns acceptance only',async t=>{
  let released=false, loggedOut=false, closed=false;
  const {hub}=fixture(t,{mailFactory:()=>({mailbox:{exists:1},connect:async()=>{},getMailboxLock:async()=>({release(){released=true;}}),fetch:async function*(){yield {uid:1,envelope:{subject:'Hello'},flags:new Set()};},logout:async()=>{loggedOut=true;}}),smtpFactory:()=>({sendMail:async m=>({accepted:[m.to],rejected:[],messageId:'123'}),close(){closed=true;}})});
  const inbox=await hub.run('email.list');assert.equal(inbox.messages[0].unread,true);assert.ok(released&&loggedOut);
  const sent=await hub.run('email.send',{to:'x@example.com',subject:'Hello',text:'Body'});assert.equal(sent.accepted[0],'x@example.com');assert.ok(closed);
});

test('credentials are removed from successful provider results and persisted runs',async t=>{
  const {hub,dir}=fixture(t,{fetchImpl:async()=>new Response(JSON.stringify({access_token:'provider-token',text:'echo test-secret'}))});
  const result=await hub.run('stripe.balance');assert.equal(result.access_token,'[redacted]');assert.equal(result.text,'echo [redacted]');
  assert.ok(!fs.readFileSync(path.join(dir,'integrations.json'),'utf8').includes('test-secret'));
});

test('email confirmation identifies the actual sending account',async t=>{
  let details;
  const {hub}=fixture(t,{confirm:async(_title,body)=>{details=JSON.parse(body);return false;}});
  await hub.run('email.send',{to:'recipient@example.com',subject:'Review',text:'Message'});
  assert.equal(details.from,'owner@example.com');assert.equal(details.to,'recipient@example.com');
});
