"use strict";
function hubField(parent, name, secret = false) {
  const label = el("label", name.replace(/([A-Z])/g, " $1"));
  const input = el(["text", "prompt", "description"].includes(name) ? "textarea" : "input");
  input.setAttribute("aria-label", name); input.autocomplete = "off"; input.maxLength = 12000;
  if (secret) input.type = "password";
  if (name === "model") input.value = current.settings.model;
  if (["start", "end"].includes(name)) input.placeholder = "2027-01-02T15:30:00+05:30";
  if (name === "platform") input.placeholder = "linkedin / instagram / facebook / twitter / threads / bluesky";
  if (name === "priceId") input.placeholder = "price_... from Stripe";
  label.append(input); parent.append(label); return input;
}
function updateHubStatus(hub) {
  if (!hub) return;
  for (const p of hub.providers) { const node = document.getElementById("hub-status-" + p.id); if (node) node.textContent = p.status; }
  const busy = document.getElementById("hub-busy"); if (busy) busy.textContent = hub.busy ? "Running…" : "Ready";
  const history = document.getElementById("hub-history");
  if (history && history.dataset.version !== JSON.stringify(hub.runs.map(r => r.id))) {
    history.dataset.version = JSON.stringify(hub.runs.map(r => r.id)); history.replaceChildren();
    for (const run of hub.runs) { const detail = el("details"); detail.append(el("summary", `${run.action} · ${run.status} · ${new Date(run.at).toLocaleString()}`), el("pre", run.output, "output")); history.append(detail); }
    if (!hub.runs.length) history.append(el("p", "No runs yet."));
  }
}
function renderHub(body, hub) {
  if (!hub) return;
  body.append(el("p", "Connect your accounts, run actions, and schedule local workflows. Data and run history stay in this profile. Live verification requires your accounts.", "panel-description"));
  body.append(el("p", hub.keychain ? "Credential storage: OS keychain available." : "Credential storage unavailable: unlock your system keychain and restart. Local AI remains available.", "panel-description"));
  const busy = el("p"); busy.id = "hub-busy"; body.append(busy);
  const setup = el("details"); setup.append(el("summary", "Account setup"));
  setup.append(button("Import Google Desktop client JSON", () => cmd("hub-google-import").then(toast).catch(()=>{})),button("Connect Gmail with Google", () => cmd("hub-google-connect","gmail").then(toast).catch(()=>{})),button("Connect Calendar with Google", () => cmd("hub-google-connect","calendar").then(toast).catch(()=>{})));
  for (const provider of hub.providers) {
    const section = el("details"); section.append(el("summary", provider.name));
    const status = el("p"); status.id = "hub-status-" + provider.id; section.append(status, el("p", provider.hint, "panel-description"));
    const form = el("form"); const inputs = {};
    for (const field of provider.fields) inputs[field] = hubField(form, field, !["host", "smtpHost", "user", "locationId", "clientId"].includes(field));
    const save = el("button", "Save credentials", "primary"); save.type = "submit"; save.disabled = !hub.keychain; form.append(save);
    form.addEventListener("submit", async event => { event.preventDefault(); save.disabled = true; try { await cmd("hub-configure", { provider: provider.id, credentials: Object.fromEntries(Object.entries(inputs).map(([k, v]) => [k, v.value])) }); Object.values(inputs).forEach(i => i.value = ""); toast("Saved. Run a read action to verify access."); } catch {} finally { save.disabled = !hub.keychain; } });
    section.append(form, button("Remove saved credentials", async () => { try { await cmd("hub-configure", { provider: provider.id, credentials: null }); toast("Credentials removed."); } catch {} })); setup.append(section);
  }
  body.append(setup);
  renderInbox(body);
  renderCRM(body,hub);
  body.append(el("div", undefined, "divider"), el("h3", "Actions"));
  const select = el("select"); select.setAttribute("aria-label", "Integration action");
  for (const [id, action] of Object.entries(hub.actions)) { const option = el("option", action.label + (action.write ? " · confirmation required" : "")); option.value = id; select.append(option); }
  const fields = el("div"), result = el("pre", "", "output"); result.id = "hub-result";
  let inputs = {}, steps = [], editingId;
  const drawFields = () => { fields.replaceChildren(); inputs = {}; for (const field of hub.actions[select.value].fields) inputs[field] = hubField(fields, field); };
  select.addEventListener("change", drawFields); drawFields();
  const payload = () => ({ action: select.value, input: Object.fromEntries(Object.entries(inputs).map(([k,v]) => [k,v.value])) });
  body.append(select, fields, button("Run selected action", async () => { const request = payload(); result.textContent = "Running…"; try { const value = await cmd("hub-run", request); result.textContent = JSON.stringify(value, null, 2); } catch (error) { result.textContent = error.message; } }, "primary"), result);
  body.append(button("Save displayed result as a local note", () => { if (!result.textContent || result.textContent === "Running…") return toast("Run an action first."); cmd("business-save", {type:"note",title:"Connected tools result",details:result.textContent.slice(0,12000),status:"planned"}).then(()=>toast("Saved to Business workspace.")).catch(()=>{}); }));
  body.append(el("p", "Lists show recent records, not a full account backup. Social submission is not proof of publication. Stripe links do not charge anyone automatically.", "panel-description"));
  body.append(el("div", undefined, "divider"), el("h3", "Agents and workflows"), el("p", "Add read actions or an AI prompt above to a workflow. Each AI step receives the previous step’s output. No shell commands or autonomous external writes. Schedules run only while this profile is open.", "panel-description"));
  const sequence = el("ol");
  body.append(button("Add selected action to workflow", () => { if (hub.actions[select.value].write) return toast("External writes cannot run in scheduled workflows."); if (steps.length >= 8) return toast("Maximum eight steps."); steps.push(payload()); sequence.append(el("li", hub.actions[select.value].label)); }), sequence, button("Clear workflow steps", () => { steps = []; sequence.replaceChildren(); }));
  const name = hubField(body, "workflowName");
  const interval = el("select"); interval.setAttribute("aria-label", "Workflow schedule"); for (const [value,label] of [[0,"Manual only"],[15,"Every 15 minutes"],[60,"Every hour"],[1440,"Every day"]]) { const o = el("option",label); o.value = value; interval.append(o); } body.append(interval);
  body.append(button("Save workflow", async () => { try { await cmd("hub-job-save", { id: editingId, title: name.value, steps, interval: Number(interval.value), enabled: Number(interval.value) > 0 }); renderHubRefresh(); } catch {} }));
  const jobs = el("div");
  for (const job of hub.jobs) {
    const row = el("div", undefined, "record"); row.append(el("strong",job.title),el("small", `${job.steps.length} steps · ${job.interval ? (job.enabled ? `every ${job.interval} minutes` : "paused") : "manual"}`));
    row.append(button("Edit workflow", () => { editingId = job.id; name.value = job.title; interval.value = String(job.interval); steps = structuredClone(job.steps); sequence.replaceChildren(...steps.map(step => el("li", hub.actions[step.action].label))); name.scrollIntoView({block:"center"}); }), button("Run workflow", () => cmd("hub-job-run",job.id).then(v => { result.textContent = v; }).catch(()=>{})),button(job.enabled ? "Pause" : "Enable schedule", () => cmd("hub-job-save", {...job,enabled:!job.enabled,next:Date.now()+job.interval*60000}).then(renderHubRefresh).catch(()=>{})),button("Delete workflow", () => cmd("hub-job-delete",job.id).then(renderHubRefresh).catch(()=>{}))); jobs.append(row);
  }
  body.append(jobs,el("h3","Run history")); const history = el("div"); history.id = "hub-history"; body.append(history); updateHubStatus(hub);
}
function renderHubRefresh() { const body = document.getElementById("panel-body"); body.replaceChildren(); renderHub(body, current.hub); }

