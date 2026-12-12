import {spawn} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';

const PORT = Number(process.env.AI_PORT || 4004);
const HOST = process.env.HOST || '127.0.0.1';
const SECRET = process.env.AI_BRIDGE_SECRET;
const MODEL = process.env.AI_MODEL || null; // e.g. "haiku" for speed; empty = Claude Code's default model

// Claude Code runs in an empty folder, so it never sees project files or settings.
const WORKDIR = path.join(os.tmpdir(), 'ai-connector');

// Start a new conversation after this much silence.
const IDLE_RESET = 30 * 60_000;
// Give up on an answer that takes longer than this.
const ANSWER_TIMEOUT = 60_000;

const SYSTEM_PROMPT = `You are the assistant inside a personal home app, talking with the one person who lives there.
Your answers may be read aloud, so write the way you would speak:
- Answer in one or two short sentences, unless asked for more.
- Plain text only: no markdown, lists, headings or emoji.
- If you don't know something, such as live weather or the state of the house, say so instead of guessing.
Each message starts with the current time in a "Now:" line from the house; the user didn't type it.`;

// One long-running `claude -p` process in stream-json mode, like the prototype: no start-up delay per question,
// and Claude Code remembers the conversation itself. Uses the Claude Code login of the user running this.
const brain = {
  process: null,
  lines: null,
  lastQuestionAt: 0,
  queue: Promise.resolve(),

  start() {
    fs.mkdirSync(WORKDIR, {recursive: true});
    const args = [
      '-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
      '--include-partial-messages', '--no-session-persistence',
      '--system-prompt', SYSTEM_PROMPT, '--tools', '', '--setting-sources', '', '--strict-mcp-config',
    ];
    if (MODEL) args.push('--model', MODEL);

    const child = spawn('claude', args, {cwd: WORKDIR, stdio: ['pipe', 'pipe', 'inherit']});
    child.on('exit', code => {
      if (brain.process !== child) return; // stopped on purpose (reset, idle, error)
      brain.process = null;
      console.error(`claude exited unexpectedly (${code})`);
    });
    child.on('error', error => console.error('could not start claude:', error.message));

    brain.process = child;
    brain.lines = readline.createInterface({input: child.stdout})[Symbol.asyncIterator]();
  },

  stop() {
    brain.process?.kill();
    brain.process = null;
  },

  // Answers one question at a time; a second question waits for the first to finish.
  ask(text, onText) {
    const run = brain.queue.then(() => brain.askNow(text, onText));
    brain.queue = run.catch(() => {});
    return run;
  },

  async askNow(text, onText) {
    if (Date.now() - brain.lastQuestionAt > IDLE_RESET) brain.stop();
    brain.lastQuestionAt = Date.now();
    if (!brain.process) brain.start();

    const now = new Date().toLocaleString('en-GB', {timeZone: 'Europe/Amsterdam', dateStyle: 'full', timeStyle: 'short'});
    const message = {type: 'user', message: {role: 'user', content: `Now: ${now}\n\n${text}`}};
    brain.process.stdin.write(JSON.stringify(message) + '\n');

    const child = brain.process;
    const watchdog = setTimeout(() => child.kill(), ANSWER_TIMEOUT);
    try {
      while (true) {
        const {value: line, done} = await brain.lines.next();
        if (done) throw new Error('Claude Code stopped unexpectedly');

        let event;
        try { event = JSON.parse(line); } catch { continue; }

        if (event.type === 'stream_event') {
          const inner = event.event;
          if (inner.type === 'content_block_delta' && inner.delta.type === 'text_delta') onText(inner.delta.text);
        } else if (event.type === 'result') {
          if (event.is_error) throw new Error(String(event.result).slice(0, 200));
          return;
        }
      }
    } catch (error) {
      brain.stop(); // a half-read process is useless; the next question starts a fresh one
      throw error;
    } finally {
      clearTimeout(watchdog);
    }
  },
};

async function converse(text, response) {
  const send = line => response.write(JSON.stringify(line) + '\n');
  response.writeHead(200, {'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store'});

  let buffer = '';
  try {
    await brain.ask(text, piece => {
      buffer += piece;
      let match;
      while ((match = buffer.match(/^(.+?[.!?])\s+/s))) {
        send({type: 'sentence', text: match[1].trim()});
        buffer = buffer.slice(match[0].length);
      }
    });
    if (buffer.trim()) send({type: 'sentence', text: buffer.trim()});
    send({type: 'done'});
  } catch (error) {
    console.error('converse failed:', error.message);
    send({type: 'error'});
  }
  response.end();
}

async function readJson(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString() || '{}');
}

async function handleRequest(request, response) {
  const reply = (status, body) => {
    response.writeHead(status, {'Content-Type': 'application/json'});
    response.end(JSON.stringify(body));
  };

  if (request.headers['x-bridge-secret'] !== SECRET) return reply(401, {error: 'unauthorized'});

  const url = new URL(request.url, `http://${request.headers.host}`);
  switch (`${request.method} ${url.pathname}`) {
    case 'POST /converse': {
      const {text} = await readJson(request);
      if (!text?.trim()) return reply(400, {error: 'text is required'});
      return converse(text.trim(), response);
    }

    case 'POST /reset':
      brain.stop();
      brain.start(); // warm up, so the first question of the new chat is quick too
      return reply(200, {success: true});

    default:
      return reply(404, {error: 'not found'});
  }
}

http.createServer((request, response) => handleRequest(request, response).catch(error => {
  console.error('request failed:', error.message);
  if (response.headersSent) return response.end();
  response.writeHead(500, {'Content-Type': 'application/json'});
  response.end(JSON.stringify({error: error.message}));
})).listen(PORT, HOST, () => console.log(`ai-connector listening on http://${HOST}:${PORT}`));

brain.start();

const shutdown = () => { brain.stop(); process.exit(0); };
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
