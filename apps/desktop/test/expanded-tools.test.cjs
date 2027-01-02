const test=require('node:test');const assert=require('node:assert/strict');const {Readable}=require('node:stream');
const {authorize,clientConfig}=require('../src/google-oauth.cjs');const {mailboxAction}=require('../src/inbox.cjs');const {pullContacts}=require('../src/crm-sync.cjs');const {configuration,runHosted}=require('../scripts/hosted-monitor.cjs');
test('OAuth desktop callback checks state, exchanges code and returns offline credentials',async()=>{
  let exchanged=false;
  const credentials=await authorize({clientId:'123.apps.googleusercontent.com',clientSecret:'secret',kind:'calendar',open:async auth=>{
    const url=new URL(auth);assert.equal(url.origin,'https://accounts.google.com');assert.equal(url.searchParams.get('code_challenge_method'),'S256');
    const callback=new URL(url.searchParams.get('redirect_uri'));callback.search=new URLSearchParams({state:'wrong',code:'bad'}).toString();assert.equal((await fetch(callback)).status,400);
    callback.search=new URLSearchParams({state:url.searchParams.get('state'),code:'accepted'}).toString();assert.equal((await fetch(callback)).status,200);
  },request:async(url,token,method,body)=>{assert.equal(url,'https://oauth2.googleapis.com/token');assert.equal(body.get('code'),'accepted');assert.ok(body.get('code_verifier'));exchanged=true;return {refresh_token:'offline',access_token:'access'};}});
  assert.ok(exchanged);assert.equal(credentials.refreshToken,'offline');
  assert.throws(()=>clientConfig({web:{client_id:'wrong'}}),/Desktop/);
});
test('OAuth timeout closes listener without exchanging tokens',async()=>{
  await assert.rejects(authorize({clientId:'123.apps.googleusercontent.com',clientSecret:'secret',kind:'calendar',open:async()=>{},request:()=>{throw Error('must not exchange');},timeout:20}),/timed out/);
});
function mailbox(source){return {mailbox:{exists:2,uidValidity:42},connect:async()=>{},logout:async()=>{},getMailboxLock:async()=>({release(){}}),fetch:async function*(){yield {uid:1,envelope:{subject:'First'},flags:new Set()};yield {uid:2,envelope:{subject:'Second'},flags:new Set(['\\Seen'])};},fetchOne:async()=>({size:Buffer.byteLength(source)}),download:async()=>({content:Readable.from([Buffer.from(source)])}),messageFlagsAdd:async()=>true,messageFlagsRemove:async()=>true,messageMove:async()=>({uidMap:new Map([[1,2]])})};}
test('inbox pagination, MIME text, read state, move and UID validity',async()=>{
  const source='From: Sender <sender@example.com>\r\nTo: user@example.com\r\nSubject: Test\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nPlain body';
  const page=await mailboxAction(mailbox(source),'page');assert.equal(page.messages[0].uid,2);assert.equal(page.validity,'42');
  const selection={uid:1,validity:'42',folder:'INBOX'};const message=await mailboxAction(mailbox(source),'read',selection);assert.match(message.text,/Plain body/);assert.equal(message.replyTo,'sender@example.com');assert.equal(message.attachments.length,0);
  assert.equal((await mailboxAction(mailbox(source),'seen',selection)).updated,true);
  assert.equal((await mailboxAction(mailbox(source),'move',{...selection,destination:'Archive'})).moved,true);
  await assert.rejects(mailboxAction(mailbox(source),'read',{...selection,validity:'41'}),/Mailbox changed/);
});
test('CRM pagination preserves provider IDs and detects a complete snapshot',async()=>{
  let calls=0;const result=await pullContacts('hubspot',{token:'secret'},async url=>{calls++;if(calls===1)return {results:[{id:'1',properties:{email:'a@example.com',firstname:'A'}}],paging:{next:{after:'2'}}};assert.match(url,/after=2/);return {results:[{id:'2',properties:{email:'b@example.com'}}]};});
  assert.equal(result.complete,true);assert.equal(result.contacts.length,2);assert.equal(result.contacts[0].id,'1');
});
test('hosted monitor accepts only read actions and never returns account data',async()=>{
  assert.throws(()=>configuration('{}','["email.send"]'),/read-only/);
  const config=configuration('{"stripe":{"token":"secret"}}','["stripe.balance"]');
  const summary=await runHosted(config,async()=>new Response(JSON.stringify({private:'account data'})));
  assert.deepEqual(summary,{passed:1,failed:0});assert.ok(!JSON.stringify(summary).includes('account data'));
});
test('inbox extracts attachment bytes without rendering email HTML',async()=>{
  const source='From: sender@example.com\r\nSubject: File\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary="b"\r\n\r\n--b\r\nContent-Type: text/html\r\n\r\n<b>Visible text</b><script>alert(1)</script>\r\n--b\r\nContent-Type: text/plain\r\nContent-Disposition: attachment; filename="report.txt"\r\nContent-Transfer-Encoding: base64\r\n\r\ncmVwb3J0\r\n--b--';
  const parsed=await mailboxAction(mailbox(source),'read',{uid:1,validity:'42'});
  assert.match(parsed.text,/Visible text/);assert.equal(parsed.html,undefined);assert.equal(parsed.attachments[0].content.toString(),'report');
  const oversized=mailbox(source);oversized.fetchOne=async()=>({size:11*1024*1024});await assert.rejects(mailboxAction(oversized,'read',{uid:1,validity:'42'}),/10 MB/);
});
