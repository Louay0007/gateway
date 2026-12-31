#!/usr/bin/env node
// GhostCLI-compatible chat <-> Penpot MCP bridge.
//
// Chain: GhostCLI OpenAI-compatible endpoint (tool calling)
//          -> Penpot MCP server (Streamable HTTP)
//            -> penpot-mcp plugin in the open Penpot tab
//
// Usage:
//   node penpot/ai-bridge.mjs "List the pages in this file"
//   node penpot/ai-bridge.mjs --list-tools
//
// Env (defaults read from ../.env when present):
//   GHOSTCLI_BASE_URL default $UPSTREAM_BASE_URL  e.g. https://ghostcli.cloud/v1
//   GHOSTCLI_API_KEY   default $UPSTREAM_API_KEY
//   GHOSTCLI_MODEL     default claude-opus-5-6
//   PENPOT_MCP_URL     default http://localhost:4401/mcp
//                      remote (with key): http://localhost:9001/mcp/stream?userToken=<key>

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const env = { ...process.env };
try {
  for (const line of readFileSync(path.join(here, "..", ".env"), "utf8").split("\n")) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m && env[m[1]] === undefined) env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
  }
} catch {}

const BASE = (env.GHOSTCLI_BASE_URL || env.UPSTREAM_BASE_URL || "").replace(/\/$/, "");
const KEY = env.GHOSTCLI_API_KEY || env.UPSTREAM_API_KEY || "";
const MODEL = env.GHOSTCLI_MODEL || "claude-opus-5-6";
const MCP_URL = env.PENPOT_MCP_URL || "http://localhost:4401/mcp";

if (!BASE || !KEY) {
  console.error("set GHOSTCLI_BASE_URL/GHOSTCLI_API_KEY (or UPSTREAM_*) in env or .env");
  process.exit(2);
}

// ---------- MCP streamable-HTTP client ----------
let mcpSession = null;
let nextId = 1;

function parseSse(text) {
  const out = [];
  for (const block of text.split(/\n\n+/)) {
    const data = block.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("\n");
    if (data) out.push(JSON.parse(data));
  }
  return out;
}

async function mcp(method, params, notification = false) {
  const body = { jsonrpc: "2.0", method, ...(notification ? {} : { id: nextId++ }), params: params ?? {} };
  const headers = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    "mcp-protocol-version": "2025-03-26",
  };
  if (mcpSession) headers["mcp-session-id"] = mcpSession;
  const res = await fetch(MCP_URL, { method: "POST", headers, body: JSON.stringify(body) });
  const sid = res.headers.get("mcp-session-id");
  if (sid) mcpSession = sid;
  if (notification) return null;
  if (!res.ok) throw new Error(`MCP ${method} -> ${res.status} ${await res.text()}`);
  const ct = res.headers.get("content-type") || "";
  const raw = await res.text();
  const msgs = ct.includes("text/event-stream") ? parseSse(raw) : [JSON.parse(raw)];
  const hit = msgs.find((m) => m.id === body.id) ?? msgs[0];
  if (hit?.error) throw new Error(`MCP ${method}: ${JSON.stringify(hit.error)}`);
  return hit?.result;
}

async function mcpInit() {
  await mcp("initialize", {
    protocolVersion: "2025-03-26",
    capabilities: {},
    clientInfo: { name: "zaino-ai-bridge", version: "0.1.0" },
  });
  await mcp("notifications/initialized", {}, true);
}

// ---------- GhostCLI (OpenAI chat completions, tools) ----------
async function chat(messages, tools) {
  const res = await fetch(`${BASE}/chat/completions`, {
    method: "POST",
    headers: { authorization: `Bearer ${KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, messages, tools, tool_choice: "auto", temperature: 0.2, max_tokens: 4096 }),
  });
  const raw = await res.text();
  if (!res.ok) throw new Error(`GhostCLI ${res.status}: ${raw.slice(0, 500)}`);
  return JSON.parse(raw);
}

// ---------- run ----------
const args = process.argv.slice(2);

await mcpInit();
const listed = await mcp("tools/list", {});
const tools = (listed.tools ?? []).map((t) => ({
  type: "function",
  function: { name: t.name, description: t.description ?? "", parameters: t.inputSchema ?? { type: "object", properties: {} } },
}));

if (args.includes("--list-tools")) {
  for (const t of tools) console.log(t.function.name, "-", t.function.description.split("\n")[0].slice(0, 100));
  console.log(`\n${tools.length} tools from ${MCP_URL}`);
  process.exit(0);
}

const prompt = args.join(" ").trim();
if (!prompt) {
  console.error('usage: node penpot/ai-bridge.mjs "your prompt"  [--list-tools]');
  process.exit(2);
}

const system = `You are a design assistant driving a self-hosted Penpot instance through its MCP server.
Call Penpot tools to read or edit the file connected in the user's browser tab. Start with read-only tools
when unsure. If a tool reports no connected session, tell the user to open a Penpot file and click MCP -> Connect.
Keep answers short and concrete.`;

const messages = [
  { role: "system", content: system },
  { role: "user", content: prompt },
];

for (let round = 0; round < 12; round++) {
  const resp = await chat(messages, tools);
  const msg = resp.choices?.[0]?.message;
  if (!msg) throw new Error("empty completion: " + JSON.stringify(resp).slice(0, 400));
  messages.push(msg);

  const calls = msg.tool_calls ?? [];
  if (!calls.length) {
    process.stdout.write((msg.content ?? "") + "\n");
    break;
  }
  for (const call of calls) {
    const name = call.function.name;
    let input = {};
    try { input = call.function.arguments ? JSON.parse(call.function.arguments) : {}; } catch { input = {}; }
    process.stderr.write(`-> ${name}\n`);
    let result;
    try {
      result = await mcp("tools/call", { name, arguments: input });
    } catch (err) {
      result = { content: [{ type: "text", text: String(err.message ?? err) }], isError: true };
    }
    const parts = result?.content ?? [];
    const text = parts.map((c) => (c.type === "text" ? c.text : `[${c.type} ${c.mimeType ?? ""}]`)).join("\n");
    messages.push({ role: "tool", tool_call_id: call.id, content: text || "(no output)" });
    // MCP image results (export_shape PNG) are not valid inside a `tool` message for every
    // OpenAI-compatible upstream, so re-attach them as a user message with a data URL.
    const images = parts.filter((c) => c.type === "image" && c.data);
    if (images.length) {
      messages.push({
        role: "user",
        content: [
          { type: "text", text: `Result of ${name} (image below):` },
          ...images.map((c) => ({
            type: "image_url",
            image_url: { url: `data:${c.mimeType || "image/png"};base64,${c.data}` },
          })),
        ],
      });
    }
  }
}
