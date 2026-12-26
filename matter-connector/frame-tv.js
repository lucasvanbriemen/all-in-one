// Talks to a Samsung Frame TV's art mode over its local API (port 8002): upload a picture, show it,
// and remove the one before it, so the TV's art storage doesn't fill up.
//
// The first connection pops up an "Allow" prompt on the TV. The token it hands out is kept in
// storage/frame/token, so later updates connect without asking.
import crypto from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import net from "node:net";
import path from "node:path";
import tls from "node:tls";
import { fileURLToPath } from "node:url";

export const PORT = 8002;
const CLIENT_NAME = Buffer.from("Frame picture").toString("base64");
const STORAGE = path.join(path.dirname(fileURLToPath(import.meta.url)), "storage", "frame");
const TOKEN_FILE = path.join(STORAGE, "token");
const LAST_FILE = path.join(STORAGE, "last-picture");

// Resolves to false, without uploading, when the TV isn't in art mode. With `at` (ms) the uploaded
// picture is only switched to at that moment.
export async function showOnFrame(ip, picturePath, { at = 0 } = {}) {
  if (!ip) throw new Error("FRAME_TV_IP isn't set");
  const picture = await readFile(picturePath);
  const token = await readFile(TOKEN_FILE, "utf8").then(text => text.trim(), () => "");

  let tv;
  try {
    tv = await TvSocket.connect(ip, `/api/v2/channels/com.samsung.art-app?name=${CLIENT_NAME}${token ? `&token=${token}` : ""}`);
  } catch (error) {
    throw new Error(`can't reach the TV at ${ip} (${error.message}); is it on?`);
  }

  try {
    // Without a token the TV waits for someone to press Allow, so give that a minute.
    const hello = await tv.waitFor(m => m.event === "ms.channel.connect" || m.event === "ms.channel.unauthorized", token ? 15_000 : 60_000);
    if (hello.event === "ms.channel.unauthorized") throw new Error("the TV refused the connection (press Allow on the TV, or remove storage/frame/token and try again)");
    if (hello.data?.token && hello.data.token !== token) {
      await mkdir(STORAGE, { recursive: true });
      await writeFile(TOKEN_FILE, hello.data.token);
    }
    await tv.waitFor(m => m.event === "ms.channel.ready", 5_000).catch(() => {}); // not every model sends it

    const status = await artRequest(tv, { request: "get_artmode_status" }, "get_artmode_status");
    if (status.value !== "on") return false;

    const contentId = await upload(tv, picture);

    if (at > Date.now()) await new Promise(resolve => setTimeout(resolve, at - Date.now()));
    await artRequest(tv, { request: "select_image", content_id: contentId, show: true }, "image_selected").catch(() => {});
    // Deleting the old picture while the TV is still changing over makes it flash one of its own.
    await new Promise(resolve => setTimeout(resolve, 3_000));

    const previous = await readFile(LAST_FILE, "utf8").then(text => text.trim(), () => "");
    if (previous && previous !== contentId) {
      artRequest(tv, { request: "delete_image_list", content_id_list: [{ content_id: previous }] });
    }
    await mkdir(STORAGE, { recursive: true });
    await writeFile(LAST_FILE, contentId);

    await new Promise(resolve => setTimeout(resolve, 1_500)); // let the last requests go out
    return true;
  } finally {
    tv.close();
  }
}

// send_image: the TV answers with a host, port and key to stream the file to, then image_added.
async function upload(tv, picture) {
  const type = "jpg";
  const id = crypto.randomUUID();
  const now = new Date();
  const pad = n => String(n).padStart(2, "0");
  const ready = await artRequest(tv, {
    request: "send_image",
    id, // the TV only stores the picture when this matches conn_info.id
    file_type: type,
    conn_info: { d2d_mode: "socket", connection_id: crypto.randomInt(2 ** 32), id },
    image_date: `${now.getFullYear()}:${pad(now.getMonth() + 1)}:${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`,
    matte_id: "none",
    portrait_matte_id: "shadowbox_polar",
    file_size: picture.length,
  }, "ready_to_use", 30_000);

  const target = typeof ready.conn_info === "string" ? JSON.parse(ready.conn_info) : ready.conn_info;
  const header = Buffer.from(JSON.stringify({
    num: 0, total: 1, fileLength: picture.length, fileName: "frame", fileType: type, secKey: target.key, version: "0.0.1",
  }));
  const length = Buffer.alloc(4);
  length.writeUInt32BE(header.length);

  const added = waitForArt(tv, "image_added", null, 120_000);
  await new Promise((resolve, reject) => {
    const options = { host: target.ip, port: Number(target.port) };
    const socket = target.secured ? tls.connect({ ...options, rejectUnauthorized: false }) : net.connect(options);
    socket.setTimeout(60_000, () => socket.destroy(new Error("the TV stopped taking the picture")));
    socket.once(target.secured ? "secureConnect" : "connect", () => {
      socket.write(Buffer.concat([length, header]));
      socket.end(picture);
    });
    socket.once("error", reject);
    socket.once("close", hadError => hadError || resolve());
  });

  const result = await added;
  if (!result.content_id) throw new Error("the TV didn't say where it stored the picture");
  return result.content_id;
}

// Sends an art-app request; with waitEvent, resolves to the TV's answer of that kind.
function artRequest(tv, data, waitEvent, timeout = 15_000) {
  const id = data.id ?? crypto.randomUUID();
  const answer = waitEvent ? waitForArt(tv, waitEvent, id, timeout) : null;
  tv.send({
    method: "ms.channel.emit",
    params: { event: "art_app_request", to: "host", data: JSON.stringify({ ...data, id, request_id: id }) },
  });
  return answer;
}

