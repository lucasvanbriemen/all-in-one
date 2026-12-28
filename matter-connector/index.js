import { logLines } from "./log.js"
import http from "node:http";
import { devices, disconnect, nodeStates, pair } from "./devices.js"
import { UnsupportedChange } from "./device.js"
import { isMac, wake } from "./wake.js"
import { startFrame } from "./frame.js"
import { isWav, play } from "./speaker.js"

const PORT = 4003;
const MAX_SOUND = 20 * 1024 * 1024; // about seven minutes of speech

// The keys a change may contain; anything else in a request body is ignored.
const CHANGE_KEYS = ["on", "brightness", "hex", "mireds", "setpoint", "mode"];

// Each device gets its own queue, so a slow lamp doesn't hold up the others.
// While a change is being sent, newer ones are merged into one, so dragging a
// slider never makes the lamp fall behind: it only ever gets the latest value.
// queues[deviceId] = { pendingChanges, isBusy }
const queues = {};

const ROUTES = [
  // GET /devices: every device with its kind and current state, from memory.
  { method: "GET", path: /^\/devices$/, handler: (req, res) => jsonResponse(res, 200, { devices: Object.values(devices) }) },
  // POST /devices/:id { on, brightness, hex, mireds, setpoint, mode }
  { method: "POST", path: /^\/devices\/([^/]+)$/, handler: (req, res, id) => changeDevices(req, res, [decodeURIComponent(id)]) },
  // POST /devices { ids: [...], ...change }: rooms, scenes and automations.
  { method: "POST", path: /^\/devices$/, handler: (req, res) => changeDevices(req, res, null) },
  // POST /wake { mac }: Wake-on-LAN for the Jarvis PC (Assistant::Pc in Rails).
  { method: "POST", path: /^\/wake$/, handler: (req, res) => wakeComputer(req, res) },
  // POST /play, a WAV file: what Jarvis says (Assistant::Speaker in Rails).
  { method: "POST", path: /^\/play$/, handler: (req, res) => playSound(req, res) },
  // GET /logs: the bridge's last printed lines, newest last (failed commands show up here).
  { method: "GET", path: /^\/logs$/, handler: (req, res) => jsonResponse(res, 200, { lines: logLines }) },
  // GET /nodes: each paired node's connection state (Connected, Reconnecting, ...).
  { method: "GET", path: /^\/nodes$/, handler: (req, res) => jsonResponse(res, 200, { nodes: nodeStates() }) },
  // Kept for the server's health check (lib/server_data.rb).
  { method: "GET", path: /^\/status$/, handler: (req, res) => jsonResponse(res, 200, { status: "ok", devices: Object.values(devices) }) },
  // GET /pair?code=<manual pairing code>. Takes 10-60s while the device is commissioned.
  { method: "GET", path: /^\/pair$/, handler: (req, res) => pairDevice(req, res) },
];

function jsonResponse(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
}

const server = http.createServer((req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;

  for (const route of ROUTES) {
    const match = route.method === req.method && path.match(route.path);
    if (match) return route.handler(req, res, ...match.slice(1));
  }
  jsonResponse(res, 404, { error: "Not Found" });
});

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}/`);
});

// The Frame TV picture, every 5 minutes (see frame.js).
startFrame();

process.on("SIGINT", async () => {
  await disconnect();
  process.exit(0);
});

async function readJson(req) {
  const body = [];
  for await (const chunk of req) body.push(chunk);
  return JSON.parse(Buffer.concat(body).toString() || "{}");
}

async function changeDevices(req, res, ids) {
  let data;
  try {
    data = await readJson(req);
  } catch {
    return jsonResponse(res, 400, { error: "Body isn't valid JSON" });
  }

  ids ??= Array.isArray(data.ids) ? data.ids.map(String) : [];
  const change = Object.fromEntries(CHANGE_KEYS.filter(key => data[key] != null).map(key => [key, data[key]]));

  const unknown = ids.filter(id => !devices[id]);
  if (unknown.length) return jsonResponse(res, 404, { error: `Unknown device ${unknown.join(", ")}` });

  try {
    ids.forEach(id => devices[id].checkChange(change));
  } catch (error) {
    if (!(error instanceof UnsupportedChange)) throw error;
    return jsonResponse(res, 422, { error: error.message });
  }

  ids.forEach(id => addPendingChange(id, change));
  jsonResponse(res, 202, { status: "queued", devices: ids });
}

function addPendingChange(deviceId, change) {
  const queue = queues[deviceId] ??= { pendingChanges: null, isBusy: false };
  queue.pendingChanges = { ...queue.pendingChanges, ...change };
  if (!queue.isBusy) applyPending(deviceId);
}

async function applyPending(deviceId) {
  const queue = queues[deviceId];
  queue.isBusy = true;
  try {
    while (queue.pendingChanges) {
      const change = queue.pendingChanges;
      queue.pendingChanges = null;
      await devices[deviceId].apply(change);
    }
  } catch (error) {
    console.error(`Failed to update device ${deviceId}:`, error.message);
  } finally {
    queue.isBusy = false;
  }
}

async function wakeComputer(req, res) {
  let mac;
  try {
    ({ mac } = await readJson(req));
  } catch {
    return jsonResponse(res, 400, { error: "Body isn't valid JSON" });
  }
  if (!isMac(mac)) return jsonResponse(res, 422, { error: "mac must look like 00:11:22:33:44:55" });

  try {
    jsonResponse(res, 202, { status: "sent", networks: await wake(mac) });
  } catch (error) {
    console.error("Wake-up failed:", error.message);
    jsonResponse(res, 500, { error: `Wake-up failed: ${error.message}` });
  }
}

async function playSound(req, res) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= MAX_SOUND) chunks.push(chunk);
  }
  if (size > MAX_SOUND) return jsonResponse(res, 413, { error: "That sound is too long" });

  const audio = Buffer.concat(chunks);
  if (!isWav(audio)) return jsonResponse(res, 422, { error: "Send a WAV file" });

  play(audio);
  jsonResponse(res, 202, { status: "queued" });
}

async function pairDevice(req, res) {
  const code = new URL(req.url, "http://localhost").searchParams.get("code");
  if (!code) return jsonResponse(res, 400, { error: "Missing ?code=" });

  try {
    const result = await pair(code);
    jsonResponse(res, 200, { status: "paired", ...result });
  } catch (error) {
    console.error("Pairing failed:", error.message);
    jsonResponse(res, 500, { error: `Pairing failed: ${error.message}` });
  }
}
