const test = require("node:test");
const assert = require("node:assert/strict");
const {
  webURL,
  destination,
  cleanStore,
  settings,
} = require("../src/policy.cjs");
test("address bar resolves domains, searches, and local development servers", () => {
  assert.equal(destination("example.com/report"), "https://example.com/report");
  assert.equal(destination("localhost:3000"), "http://localhost:3000/");
  assert.equal(
    destination("business strategy"),
    "https://www.google.com/search?q=business%20strategy",
  );
  assert.equal(destination("example.com:8443"), "https://example.com:8443/");
  assert.equal(destination(""), null);
});
test("navigation rejects executable schemes and credential-bearing addresses", () => {
  for (const url of [
    "javascript:alert(1)",
    "file:///etc/passwd",
    "data:text/html,hello",
    "https://user:pass@example.com",
    "vbscript:msgbox(1)",
  ]) {
    assert.equal(webURL(url), null);
    assert.throws(() => destination(url));
  }
  assert.throws(() => destination("a".repeat(9000)));
});
test("corrupted persisted data cannot introduce unsafe links or unbounded history", () => {
  const result = cleanStore({
    bookmarks: [
      { url: "javascript:alert(1)" },
      { url: "https://example.com", title: "<script>x</script>" },
    ],
    tabs: ["file:///tmp/a", "https://example.org"],
    history: Array.from({ length: 1100 }, () => ({
      url: "https://example.com",
    })),
  });
  assert.equal(result.bookmarks.length, 1);
  assert.equal(result.history.length, 1000);
  assert.deepEqual(result.tabs, ["https://example.org/"]);
});
test("settings use explicit supported values and keep restore opt-in", () => {
  assert.deepEqual(
    settings({ search: "__proto__", model: "bad model; rm", restore: "true" }),
    { search: "google", restore: false, model: "llama3.2:3b" },
  );
});