// Art answers arrive as d2d_service_message events with their own JSON inside. Some models
// echo the request id and some don't, so an answer without one is taken as ours.
async function waitForArt(tv, event, id, timeout) {
  const message = await tv.waitFor(m => {
    if (m.event !== "d2d_service_message") return false;
    const data = parse(m.data);
    if (!data || (data.event !== event && data.event !== "error")) return false;
    const answersTo = data.request_id ?? data.id;
    return !id || !answersTo || answersTo === id;
  }, timeout).catch(() => { throw new Error(`no ${event} from the TV`); });

  const data = parse(message.data);
  if (data.event === "error") throw new Error(`the TV said error ${data.error_code ?? ""} to ${data.request_name ?? event}`.trim());
  return data;
}

function parse(text) {
  if (typeof text !== "string") return text ?? null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// Just enough of a WebSocket client for the TV: TLS without checking its self-signed certificate,
// text messages in and out, answering pings. Saves adding a package to the bridge.
class TvSocket {
  static connect(host, requestPath, timeout = 10_000) {
    return new Promise((resolve, reject) => {
      const socket = tls.connect({ host, port: PORT, rejectUnauthorized: false });
      const timer = setTimeout(() => socket.destroy(new Error("timed out")), timeout);
      socket.once("error", error => { clearTimeout(timer); reject(error); });
      socket.once("secureConnect", () => {
        const key = crypto.randomBytes(16).toString("base64");
        socket.write(`GET ${requestPath} HTTP/1.1\r\nHost: ${host}:${PORT}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n` +
          `Sec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`);
      });

      let buffer = Buffer.alloc(0);
      const onHandshake = chunk => {
        buffer = Buffer.concat([buffer, chunk]);
        const end = buffer.indexOf("\r\n\r\n");
        if (end === -1) return;
        clearTimeout(timer);
        socket.off("data", onHandshake);
        const status = buffer.subarray(0, buffer.indexOf("\r\n")).toString();
        if (!/ 101 /.test(status)) return reject(new Error(`unexpected answer: ${status}`));
        resolve(new TvSocket(socket, buffer.subarray(end + 4)));
      };
      socket.on("data", onHandshake);
    });
  }

  constructor(socket, rest) {
    this.socket = socket;
    this.buffer = Buffer.alloc(0);
    this.parts = [];
    this.waiters = new Set();
    this.backlog = [];
    socket.on("data", chunk => this.receive(chunk));
    socket.on("close", () => this.waiters.forEach(waiter => waiter.fail(new Error("the TV closed the connection"))));
    socket.on("error", () => {});
    if (rest.length) this.receive(rest);
  }

  send(message) {
    this.frame(0x1, Buffer.from(JSON.stringify(message)));
  }

  // Resolves with the first message (already received or still to come) that matches.
  waitFor(matches, timeout) {
    const earlier = this.backlog.findIndex(matches);
    if (earlier !== -1) return Promise.resolve(this.backlog.splice(earlier, 1)[0]);
    return new Promise((resolve, reject) => {
      const waiter = {
        matches,
        resolve: message => { clearTimeout(waiter.timer); this.waiters.delete(waiter); resolve(message); },
        fail: error => { clearTimeout(waiter.timer); this.waiters.delete(waiter); reject(error); },
      };
      waiter.timer = setTimeout(() => waiter.fail(new Error("timed out")), timeout);
      this.waiters.add(waiter);
    });
  }

  close() {
    this.socket.end();
  }

  receive(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (this.buffer.length >= 2) {
      const first = this.buffer[0], second = this.buffer[1];
      let length = second & 0x7f, offset = 2;
      if (length === 126) {
        if (this.buffer.length < 4) return;
        length = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (length === 127) {
        if (this.buffer.length < 10) return;
        length = Number(this.buffer.readBigUInt64BE(2));
        offset = 10;
      }
      const mask = second & 0x80 ? this.buffer.subarray(offset, offset + 4) : null;
      if (mask) offset += 4;
      if (this.buffer.length < offset + length) return;

      const payload = Buffer.from(this.buffer.subarray(offset, offset + length));
      if (mask) for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
      this.buffer = this.buffer.subarray(offset + length);

      const opcode = first & 0x0f;
      if (opcode === 0x1 || opcode === 0x0) {
        this.parts.push(payload);
        if (first & 0x80) {
          const message = parse(Buffer.concat(this.parts).toString());
          this.parts = [];
          if (message) this.deliver(message);
        }
      } else if (opcode === 0x8) {
        this.socket.end();
      } else if (opcode === 0x9) {
        this.frame(0xa, payload);
      }
    }
  }

  deliver(message) {
    const waiter = [...this.waiters].find(w => w.matches(message));
    if (waiter) return waiter.resolve(message);
    this.backlog.push(message);
    if (this.backlog.length > 50) this.backlog.shift();
  }

  // Client frames are always masked.
  frame(opcode, payload) {
    const length = payload.length;
    const header = length < 126 ? Buffer.alloc(2) : length < 65536 ? Buffer.alloc(4) : Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    if (length < 126) {
      header[1] = 0x80 | length;
    } else if (length < 65536) {
      header[1] = 0x80 | 126;
      header.writeUInt16BE(length, 2);
    } else {
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(length), 2);
    }
    const mask = crypto.randomBytes(4);
    const masked = Buffer.from(payload);
    for (let i = 0; i < masked.length; i++) masked[i] ^= mask[i % 4];
    this.socket.write(Buffer.concat([header, mask, masked]));
  }
}
