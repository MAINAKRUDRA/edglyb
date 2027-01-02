const { _electron: electron } = require("playwright-core");
const { mkdtemp, rm, mkdir, readFile } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
(async () => {
  const profile = await mkdtemp(path.join(tmpdir(), "edglyb-test-"));
  const server = http.createServer((req, res) => {
    if (req.url === "/download") {
      res.writeHead(200, {
        "Content-Type": "text/plain",
        "Content-Disposition": 'attachment; filename="report.txt"',
      });
      return res.end("Business report");
    }
    res.setHeader("Content-Type", "text/html");
    res.end(
      '<!doctype html><title>Research fixture</title><h1>Quarterly business report</h1><p>Revenue grew 12 percent.</p><a href="/next">Next</a>',
    );
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  let app;
  try {
    app = await electron.launch({
      executablePath: process.env.EDGLYB_TEST_BINARY || undefined,
      args: [
        ...(process.env.EDGLYB_TEST_BINARY ? [] : ["."]),
        ...(process.env.EDGLYB_HEADLESS ? ["--ozone-platform=headless", "--disable-gpu"] : []),
        ...(process.env.EDGLYB_TEST_NO_SANDBOX ? ["--no-sandbox"] : []),
      ],
      env: { ...process.env, EDGLYB_TEST_PROFILE: profile },
      timeout: 30000,
    });
    const page = await app.firstWindow();
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setSize(1440, 940),
    );
    await page.waitForSelector("h1");
    const command = (action, payload) =>
      page.evaluate(
        async ([action, payload]) => {
          const r = await window.edglyb.command(action, payload);
          if (!r.ok) throw new Error(r.error);
          return r.value;
        },
        [action, payload],
      );
    assert.equal((await command("state")).tabs.length, 1);
    await mkdir("test-results", { recursive: true });
    await page.screenshot({ path: "test-results/workspace.png" });
    await page.getByLabel("Search or enter a web address").fill(url);
    await page.getByLabel("Search or enter a web address").press("Enter");
    await page.waitForFunction(() =>
      document.querySelector("#tabs").textContent.includes("Research fixture"),
    );
    assert.match(await command("text"), /Quarterly business report/);
    const isolation = await app.evaluate(({ webContents }) => {
      const guest = webContents
        .getAllWebContents()
        .find((w) => w.getURL().startsWith("http://127.0.0.1"));
      return guest.executeJavaScript(
        "({node:typeof require,bridge:typeof window.edglyb})",
      );
    });
    assert.deepEqual(isolation, { node: "undefined", bridge: "undefined" });
    await command("bookmark");
    assert.equal((await command("state")).bookmarks.length, 1);
    await command("new");
    assert.equal((await command("state")).tabs.length, 2);
    await command("close", (await command("state")).active);
    assert.equal((await command("state")).tabs.length, 1);
    await command("navigate", url + "/next");
    await page.waitForFunction(() =>
      document.querySelector("#address").value.endsWith("/next"),
    );
    // The address field updates before Chromium commits navigation.
    let committed = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      committed = await app.evaluate(({ webContents }, expected) =>
        webContents.getAllWebContents().some(w =>
          w.getURL() === expected && !w.isLoading() && w.navigationHistory.canGoBack()), url + "/next");
      if (committed) break;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.equal(committed, true, "Next page must commit before Back");
    await command("back");
    await page.waitForFunction(
      () => !document.querySelector("#address").value.endsWith("/next"),
    );
    await command("panel", "automation");
    await page
      .getByRole("button", { name: "Extract visible page text" })
      .click();
    await page.waitForFunction(() =>
      document.querySelector("#task-output")?.textContent.includes("Quarterly"),
    );
    await command("settings", {
      search: "bing",
      restore: true,
      model: "llama3.2:3b",
    });
    const rejected = await page.evaluate(() =>
      window.edglyb.command("navigate", "javascript:alert(1)"),
    );
    assert.equal(rejected.ok, false);
    // Native dialogs are stubbed only in the test process; exercise real captures/exports/downloads.
    await app.evaluate(({ dialog }, dir) => {
      dialog.showSaveDialog = async (_win, options) => ({
        canceled: false,
        filePath: dir + "/" + options.defaultPath,
      });
    }, profile);
    assert.equal(await command("screenshot"), "Screenshot saved.");
    assert.equal(
      (await readFile(path.join(profile, "edglyb-capture.png")))
        .subarray(1, 4)
        .toString(),
      "PNG",
    );
    await command("export", "# Research\nBusiness fixture");
    assert.match(
      await readFile(path.join(profile, "edglyb-research.md"), "utf8"),
      /Business fixture/,
    );
    await app.evaluate(({ session }, dir) => {
      session
        .fromPartition("persist:edglyb-web")
        .on("will-download", (_e, item) =>
          item.setSavePath(dir + "/report.txt"),
        );
    }, profile);
    await command("navigate", url + "/download");
    await page.waitForFunction(async () =>
      (await window.edglyb.command("state")).value.downloads.some(
        (d) => d.status === "completed",
      ),
    );
    let report;
    for (let attempt = 0; attempt < 30; attempt++) {
      try { report = await readFile(path.join(profile, "report.txt"), "utf8"); break; }
      catch (error) { if (error.code !== "ENOENT") throw error; await new Promise((resolve) => setTimeout(resolve, 100)); }
    }
    assert.equal(report, "Business report");
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 0 });
    });
    assert.match(await command("summary"), /cancelled/);
    await command("clear-history");
    assert.equal((await command("state")).history.length, 0);
    const browsingTab = (await command("state")).active;
    await command("spaces-start", `${url}\n${url}/next`);
    for (let attempt = 0; attempt < 100; attempt++) {
      const jobs = (await command("state")).researchSpaces;
      if (jobs.length === 2 && jobs.every(job => job.status === "completed")) break;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    const background = await command("state");
    assert.equal(background.active, browsingTab);
    assert.equal(background.researchSpaces.length, 2);
    assert.match(background.researchSpaces[0].text, /Business report|Quarterly business report/, JSON.stringify(background.researchSpaces));
    await command("panel", "hub");
    assert.equal(await page.getByText("Inbox reader", {exact:true}).count(), 1);
    assert.equal(await page.getByText("Synced CRM contacts", {exact:true}).count(), 1);
    await page.getByText("Account setup",{exact:true}).click();
    assert.equal(await page.getByRole("button", {name:"Connect Gmail with Google",exact:true}).count(), 1);
    await page.getByText("Account setup",{exact:true}).click();
    const accountIsolation = await page.evaluate(async () => {
      const original = cmd, host = document.createElement("div"); document.body.append(host);
      let finishRead;
      try {
        cmd = async (_action, payload) => payload.action === "page"
          ? {messages:[{uid:1,validity:"42",folder:"INBOX",subject:"Fixture mail"}],page:0,hasMore:false,total:1}
          : new Promise(resolve => {finishRead=resolve;});
        renderInbox(host);host.querySelector("details").open=true;
        [...host.querySelectorAll("button")].find(b=>b.textContent==="Refresh messages").click();
        await new Promise(resolve=>setTimeout(resolve,0));
        [...host.querySelectorAll("button")].find(b=>b.textContent==="Fixture mail").click();
        const account=host.querySelector('[aria-label="Inbox account"]');account.value="gmail";account.dispatchEvent(new Event("change"));
        finishRead({subject:"Old account message",from:"sender@example.com",text:"Old account body",attachments:[]});
        await new Promise(resolve=>setTimeout(resolve,0));
        return !host.textContent.includes("Old account body");
      } finally {cmd=original;host.remove();}
    });
    assert.equal(accountIsolation,true,"An old inbox response must not cross an account switch");
    await page.getByLabel("Integration action").selectOption("agent.run");
    await page.getByLabel("prompt", {exact:true}).fill("Draft a sales plan");
    await page.getByRole("button", {name:"Add selected action to workflow",exact:true}).click();
    await page.getByLabel("workflowName", {exact:true}).fill("Sales assistant");
    await page.getByRole("button", {name:"Save workflow",exact:true}).click();
    await page.waitForFunction(() => document.querySelector("#panel-body").textContent.includes("Sales assistant"));
    assert.equal((await command("state")).hub.jobs.length, 1);
    assert.equal((await command("state")).hub.providers.find(p => p.id === "stripe").status, "not configured");
    await page.screenshot({path:"test-results/business-hub.png"});
    const workId = await command("create-profile", "Cosmo Work");
    await command("business-save", {type:"task",title:"Follow up lead",details:"Prepare proposal",status:"active"});
    assert.equal((await command("state")).business.length,1);
    assert.match(workId, /^[a-f0-9-]{36}$/);
    assert.equal((await command("state")).profileId, "default");
    await app.evaluate(async ({ session }, url) => {
      await session.fromPartition("persist:edglyb-web").cookies.set({ url, name: "personal_only", value: "yes" });
    }, url);
    await page.screenshot({ path: "test-results/research.png" });
    await app.close();
    app = null;
    const persisted = JSON.parse(
      require("node:fs").readFileSync(
        path.join(profile, "workspace.json"),
        "utf8",
      ),
    );
    assert.equal(persisted.bookmarks.length, 1);
    assert.equal(persisted.settings.search, "bing");
    assert.equal(persisted.tabs.length, 1);
    app = await electron.launch({
      args: [".", `--edglyb-profile=${workId}`, ...(process.env.EDGLYB_HEADLESS ? ["--ozone-platform=headless", "--disable-gpu"] : [])],
      env: { ...process.env, EDGLYB_TEST_PROFILE: profile },
      timeout: 30000,
    });
    const workPage = await app.firstWindow();
    await workPage.waitForSelector("#profile-button");
    const work = await workPage.evaluate(() => window.edglyb.command("state"));
    assert.equal(work.value.profileId, workId);
    assert.equal(work.value.bookmarks.length, 0);
    assert.equal(work.value.business.length, 0);
    assert.equal(work.value.hub.jobs.length, 0);
    assert.equal(work.value.history.length, 0);
    assert.equal(work.value.settings.search, "google");
    const workCookies = await app.evaluate(async ({ session }, [id, url]) =>
      session.fromPartition(`persist:edglyb-profile-${id}`).cookies.get({ url }), [workId, url]);
    assert.equal(workCookies.some((cookie) => cookie.name === "personal_only"), false);
    assert.equal(await workPage.locator("#profile-button").getAttribute("title"), "Profile: Cosmo Work");
    await app.close();
    app = null;
    assert.equal(JSON.parse(require("node:fs").readFileSync(path.join(profile, "workspace.json"), "utf8")).bookmarks.length, 1);
    console.log(
      "PASS: workspace, profiles, navigation, back, tabs, isolation, bookmarks, extraction, settings, unsafe URLs, history, persistence, PNG export, Markdown export, download, AI cancellation",
    );
  } finally {
    if (app) await app.close();
    server.close();
    await rm(profile, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