function renderInbox(body) {
  const section=el("details");section.append(el("summary","Inbox reader"));
  const account=el("select");account.setAttribute("aria-label","Inbox account");
  for(const [value,label] of [["email","IMAP account"],["gmail","Gmail OAuth"]]){const option=el("option",label);option.value=value;account.append(option);}
  const folder=el("select");folder.setAttribute("aria-label","Mail folder");const initial=el("option","INBOX");initial.value="INBOX";folder.append(initial);
  const list=el("div"),reader=el("div"),status=el("p");let page=0,hasMore=false;
  const call=(action,input={})=>cmd("hub-inbox",{account:account.value,action,input});
  const load=async()=>{const sourceAccount=account.value,sourceFolder=folder.value;reader.replaceChildren();status.textContent="Loading…";try{const data=await call("page",{folder:sourceFolder,page});if(account.value!==sourceAccount || folder.value!==sourceFolder)return;hasMore=data.hasMore;status.textContent=`Page ${page+1} · ${data.total} messages`;list.replaceChildren(...data.messages.map(message=>button(`${message.unread?"Unread · ":""}${message.subject || "(No subject)"}`,()=>read(message))));}catch(error){status.textContent=error.message;}};
  const read=async message=>{const sourceAccount=account.value;reader.replaceChildren();try{const data=await call("read",message);if(account.value!==sourceAccount)return;reader.append(el("h3",data.subject),el("p",data.from),el("pre",data.text,"output"));
    for(const attachment of data.attachments)reader.append(button(`Save ${attachment.name} (${attachment.size} bytes)`,()=>cmd("hub-attachment",attachment.id).then(toast).catch(()=>{})));
    reader.append(button("Mark read",()=>call("seen",message).then(load).catch(()=>{})),button("Mark unread",()=>call("unseen",message).then(load).catch(()=>{})));
    const destination=hubField(reader,"destination");reader.append(button("Move to mailbox",()=>call("move",{...message,destination:destination.value}).then(load).catch(()=>{})));
    const to=hubField(reader,"replyTo"),subject=hubField(reader,"replySubject"),text=hubField(reader,"text");to.value=data.replyTo;subject.value=/^Re:/i.test(data.subject)?data.subject:"Re: "+data.subject;
    reader.append(button("Send reply",()=>cmd("hub-run",{action:sourceAccount+".send",input:{to:to.value,subject:subject.value,text:text.value}}).then(value=>toast(value.cancelled?"Cancelled":"SMTP response received; check run history.")).catch(()=>{})));
  }catch(error){reader.append(el("p",error.message));}};
  section.append(account,folder,button("Load folders",async()=>{try{const data=await call("folders");folder.replaceChildren(...data.folders.map(f=>{const o=el("option",f.name);o.value=f.path;return o;}));page=0;await load();}catch{}}),button("Refresh messages",()=>{page=0;load();}),button("Newer",()=>{if(page>0){page--;load();}}),button("Older",()=>{if(hasMore){page++;load();}}),status,list,reader);
  account.addEventListener("change",()=>{page=0;list.replaceChildren();reader.replaceChildren();});folder.addEventListener("change",()=>{page=0;load();});body.append(section);
}

