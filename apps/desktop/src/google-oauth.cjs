"use strict";
const http = require("node:http");
const { randomBytes, createHash, timingSafeEqual } = require("node:crypto");
function clientConfig(value) {
  const c = value?.installed;
  if (!c || typeof c.client_id !== "string" || !/^[a-zA-Z0-9._-]+\.apps\.googleusercontent\.com$/.test(c.client_id) || typeof c.client_secret !== "string" || !c.client_secret || c.client_secret.length > 4096) throw Error("Import a Google Desktop app OAuth client JSON file.");
  return { clientId: c.client_id, clientSecret: c.client_secret };
}
async function authorize({ clientId, clientSecret, kind, open, request, timeout = 180000 }) {
  if (!["gmail", "calendar"].includes(kind)) throw Error("Unsupported Google service.");
  const state = randomBytes(32).toString("base64url"), verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  let resolveCode, rejectCode, consumed = false;
  const codePromise = new Promise((resolve,reject) => { resolveCode=resolve;rejectCode=reject; });
  // Attach a handler immediately so browser-launch failure never leaves a rejected promise unhandled.
  codePromise.catch(()=>{});
  const server = http.createServer((req,res) => {
    res.setHeader("Content-Type","text/plain; charset=utf-8"); res.setHeader("Cache-Control","no-store");
    let url; try { url = new URL(req.url,"http://127.0.0.1"); } catch {res.writeHead(400);return res.end("Invalid callback.");}
    const got = Buffer.from(url.searchParams.get("state") || ""), expected = Buffer.from(state);
    if (req.method !== "GET" || url.pathname !== "/oauth/callback" || got.length !== expected.length || !timingSafeEqual(got,expected) || consumed) { res.writeHead(400); return res.end("Invalid OAuth callback."); }
    consumed = true;
    if (url.searchParams.has("error")) {res.end("Sign-in was not completed. Return to Edglyb.");return rejectCode(Error("Google sign-in was cancelled or denied."));}
    const code = url.searchParams.get("code");
    if (!code || code.length > 8192) {res.writeHead(400);res.end("Missing authorization code.");return rejectCode(Error("Google returned no authorization code."));}
    res.end("Authorization received. Return to Edglyb to check connection status.");resolveCode(code);
  });
  server.headersTimeout=10000;server.requestTimeout=10000;
  await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
  const redirect = `http://127.0.0.1:${server.address().port}/oauth/callback`;
  const timer=setTimeout(()=>rejectCode(Error("Google sign-in timed out. Try again.")),timeout);
  try {
    const scope = kind === "gmail" ? "openid email https://mail.google.com/" : "https://www.googleapis.com/auth/calendar.events";
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.search = new URLSearchParams({client_id:clientId,redirect_uri:redirect,response_type:"code",scope,state,code_challenge:challenge,code_challenge_method:"S256",access_type:"offline",prompt:"consent"}).toString();
    await open(url.href);
    const code=await codePromise;
    const token = await request("https://oauth2.googleapis.com/token",null,"POST",new URLSearchParams({client_id:clientId,client_secret:clientSecret,code,code_verifier:verifier,redirect_uri:redirect,grant_type:"authorization_code"}));
    if (typeof token.refresh_token !== "string" || !token.refresh_token || typeof token.access_token !== "string") throw Error("Google did not issue an offline token. Reconnect with consent.");
    let user;
    if (kind === "gmail") { const profile=await request("https://www.googleapis.com/oauth2/v2/userinfo",token.access_token); if (typeof profile.email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email)) throw Error("Google did not return an email address."); user=profile.email; }
    return {clientId,clientSecret,refreshToken:token.refresh_token,...(user?{user}:{})};
  } finally {clearTimeout(timer);server.close();server.closeAllConnections();}
}
module.exports={clientConfig,authorize};
