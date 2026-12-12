// Claude Code running in the background as the brain: one `claude -p` process per
// conversation, kept alive and fed in stream-json, so it uses the Claude Code login on
// this machine (no API key) and remembers the conversation itself.
// Same approach as the voice prototype's brain.py.
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

import { TOOLS } from "./tools/index.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
// An empty folder, so Claude Code has no project files to look at.
const WORKDIR = path.join(os.tmpdir(), "aio-ai");
// One answer may use a few tools, but never takes this long.
const ANSWER_TIMEOUT_MS = 120_000;

const SERVER = "aio";
const ALLOWED_TOOLS = TOOLS.map(tool => `mcp__${SERVER}__${tool.name}`);

// The MCP config goes in a file only this user can read, because it holds the login token.
function writeMcpConfig(appToken) {
  const file = path.join(WORKDIR, `mcp-${crypto.randomUUID()}.json`);
  const config = {
    mcpServers: {
      [SERVER]: {
        type: "stdio",
        command: process.execPath,
        args: [`--env-file-if-exists=${path.join(HERE, "..", ".env")}`, path.join(HERE, "mcp.mjs")],
        env: appToken ? { AI_APP_TOKEN: appToken } : {},
      },
    },
  };
  fs.writeFileSync(file, JSON.stringify(config), { mode: 0o600 });
  return file;
}

export class ClaudeSession {
  // tools: false gives a Claude that can only talk (the announcer, which reads other people's messages).
  constructor({ systemPrompt, model, appToken, tools = true }) {
    fs.mkdirSync(WORKDIR, { recursive: true, mode: 0o700 });
    this.mcpConfig = tools ? writeMcpConfig(appToken) : null;

    const args = [
      "-p",
      "--input-format", "stream-json",
      "--output-format", "stream-json",
      "--verbose",
      "--include-partial-messages",
      "--no-session-persistence",
      "--system-prompt", systemPrompt,
      "--tools", "", // no Bash, files or web: only the app's tools
      "--setting-sources", "",
      "--strict-mcp-config",
    ];
    if (this.mcpConfig) args.push("--mcp-config", this.mcpConfig, "--allowedTools", ALLOWED_TOOLS.join(","));
    if (model) args.push("--model", model);

    this.process = spawn(process.env.CLAUDE_BIN || "claude", args, { cwd: WORKDIR, stdio: ["pipe", "pipe", "pipe"] });
    this.exited = false;
    this.stderr = "";
    this.process.stderr.on("data", chunk => { this.stderr = (this.stderr + chunk).slice(-2000); });
    this.process.on("exit", () => {
      this.exited = true;
      if (this.mcpConfig) fs.rmSync(this.mcpConfig, { force: true });
      this.current?.fail(new Error(`Claude Code stopped: ${this.stderr.trim() || "no output"}`));
    });
    this.process.on("error", error => {
      this.exited = true;
      if (this.mcpConfig) fs.rmSync(this.mcpConfig, { force: true });
      this.current?.fail(error);
    });

    readline.createInterface({ input: this.process.stdout }).on("line", line => this.onLine(line));
    this.queue = Promise.resolve();
    this.current = null;
  }

  get alive() {
    return !this.exited;
  }

  close() {
    if (this.exited) return;
    this.process.stdin.end();
    setTimeout(() => this.process.kill(), 3000).unref();
  }

  // Asks one question. onEvent gets {type: "text", text} while Claude writes and
  // {type: "tool", name} when it uses a tool. Resolves with the whole reply.
  ask(text, onEvent = () => {}) {
    const run = () => new Promise((resolve, reject) => {
      if (this.exited) return reject(new Error("Claude Code isn't running"));

      const reply = { text: "", tools: [] };
      const timer = setTimeout(() => {
        this.process.kill(); // a half-read process is useless; the next question starts a fresh one
        fail(new Error("Claude took too long to answer"));
      }, ANSWER_TIMEOUT_MS);

      const finish = result => {
        clearTimeout(timer);
        this.current = null;
        resolve(result);
      };
      const fail = error => {
        clearTimeout(timer);
        this.current = null;
        reject(error);
      };

      this.current = { reply, onEvent, finish, fail };
      const message = { type: "user", message: { role: "user", content: text } };
      this.process.stdin.write(`${JSON.stringify(message)}\n`);
    });

    // One question at a time per conversation.
    const answer = this.queue.then(run, run);
    this.queue = answer.catch(() => {});
    return answer;
  }

  onLine(line) {
    const current = this.current;
    if (!current) return;

    let event;
    try {
      event = JSON.parse(line);
    } catch {
      return;
    }

    if (event.type === "stream_event") {
      const inner = event.event;
      if (inner?.type === "content_block_delta" && inner.delta?.type === "text_delta") {
        current.reply.text += inner.delta.text;
        current.onEvent({ type: "text", text: inner.delta.text });
      } else if (inner?.type === "content_block_start" && inner.content_block?.type === "tool_use") {
        const name = inner.content_block.name.replace(`mcp__${SERVER}__`, "");
        current.reply.tools.push(name);
        current.onEvent({ type: "tool", name });
        // Text before and after a tool call are separate thoughts.
        if (current.reply.text && !current.reply.text.endsWith("\n")) current.reply.text += "\n\n";
      }
    } else if (event.type === "result") {
      if (event.is_error) {
        current.fail(new Error(String(event.result ?? "Claude Code reported an error").slice(0, 300)));
      } else {
        current.finish({ ...current.reply, text: current.reply.text.trim(), model: Object.keys(event.modelUsage ?? {}).join(",") });
      }
    }
  }
}
