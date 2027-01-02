"use strict";
const { simpleParser } = require("mailparser");
const LIMIT = 10 * 1024 * 1024;
function validateMail(input = {}) {
  const folder = input.folder || "INBOX";
  if (typeof folder !== "string" || folder.length > 500 || /[\r\n\0]/.test(folder)) throw Error("Invalid mailbox.");
  const uid = Number(input.uid), validity = String(input.validity || "");
  if (!Number.isSafeInteger(uid) || uid < 1 || !/^\d+$/.test(validity)) throw Error("Select a message with UID and mailbox validity.");
  return {folder,uid,validity};
}
async function readMessage(client, uid) {
  const meta = await client.fetchOne(uid,{size:true},{uid:true});
  if (!meta || meta.size > LIMIT) throw Error("Message is missing or exceeds the 10 MB limit.");
  const downloaded = await client.download(uid,undefined,{uid:true});
  if (!downloaded.content) throw Error("Message no longer exists.");
  let size=0; const chunks=[];
  for await(const chunk of downloaded.content) { size+=chunk.length; if(size>LIMIT){downloaded.content.destroy();throw Error("Message exceeds the 10 MB limit.");} chunks.push(chunk); }
  const parsed=await simpleParser(Buffer.concat(chunks),{skipHtmlToText:false,skipTextToHtml:true,maxHtmlLengthToParse:1000000});
  // Some multipart messages expose HTML without generating a text alternative.
  // Reparse that bounded part as a standalone MIME body; never render HTML.
  if(!parsed.text && typeof parsed.html === "string" && parsed.html.length <= 1000000) {
    const converted=await simpleParser(Buffer.from("MIME-Version: 1.0\r\nContent-Type: text/html; charset=utf-8\r\n\r\n"+parsed.html),{skipHtmlToText:false,skipTextToHtml:true,maxHtmlLengthToParse:1000000});
    parsed.text=converted.text;
  }
  return {subject:parsed.subject || "",from:parsed.from?.text || "",replyTo:parsed.replyTo?.value?.[0]?.address || parsed.from?.value?.[0]?.address || "",to:parsed.to?.text || "",date:parsed.date?.toISOString(),text:(parsed.text || "No plain-text preview available.").slice(0,200000),attachments:parsed.attachments.map((a,i)=>({index:i,name:a.filename || `attachment-${i+1}`,type:a.contentType,size:a.size,content:a.content}))};
}
async function mailboxAction(client, action, input={}) {
  await client.connect();
  try {
    if(action === "folders") return {folders:(await client.list()).map(x=>({path:x.path,name:x.name,specialUse:x.specialUse})).slice(0,200)};
    const folder=input.folder || "INBOX";
    if(typeof folder!=="string"||folder.length>500||/[\r\n\0]/.test(folder)) throw Error("Invalid mailbox.");
    const lock=await client.getMailboxLock(folder);
    try {
      const validity=String(client.mailbox.uidValidity);
      if(action === "page") {
        const page=Number(input.page || 0);if(!Number.isSafeInteger(page)||page<0||page>100000)throw Error("Invalid page.");
        const count=client.mailbox.exists || 0,end=count-page*25,messages=[];
        if(end>0) for await(const m of client.fetch(`${Math.max(1,end-24)}:${end}`,{envelope:true,flags:true})) messages.push({uid:m.uid,validity,folder,subject:m.envelope?.subject || "",from:m.envelope?.from || [],date:m.envelope?.date,unread:!m.flags?.has("\\Seen")});
        return {messages:messages.reverse(),page,hasMore:end>25,total:count,folder,validity};
      }
      const selected=validateMail(input);
      if(selected.validity!==validity)throw Error("Mailbox changed. Refresh messages before continuing.");
      if(action === "read")return await readMessage(client,selected.uid);
      if(action === "seen" || action === "unseen") { const method=action==="seen"?"messageFlagsAdd":"messageFlagsRemove";const ok=await client[method](selected.uid,["\\Seen"],{uid:true});if(!ok)throw Error("Message was not changed.");return {updated:true}; }
      if(action === "move") {if(typeof input.destination!=="string"||!input.destination||input.destination.length>500||/[\r\n\0]/.test(input.destination))throw Error("Invalid destination mailbox.");const moved=await client.messageMove(selected.uid,input.destination,{uid:true});if(!moved)throw Error("Message was not moved.");return {moved:true};}
      throw Error("Unknown inbox action.");
    } finally {lock.release();}
  } finally {await client.logout().catch(()=>{});}
}
module.exports={mailboxAction,validateMail,readMessage};
