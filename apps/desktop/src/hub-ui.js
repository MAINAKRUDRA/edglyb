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
  for (const provider of hub.providers) {
    const section = el("details"); section.append(el("summary", provider.name));
    const status = el("p"); status.id = "hub-status-" + provider.id; section.append(status, el("p", provider.hint, "panel-description"));
    const form = el("form"); const inputs = {};
    for (const field of provider.fields) inputs[field] = hubField(form, field, !["host", "smtpHost", "user", "locationId", "clientId"].includes(field));
    const save = el("button", "Save credentials", "primary"); save.type = "submit"; save.disabled = !hub.keychain; form.append(save);
    form.addEventListener("submit", async event => { event.preventDefault(); save.disabled = true; try { await cmd("hub-configure", { provider: provider.id, credentials: Object.fromEntries(Object.entries(inputs).map(([k, v]) => [k, v.value])) }); Object.values(inputs).forEach(i => i.value = ""); toast("Saved. Run a read action to verify access."); } catch {} finally { save.disabled = !hub.keychain; } });
    section.append(form, button("Remove saved credentials", async () => { try { await cmd("hub-configure", { provider: provider.id, credentials: null }); toast("Credentials removed."); } catch {} })); setup.append(section);
  }
  body.append(setup, el("div", undefined, "divider"), el("h3", "Actions"));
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
