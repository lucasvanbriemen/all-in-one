// The AI connector: Rails sends chat messages here, Claude Code (running in the
// background, see claude.mjs) answers them, using the app's tools (tools.mjs).
//
//   POST /chat   { conversation, message }  -> newline-delimited JSON events:
//                {type: "text", text} ... {type: "tool", name} ... {type: "done", reply, tools}
//                or {type: "error", error}
//   POST /reset  { conversation }           -> forgets that conversation
//   GET  /health
//
// Only Rails talks to it (127.0.0.1), and every request needs X-Connector-Secret.
import crypto from "node:crypto";
import http from "node:http";

import { ClaudeSession } from "./claude.mjs";
import { systemPrompt, withContext } from "./prompt.mjs";

const PORT = Number(process.env.AI_CONNECTOR_PORT || 4004);
const HOST = process.env.AI_CONNECTOR_HOST || "127.0.0.1";
const SECRET = process.env.AI_CONNECTOR_SECRET;
const MODEL = process.env.AI_MODEL || null; // null: Claude Code's own default model

// A conversation nobody has used for this long is closed, and its Claude Code process with it.
const IDLE_MS = 30 * 60_000;
const MAX_CONVERSATIONS = 5;

if (!SECRET) {
  console.error("AI_CONNECTOR_SECRET is not set; refusing to start.");
  process.exit(1);
}

const conversations = new Map(); // id -> { session, usedAt }

function sessionFor(id) {
  let conversation = conversations.get(id);
  if (!conversation || !conversation.session.alive) {
    conversation?.session.close();
    // Make room by closing the conversation that was used longest ago.
    if (conversations.size >= MAX_CONVERSATIONS) {
      const [oldestId, oldest] = [...conversations].sort(([, a], [, b]) => a.usedAt - b.usedAt)[0];
      oldest.session.close();
      conversations.delete(oldestId);
    }
    conversation = { session: new ClaudeSession({ systemPrompt: systemPrompt(), model: MODEL }), usedAt: Date.now() };
    conversations.set(id, conversation);
  }
  conversation.usedAt = Date.now();
  return conversation.session;
}

function forget(id) {
  conversations.get(id)?.session.close();
  conversations.delete(id);
}

setInterval(() => {
  for (const [id, conversation] of conversations) {
    if (Date.now() - conversation.usedAt > IDLE_MS) forget(id);
  }
}, 60_000).unref();

function json(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString() || "{}");
}

function authorized(req) {
  const given = Buffer.from(String(req.headers["x-connector-secret"] ?? ""));
  const expected = Buffer.from(SECRET);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

async function chat(req, res) {
  const { conversation, message } = await readJson(req);
  if (!conversation || !message?.trim()) return json(res, 400, { error: "conversation and message are required" });

  res.writeHead(200, { "Content-Type": "application/x-ndjson" });
  const send = event => res.write(`${JSON.stringify(event)}\n`);

  try {
    const reply = await sessionFor(String(conversation)).ask(withContext(message), send);
    send({ type: "done", reply: reply.text, tools: reply.tools, model: reply.model });
  } catch (error) {
    forget(String(conversation)); // the next message starts a fresh Claude Code process
    send({ type: "error", error: error.message });
  }
  res.end();
}

const server = http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");

  if (req.method === "GET" && pathname === "/health") return json(res, 200, { ok: true, conversations: conversations.size });
  if (!authorized(req)) return json(res, 401, { error: "Unauthorized" });

  try {
    if (req.method === "POST" && pathname === "/chat") return await chat(req, res);
    if (req.method === "POST" && pathname === "/reset") {
      forget(String((await readJson(req)).conversation));
      return json(res, 200, { ok: true });
    }
    json(res, 404, { error: "Not Found" });
  } catch (error) {
    if (!res.headersSent) json(res, 400, { error: error.message });
    else res.end();
  }
});

server.listen(PORT, HOST, () => console.log(`AI connector on http://${HOST}:${PORT}`));

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    for (const id of conversations.keys()) forget(id);
    process.exit(0);
  });
}
