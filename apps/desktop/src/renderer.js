"use strict";
const $ = (selector) => document.querySelector(selector);
window.edglyb.onUpdateNotice(text => toast(text));
let current,
  lastBusiness = "",
  lastPanel,
  resultText = "",
  taskStatus = "",
  toastTimer;
const titles = {
  business: "Business workspace",
  hub: "Connected business tools",
  bookmarks: "Saved sites",
  history: "Browsing history",
  downloads: "Downloads",
  settings: "Your preferences",
  automation: "AI & research",
  profiles: "Edglyb profiles",
};
function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function toast(message) {
  $("#toast").textContent = message;
  $("#toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    $("#toast").hidden = true;
  }, 5000);
}
async function cmd(action, value) {
  const response = await window.edglyb.command(action, value);
  if (!response.ok) {
    toast(response.error);
    throw new Error(response.error);
  }
  return response.value;
}
function fire(action, value) {
  cmd(action, value).catch(() => {});
}
function button(text, action, className = "secondary") {
  const b = el("button", text, className);
  b.addEventListener("click", action);
  return b;
}
function open(url) {
  fire("navigate", url);
}
function activeTab() {
  return current.tabs.find((t) => t.id === current.active);
}
function render(state) {
  current = state;
  const t = activeTab();
  $("#tabs").replaceChildren(
    ...state.tabs.map((tab) => {
      const wrap = el(
        "div",
        undefined,
        "tab" + (tab.id === state.active ? " active" : ""),
      );
      const select = button(
        (tab.loading ? "◌  " : "◇  ") + tab.title,
        () => fire("select", tab.id),
        "tab-select",
      );
      select.setAttribute("role", "tab");
      select.setAttribute("aria-selected", String(tab.id === state.active));
      select.title = tab.title;
      const close = button("×", () => fire("close", tab.id), "tab-close");
      close.setAttribute("aria-label", "Close " + tab.title);
      wrap.append(select, close);
      return wrap;
    }),
  );
  if (document.activeElement !== $("#address"))
    $("#address").value = t?.url || "";
  $("#back").disabled = !t?.back;
  $("#forward").disabled = !t?.forward;
  $("#reload").textContent = t?.loading ? "×" : "↻";
  $("#reload").setAttribute(
    "aria-label",
    t?.loading ? "Stop loading" : "Reload",
  );
  const saved = state.bookmarks.some((x) => x.url === t?.url);
  $("#bookmark").textContent = saved ? "★" : "☆";
  $("#bookmark").setAttribute("aria-pressed", String(saved));
  $("#bookmark").disabled = !t?.url;
  $("#connection").textContent = t?.url.startsWith("https:")
    ? "◇"
    : t?.url
      ? "!"
      : "⌕";
  $("#connection").title = t?.url.startsWith("https:")
    ? "HTTPS connection (does not guarantee a trustworthy site)"
    : t?.url
      ? "Unencrypted HTTP connection"
      : "Search or navigate";
  $("#start").hidden = !!t?.url;
  $("#page-error").hidden = !t?.error;
  $("#error-message").textContent = t?.error || "";
  document.body.classList.toggle("panel-open", !!state.panel);
  $("#panel").hidden = !state.panel;
  $("#status").textContent = state.automation.busy
    ? "Research in progress…"
    : t?.loading
      ? "Loading page…"
      : `${state.tabs.length} tab${state.tabs.length === 1 ? "" : "s"} · Ready when you are`;
  $("#version").textContent = state.version;
  const updateStatus = $("#update-status");
  if (updateStatus) updateStatus.textContent = updateMessage(state.update);
  const installUpdate = $("#install-update");
  if (installUpdate) installUpdate.hidden = state.update.status !== "ready";
  const selectedProfile = state.profiles.find((p) => p.id === state.profileId);
  $("#profile-button").textContent = (selectedProfile?.name || "P").charAt(0).toUpperCase();
  $("#profile-button").title = `Profile: ${selectedProfile?.name || "Personal"}`;
  $("#engine-name").textContent = {
    duckduckgo: "DuckDuckGo",
    google: "Google",
    bing: "Bing",
  }[state.settings.search];
  document.querySelectorAll("[data-panel]").forEach((b) => {
    b.classList.toggle(
      "active",
      b.dataset.panel === state.panel && !!state.panel,
    );
  });
  $("#saved-sites").replaceChildren(
    ...(state.bookmarks.length
      ? state.bookmarks.slice(0, 3).map((site) => {
          const b = button("", () => open(site.url), "saved-item");
          const text = el("span");
          text.append(
            el("strong", site.title),
            el("small", new URL(site.url).hostname),
          );
          b.append(
            el(
              "span",
              new URL(site.url).hostname[0].toUpperCase(),
              "site-initial",
            ),
            text,
          );
          return b;
        })
      : [
          el(
            "p",
            "Make this space yours. Bookmark a website with ☆ and find it here whenever you need it.",
            "empty",
          ),
        ]),
  );
  if (state.panel !== lastPanel) {
    lastPanel = state.panel;
    renderPanel();
  } else if (["bookmarks", "history", "downloads"].includes(state.panel))
    renderPanel();
  else if (state.panel === "automation") updateTask();
  if (state.panel === "business" && lastBusiness !== JSON.stringify(state.business)) { lastBusiness = JSON.stringify(state.business); renderPanel(); }
  if (state.panel === "hub" && typeof updateHubStatus === "function") updateHubStatus(state.hub);
  const spaces = $("#research-spaces");
  if (spaces) spaces.replaceChildren(...(state.researchSpaces || []).map(job => {
    const row = el("div", undefined, "record");
    row.append(el("strong", job.title),el("small", `${job.status} · ${job.url}`));
    if(job.error) row.append(el("p",job.error));
    if(job.status === "running") row.append(button("Stop",()=>fire("spaces-stop",job.id)));
    row.append(button("Open source in a tab",()=>fire("new",job.url)));
    if(job.text) { const details=el("details"); details.append(el("summary","Read snapshot"),el("pre",job.text,"output")); row.append(details); }
    return row;
  }));
}
function renderPanel() {
  const name = current.panel,
    body = $("#panel-body");
  body.replaceChildren();
  body.classList.toggle("hub-workspace", name === "hub");
  if (!name) return;
  $("#panel-title").textContent = titles[name];
  if (name === "hub") { renderHub(body, current.hub); return; }
  if (name === "business") {
    body.append(el("p", "Tasks, clients, notes, workflow checklists and campaigns for this profile. Saved locally on this computer.", "panel-description"));
    body.append(button("Open email, calendar, CRM, social, payments and agents", () => fire("panel", "hub")));
    const search = el("input"); search.placeholder = "Search your records"; search.setAttribute("aria-label", "Search business records");
    const form = el("form"); let editingId;
    const type = el("select"); type.setAttribute("aria-label", "Category");
    for (const [value, name] of Object.entries({task:"Task",client:"Client",note:"Knowledge note",workflow:"Workflow checklist",campaign:"Campaign plan"})) { const option=el("option",name); option.value=value; type.append(option); }
    const title=el("input"); title.placeholder="Title or client name"; title.setAttribute("aria-label","Record title"); title.required=true; title.maxLength=150;
    const details=el("textarea"); details.placeholder="Notes, next steps, contacts or checklist"; details.setAttribute("aria-label","Record details"); details.maxLength=12000;
    const status=el("select"); status.setAttribute("aria-label","Record status");
    for(const value of ["planned","active","done"]) { const option=el("option",value); option.value=value; status.append(option); }
    const submit=el("button","Save record","primary"); submit.type="submit";
    form.append(type,title,details,status,submit);
    form.addEventListener("submit",async event=>{event.preventDefault();try{await cmd("business-save",{id:editingId,type:type.value,title:title.value,details:details.value,status:status.value});toast("Record saved.");}catch{}});
    const list=el("div");
    const draw=()=>{list.replaceChildren();const rows=current.business.filter(row=>`${row.title} ${row.details} ${row.type}`.toLowerCase().includes(search.value.toLowerCase()));
      if(!rows.length)list.append(el("p","No matching records. Add your first record above.","empty"));
      for(const row of rows){const card=el("div",undefined,"record");card.append(el("strong",row.title),el("small",`${row.type} · ${row.status}`),el("p",row.details.slice(0,400)),button("Edit",()=>{editingId=row.id;type.value=row.type;title.value=row.title;details.value=row.details;status.value=row.status;title.focus();}),button("Delete",()=>fire("business-delete",row.id)));list.append(card);}
    };
    search.addEventListener("input",draw);draw();
    body.append(form,button("Export all records",()=>cmd("business-export").then(toast).catch(()=>{})),search,list,el("div",undefined,"divider"),el("h3","Live integrations"),el("p","Open Connected business tools to configure accounts and run email, calendar, CRM, social, Stripe, local agents and scheduled read workflows.","panel-description"));
  }
  if (name === "profiles") {
    body.append(el("p", "Separate tabs, bookmarks, history, settings, and website sign-ins for each profile. Profiles stay on this computer; Google account sync is not included.", "panel-description"));
    for (const profile of current.profiles) {
      const row = el("div", undefined, "record");
      const select = button(`${profile.name}${profile.id === current.profileId ? " · Current" : ""}`, () => fire("switch-profile", profile.id));
      select.disabled = profile.id === current.profileId;
      row.append(select);
      body.append(row);
    }
    const create = el("form");
    const label = el("label", "Add a profile", "field");
    const input = el("input");
    input.placeholder = "Work, team, or personal";
    input.maxLength = 50;
    input.required = true;
    label.append(input);
    const add = el("button", "Create and switch", "primary");
    create.append(label, add);
    create.addEventListener("submit", async (event) => {
      event.preventDefault();
      try { const id = await cmd("create-profile", input.value); fire("switch-profile", id); } catch {}
    });
    body.append(create);
    const rename = button("Rename current profile", async () => {
      const name = prompt("Profile name", current.profiles.find((p) => p.id === current.profileId)?.name || "");
      if (name !== null) { try { await cmd("rename-profile", name); lastPanel = ""; renderPanel(); } catch {} }
    });
    body.append(rename);
  }
  if (["bookmarks", "history"].includes(name)) {
    if (name === "history")
      body.append(
        button("Clear browsing history", () => fire("clear-history")),
      );
    const list = el("div", undefined, "panel-list");
    const records = current[name];
    if (!records.length)
      list.append(
        el(
          "p",
          name === "bookmarks"
            ? "Your saved business tools and research will appear here."
            : "Pages you visit will appear here. History is stored on this device.",
          "empty",
        ),
      );
    records.forEach((record) => {
      const row = el("div", undefined, "record");
      if (name === "bookmarks") {
        const remove = button(
          "×",
          () => fire("remove-bookmark", record.url),
          "remove",
        );
        remove.setAttribute("aria-label", "Remove bookmark");
        row.append(remove);
      }
      row.append(
        button(record.title, () => open(record.url), ""),
        el("small", record.url),
      );
      list.append(row);
    });
    body.append(list);
  }
  if (name === "downloads") {
    body.append(
      el(
        "p",
        "Downloads use a save dialog. Files never open automatically. This list covers your current session.",
        "panel-description",
      ),
    );
    if (!current.downloads.length)
      body.append(el("p", "No downloads yet.", "empty"));
    for (const d of current.downloads) {
      const row = el("div", d.name, "record");
      row.append(
        el(
          "small",
          `${d.status} · ${(d.received / 1048576).toFixed(1)} MB${d.total ? " / " + (d.total / 1048576).toFixed(1) + " MB" : ""}`,
        ),
      );
      body.append(row);
    }
  }
  if (name === "settings") {
    const updateStatus = el("p", updateMessage(current.update), "panel-description"); updateStatus.id = "update-status";
    const installUpdate = button("Restart and install update", () => fire("update-install"), "primary"); installUpdate.id = "install-update"; installUpdate.hidden = current.update.status !== "ready";
    body.append(el("h3", "Browser updates"), updateStatus, button("Check for updates", () => fire("update-check")), installUpdate);
    const banner = el("img");
    banner.src = "../assets/brand-banner.webp";
    banner.alt = "Edglyb — Edge AI Lab. Custom AI. Intelligent Automation.";
    banner.className = "brand-banner";
    body.append(banner);
    const form = el("form");
    const searchLabel = el("label", "Default search engine", "field");
    const search = el("select");
    search.setAttribute("aria-label", "Default search engine");
    for (const [value, title] of Object.entries({
      duckduckgo: "DuckDuckGo",
      google: "Google",
      bing: "Bing",
    })) {
      const o = el("option", title);
      o.value = value;
      search.append(o);
    }
    search.value = current.settings.search;
    searchLabel.append(search);
    const restoreLabel = el("label", undefined, "field"),
      restore = el("input");
    restore.type = "checkbox";
    restore.checked = current.settings.restore;
    restoreLabel.append(restore, "Restore web tabs on next launch");
    const modelLabel = el("label", "Ollama model name", "field"),
      model = el("input");
    model.value = current.settings.model;
    model.required = true;
    model.pattern = "[a-zA-Z0-9_.:/\\-]{1,100}";
    modelLabel.append(model);
    const save = el("button", "Save preferences", "primary");
    save.type = "submit";
    form.append(searchLabel, restoreLabel, modelLabel, save);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      cmd("settings", {
        search: search.value,
        restore: restore.checked,
        model: model.value,
      })
        .then(() => toast("Preferences saved."))
        .catch(() => {});
    });
    body.append(
      form,
      el("div", undefined, "divider"),
      button("Clear cookies & website data", () => fire("clear-data")),
      el(
        "p",
        "Edglyb stores bookmarks, history, preferences and cookies locally. No account or cloud sync is configured. Clearing site data signs you out.",
        "panel-description",
      ),
      el(
        "p",
        "Preview build · Desktop pages use Chromium. Research automation uses the separately installed Edglyb engine, derived from Blood Browser. Original license credits are included.",
        "panel-description",
      ),
    );
  }
  if (name === "automation") {
    const backgroundUrls=el("textarea");
    backgroundUrls.setAttribute("aria-label","Background research URLs");
    backgroundUrls.placeholder="https://example.com\nhttps://example.org";
    const spaces=el("div"); spaces.id="research-spaces";
    body.append(el("h3","Parallel research spaces"),el("p","Read up to five pages in the background while you browse. Each uses a temporary, separate session without your saved sign-ins. Results stay here until the next research run or app close.","panel-description"),backgroundUrls,
      button("Start background research",()=>fire("spaces-start",backgroundUrls.value),"primary"),
      button("Export snapshots",()=>cmd("spaces-export").then(toast).catch(()=>{})),spaces,el("div",undefined,"divider"));
    body.append(
      el("span", "On your device · You stay in control", "local-badge"),
      el(
        "p",
        "A focused research assistant for business. Read a page, create a brief, and keep the source material together.",
        "panel-description",
      ),
    );
    body.append(
      el("div", "ACTIVE PAGE", "tool-label"),
      button("Extract visible page text", () => task("text")),
      button("Summarize with local AI", () => task("summary"), "primary"),
      button("Save page screenshot", () =>
        cmd("screenshot")
          .then(toast)
          .catch(() => {}),
      ),
    );
    body.append(
      el(
        "p",
        "Summaries require Ollama running locally with your selected model installed. Edglyb asks before sending page text. AI can make mistakes; check the source.",
        "panel-description",
      ),
    );
    body.append(
      el("div", undefined, "divider"),
      el("div", "REPEATABLE RESEARCH", "tool-label"),
      button("Choose automation engine", () => fire("choose-engine")),
    );
    const engine = el("p", "", "task-status");
    engine.id = "engine-status";
    body.append(engine);
    const urls = el("textarea");
    urls.id = "research-urls";
    urls.setAttribute("aria-label", "Research URLs, one per line");
    urls.placeholder = "https://example.com\nhttps://example.org";
    body.append(
      urls,
      button("Collect sources", () => task("research", urls.value), "primary"),
      el(
        "p",
        "Visits up to five URLs and collects Markdown in an isolated engine session. Desktop logins are not shared.",
        "panel-description",
      ),
    );
    const status = el("p", taskStatus, "task-status");
    status.id = "task-status";
    const output = el("pre", resultText, "output");
    output.id = "task-output";
    output.hidden = !resultText;
    body.append(
      status,
      output,
      button("Export research as Markdown", () => {
        if (!resultText) return toast("Run a research task first.");
        cmd("export", resultText)
          .then(toast)
          .catch(() => {});
      }),
    );
    updateTask();
  }
}
function updateMessage(update) {
  return ({ unavailable: "Automatic updates are available in the installed Windows version.", idle: "Updates are checked on launch and every four hours.", checking: "Checking for updates…", current: "You have the latest version.", downloading: `Downloading ${update.version || "update"} · ${update.progress || 0}%`, ready: `Version ${update.version} is ready. It will install when you close Edglyb.`, error: "Could not check or download the update. Check your connection and try again." })[update.status] || "";
}
function updateTask() {
  if (!$("#task-status")) return;
  $("#task-status").textContent = current.automation.busy
    ? "Working… Keep Edglyb open."
    : taskStatus;
  $("#engine-status").textContent = current.automation.configured
    ? "Engine selected · ready to run"
    : "Select a trusted local engine executable to begin.";
  $("#task-output").textContent = resultText;
  $("#task-output").hidden = !resultText;
}
async function task(action, value) {
  taskStatus = "Working…";
  updateTask();
  try {
    const source = activeTab()?.url;
    resultText = await cmd(action, value);
    if (["text", "summary"].includes(action))
      resultText = `Source: ${source}\n\n${resultText}`;
    taskStatus = "Task complete. Review the output before using it.";
  } catch (e) {
    taskStatus = e.message;
  }
  updateTask();
}
$("#navigation").addEventListener("submit", (event) => {
  event.preventDefault();
  $("#address").blur();
  fire("navigate", $("#address").value);
});
$("#hero-search").addEventListener("submit", (event) => {
  event.preventDefault();
  fire("navigate", $("#hero-search input").value);
});
$("#new-tab").onclick = () => fire("new");
$(".wordmark").onclick = (event) => {
  event.preventDefault();
  fire("home");
};
$("#back").onclick = () => fire("back");
$("#forward").onclick = () => fire("forward");
$("#reload").onclick = () => fire(activeTab()?.loading ? "stop" : "reload");
$("#retry").onclick = () => fire("reload");
$("#bookmark").onclick = () => fire("bookmark");
$("#close-panel").onclick = () => fire("panel", "");
$("#open-assistant").onclick = $("#research-card").onclick = () =>
  fire("panel", "automation");
$("#all-bookmarks").onclick = () => fire("panel", "bookmarks");
$("#address").onfocus = () => $("#address").select();
$("#address").addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    $("#address").value = activeTab()?.url || "";
    $("#address").blur();
  }
});
document.querySelectorAll("[data-url]").forEach((b) => {
  b.onclick = () => open(b.dataset.url);
});
document.querySelectorAll("[data-panel]").forEach((b) => {
  b.onclick = () =>
    b.dataset.panel ? fire("panel", b.dataset.panel) : fire("home");
});
window.edglyb.onState(render);
window.edglyb.onFocusAddress(() => {
  $("#address").focus();
  $("#address").select();
});
cmd("state")
  .then(render)
  .catch(() => {});
