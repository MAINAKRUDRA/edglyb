"use strict";
const { cleanBusiness } = require("./business.cjs");
const SEARCH = {
  duckduckgo: "https://duckduckgo.com/?q=",
  google: "https://www.google.com/search?q=",
  bing: "https://www.bing.com/search?q=",
};
function webURL(value) {
  if (typeof value !== "string" || value.length > 8192) return null;
  try {
    const u = new URL(value);
    if (!["http:", "https:"].includes(u.protocol) || u.username || u.password)
      return null;
    return u.href;
  } catch {
    return null;
  }
}
function destination(input, engine = "google") {
  if (typeof input !== "string" || input.length > 8192)
    throw new Error("Enter a shorter address.");
  const value = input.trim();
  if (!value) return null;
  if (
    /^[a-z][a-z\d+.-]*:/i.test(value) &&
    !/^localhost:\d/i.test(value) &&
    !/^[\w.-]+\.\w+:\d/.test(value)
  ) {
    const url = webURL(value);
    if (!url)
      throw new Error("Only HTTP and HTTPS web addresses are supported.");
    return url;
  }
  if (
    !/\s/.test(value) &&
    (/^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(value) ||
      value.includes("."))
  ) {
    const url = webURL(
      (/^(localhost|127\.0\.0\.1)(:|\/|$)/.test(value)
        ? "http://"
        : "https://") + value,
    );
    if (url) return url;
  }
  return (SEARCH[engine] || SEARCH.google) + encodeURIComponent(value);
}
function settings(input = {}) {
  return {
    search: Object.hasOwn(SEARCH, input.search) ? input.search : "google",
    restore: input.restore === true,
    model:
      typeof input.model === "string" &&
      /^[a-zA-Z0-9_.:/-]{1,100}$/.test(input.model)
        ? input.model
        : "llama3.2:3b",
  };
}
function cleanRecords(records, limit) {
  return (Array.isArray(records) ? records : [])
    .filter((x) => x && webURL(x.url))
    .slice(0, limit)
    .map((x) => ({
      url: webURL(x.url),
      title: String(x.title || x.url).slice(0, 300),
      at: Number(x.at) || 0,
    }));
}
function cleanStore(data = {}) {
  return {
    business: cleanBusiness(data.business),
    settings: settings(data.settings),
    bookmarks: cleanRecords(data.bookmarks, 500),
    history: cleanRecords(data.history, 1000),
    tabs: (Array.isArray(data.tabs) ? data.tabs : [])
      .map(webURL)
      .filter(Boolean)
      .slice(0, 20),
    bloodPath: typeof data.bloodPath === "string" ? data.bloodPath : "",
  };
}
module.exports = { webURL, destination, settings, cleanStore };
