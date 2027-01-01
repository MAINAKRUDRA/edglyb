const { spawn } = require("node:child_process");
const { mkdtemp, rm } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function connect(url) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  let id = 0;
  const pending = new Map();
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    const p = pending.get(message.id);
    if (!p) return;
    clearTimeout(p.timer);
    pending.delete(message.id);
    message.error
      ? p.reject(new Error(JSON.stringify(message.error)))
      : p.resolve(message.result);
  });
  return {
    close: () => socket.close(),
    send: (method, params) =>
      new Promise((resolve, reject) => {
        const request = ++id;
        const timer = setTimeout(() => {
          pending.delete(request);
          reject(new Error(`${method} timed out`));
        }, 10000);
        pending.set(request, { resolve, reject, timer });
        socket.send(JSON.stringify({ id: request, method, params }));
      }),
  };
}
(async () => {
  const binary = process.env.EDGLYB_TEST_BINARY;
  if (!binary)
    throw new Error(
      "Set EDGLYB_TEST_BINARY to the unpacked application executable.",
    );
  const profile = await mkdtemp(path.join(tmpdir(), "edglyb-package-"));
  const server = http.createServer((_req, res) => {
    res.setHeader("Content-Type", "text/html");
    res.end(
      "<title>Packaged browser fixture</title><h1>Business research</h1>",
    );
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  // Debugging and no-sandbox are test-process flags only, never production defaults.
  const child = spawn(
    binary,
    [
      "--remote-debugging-port=0",
      "--ozone-platform=headless",
      "--disable-gpu",
      "--no-sandbox",
    ],
    {
      env: { ...process.env, EDGLYB_TEST_PROFILE: profile },
      stdio: ["ignore", "ignore", "pipe"],
    },
  );
  let cdp;
  try {
    const endpoint = await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () =>
          reject(
            new Error("Packaged application did not expose a test endpoint"),
          ),
        30000,
      );
      let output = "";
      child.stderr.on("data", (data) => {
        output += data;
        const match = output.match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (match) {
          clearTimeout(timer);
          resolve(match[1]);
        }
      });
      child.once("error", (error) => {
        clearTimeout(timer);
        reject(error);
      });
      child.once("exit", (code) => {
        clearTimeout(timer);
        reject(new Error(`Application exited: ${code}`));
      });
    });
    const base = endpoint.replace("ws:", "http:").split("/devtools/")[0];
    let target;
    for (let attempt = 0; attempt < 100; attempt++) {
      target = (
        await (
          await fetch(base + "/json/list", {
            signal: AbortSignal.timeout(5000),
          })
        ).json()
      ).find((p) => p.url.includes("index.html"));
      if (target) break;
      await delay(100);
    }
    assert.ok(target, "Packaged local UI target exists");
    cdp = await connect(target.webSocketDebuggerUrl);
    const evaluate = async (expression) => {
      const r = await cdp.send("Runtime.evaluate", {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (r.exceptionDetails)
        throw new Error(JSON.stringify(r.exceptionDetails));
      return r.result.value;
    };
    for (let attempt = 0; attempt < 100; attempt++) {
      if (await evaluate("!!window.edglyb")) break;
      await delay(100);
    }
    const command = (action, value) =>
      evaluate(
        `window.edglyb.command(${JSON.stringify(action)},${JSON.stringify(value) ?? "null"})`,
      );
    assert.equal((await command("state")).ok, true);
    assert.equal(
      (await command("navigate", `http://127.0.0.1:${server.address().port}`))
        .ok,
      true,
    );
    let loaded = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      const s = (await command("state")).value;
      if (
        s.tabs.some((t) => t.title === "Packaged browser fixture" && !t.loading)
      ) {
        loaded = true;
        break;
      }
      await delay(100);
    }
    assert.ok(loaded, "Packaged web content navigates");
    const text = await command("text");
    assert.equal(text.ok, true);
    assert.match(text.value, /Business research/);
    console.log(
      "PASS: packaged Edglyb launches, loads its trusted UI and preload, navigates, and extracts page text",
    );
  } finally {
    cdp?.close();
    child.kill();
    server.close();
    await new Promise((resolve) =>
      child.exitCode !== null ? resolve() : child.once("exit", resolve),
    );
    await rm(profile, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