function renderCRM(body,hub){
  const section=el("details");section.append(el("summary","Synced CRM contacts"));
  const provider=el("select");provider.setAttribute("aria-label","CRM provider");for(const id of ["attio","hubspot","ghl"]){const o=el("option",id);o.value=id;provider.append(o);}
  const search=hubField(section,"searchContacts"),list=el("div");
  const draw=()=>{const rows=(current.hub.contacts || []).filter(c=>c.provider===provider.value && JSON.stringify(c).toLowerCase().includes(search.value.toLowerCase()));list.replaceChildren(...rows.slice(0,100).map(contact=>{const row=el("details");row.append(el("summary",`${contact.firstName} ${contact.lastName} · ${contact.email}`));const first=hubField(row,"firstName"),last=hubField(row,"lastName"),email=hubField(row,"email");first.value=contact.firstName;last.value=contact.lastName;email.value=contact.email;row.append(button("Save to connected CRM",async()=>{try{await cmd("hub-run",{action:contact.provider+".update",input:{recordId:contact.id,firstName:first.value,lastName:last.value,email:email.value}});toast("Request finished. Sync again to verify remote state.");}catch{}}));return row;}));};
  section.append(provider,button("Sync contacts now",async()=>{try{await cmd("hub-run",{action:provider.value+".sync",input:{}});draw();const s=current.hub.syncStatus[provider.value];toast(`${s.count} contacts fetched. ${s.complete?"Snapshot complete.":"Partial snapshot (1000-contact limit)."}`);}catch{}}),el("p","Add a CRM sync action to a scheduled workflow for automatic incoming sync while this profile is open. Confirm each outgoing edit. First 100 matching contacts are shown.","panel-description"),list);
  search.addEventListener("input",draw);provider.addEventListener("change",draw);draw();body.append(section);
}
