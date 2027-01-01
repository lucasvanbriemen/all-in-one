// The AI connector: Rails sends chat messages here, Claude Code (running in the
// background, see claude.mjs) answers them, using the app's tools (tools.mjs).
//
//   POST /chat   { conversation, message, mode, token }  -> newline-delimited JSON events:
//                {type: "text", text} ... {type: "tool", name} ... {type: "done", reply, tools}
//                or {type: "error", error}
//                mode: "chat" (the app's AI page), "voice" (the speaker) or "announce"
//                (greetings and read-outs: spoken, and no tools, since it reads other people's messages)
//                or "portuguese" (the Portuguese tutor: talks only, no tools)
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
const MAX_CONVERSATIONS = 6;
const MODES = ["chat", "voice", "announce", "portuguese"];
// Modes that only talk: no tools into the app.
const TALK_ONLY = ["announce", "portuguese"];

// Without a secret it keeps running (so `foreman start` doesn't stop everything) but turns every chat down.
if (!SECRET) console.warn("AI_CONNECTOR_SECRET is not set: the AI is off until it's in .env (Rails needs the same value).");

const conversations = new Map(); // id -> { session, usedAt }

function sessionFor(id, mode, appToken) {
  let conversation = conversations.get(id);
  if (!conversation || !conversation.session.alive || conversation.mode !== mode) {
    conversation?.session.close();
    // Make room by closing the conversation that was used longest ago.
    if (conversations.size >= MAX_CONVERSATIONS) {
      const [oldestId, oldest] = [...conversations].sort(([, a], [, b]) => a.usedAt - b.usedAt)[0];
      oldest.session.close();
      conversations.delete(oldestId);
    }
    const session = new ClaudeSession({ systemPrompt: systemPrompt(mode), model: MODEL, appToken, tools: !TALK_ONLY.includes(mode) });
    conversation = { session, mode, usedAt: Date.now() };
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
  // token: the login of the person chatting; Claude's tools call the app with it.
  const { conversation, message, token, mode = "chat" } = await readJson(req);
  if (!conversation || !message?.trim()) return json(res, 400, { error: "conversation and message are required" });
  if (!MODES.includes(mode)) return json(res, 400, { error: `mode must be one of ${MODES.join(", ")}` });

  res.writeHead(200, { "Content-Type": "application/x-ndjson" });
  const send = event => res.write(`${JSON.stringify(event)}\n`);

  try {
    const reply = await sessionFor(String(conversation), mode, token).ask(withContext(message), send);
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
  if (!SECRET) return json(res, 503, { error: "The AI is off: AI_CONNECTOR_SECRET is not set" });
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
