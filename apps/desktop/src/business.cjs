"use strict";
const { randomUUID } = require("node:crypto");
const TYPES = ["task", "client", "note", "workflow", "campaign"];
function record(input) {
  if (!input || !TYPES.includes(input.type)) throw new Error("Choose a business category.");
  if (typeof input.title !== "string" || !input.title.trim() || input.title.length > 150) throw new Error("Enter a title of up to 150 characters.");
  if (typeof input.details !== "string" || input.details.length > 12000) throw new Error("Details must be under 12,000 characters.");
  return { id: typeof input.id === "string" && /^[a-f0-9-]{36}$/.test(input.id) ? input.id : randomUUID(), type: input.type, title: input.title.trim(), details: input.details, status: ["planned", "active", "done"].includes(input.status) ? input.status : "planned", updated: Date.now() };
}
function cleanBusiness(value) {
  return (Array.isArray(value) ? value : []).slice(0,500).flatMap(item => { try { return [record(item)]; } catch { return []; } });
}
module.exports = { TYPES, record, cleanBusiness };
