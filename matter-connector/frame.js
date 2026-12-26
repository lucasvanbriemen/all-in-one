// Puts the app's /frame picture on the Samsung Frame TV, with a clock that's right to the minute:
// the next minute's picture is fetched, screenshotted at 3840×2160 with headless Chromium and
// uploaded ahead of time, and the TV switches to it when that minute starts.
// While the TV is off or showing something else nothing is uploaded; the newest picture waits here
// and goes out within seconds of art mode coming back.
// The TV's address is fixed below; FRAME_TV_IP (in matter-connector/.env on the Pi) overrides it.
//
//   node frame.js --render   only writes the picture (prints its path), no TV needed
//   node frame.js            one full update, then exits
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { recordEvent } from "./events.js";
import { PORT, showOnFrame } from "./frame-tv.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
try {
  process.loadEnvFile?.(path.join(HERE, ".env"));
} catch {
  // No .env: the frame stays off unless the variables come from the environment.
}

const EVERY = 60 * 1000;
// How long fetching, rendering and uploading take together, with some room.
const HEAD_START = 35 * 1000;
const CHECK_TV_EVERY = 10 * 1000;
// The 55" Frame in the living room. Give it a fixed address in the router so this stays right.
const TV_IP = process.env.FRAME_TV_IP || "192.168.178.110";
const PAGE_URL = process.env.FRAME_URL || "https://aio.ltvb.nl/frame";
const WORK_DIR = path.join(tmpdir(), "frame");
const CHROMIUM = [
  process.env.FRAME_CHROMIUM,
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find(candidate => candidate && existsSync(candidate));

const inHolland = options => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Amsterdam", ...options });
const CLOCK = inHolland({ hour: "2-digit", minute: "2-digit" });
const DATE = inHolland({ weekday: "long", day: "numeric", month: "long" });

// Fetches the page and screenshots it as it should look at that time; resolves to the picture's path.
export async function renderFrame(at = new Date()) {
  const response = await fetch(PAGE_URL, {
    redirect: "manual",
    signal: AbortSignal.timeout(30_000),
  });
  if (response.status !== 200) {
    throw new Error(`${PAGE_URL} answered ${response.status}`);
  }

  await mkdir(WORK_DIR, { recursive: true });
  const html = path.join(WORK_DIR, "frame.html");
  const picture = path.join(WORK_DIR, "frame.jpg");
  await writeFile(html, setClock(await response.text(), at));

  if (!CHROMIUM) throw new Error("no Chromium found: install it (sudo apt install chromium) or set FRAME_CHROMIUM");
  await run(CHROMIUM, [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--window-size=1920,1080",
    "--force-device-scale-factor=2",
    // Lets the web font load before the screenshot is taken.
    "--virtual-time-budget=10000",
    `--screenshot=${picture}`,
    `file://${html}`,
  ]);
  return picture;
}

// The page carries the time it was made; the picture is for the minute it will be shown.
function setClock(html, at) {
  return html
    .replace(/"clock":"[^"]*"/, `"clock":"${CLOCK.format(at)}"`)
    .replace(/"date":"[^"]*"/, `"date":"${DATE.format(at).replace(",", "")}"`);
}

export function startFrame() {
  let busy = false;
  let waiting = null; // the newest picture, until the TV has it
  let lastError = "";
  let showing = null;

  // The app wants to know too: the small screen next to the TV leaves out what the picture shows.
  const report = shown => {
    if (shown === showing) return;
    showing = shown;
    console.log(shown ? "Frame: showing the picture" : "Frame: the TV is off or showing something else, waiting");
    recordEvent({ id: "frame-tv", type: "tv" }, "art_mode", shown);
  };

  const run = async work => {
    busy = true;
    try {
      await work();
    } catch (error) {
      // The TV can be off for hours: say so once, not every time.
      if (error.message !== lastError) console.log(`Frame: not updated: ${error.message}`);
      lastError = error.message;
    } finally {
      busy = false;
    }
  };

  // Keeps the picture when the TV isn't in art mode; `at` is when to switch to it.
  const send = async at => {
    const shown = await showOnFrame(TV_IP, waiting, { at });
    lastError = "";
    if (shown) waiting = null;
    report(shown);
  };

  const update = at => run(async () => {
    waiting = null; // if rendering fails, don't send an old picture later
    waiting = await renderFrame(at);
    await send(at);
  });

  const checkTv = () => {
    if (busy) return;
    run(async () => {
      if (!await isReachable(TV_IP)) return report(false);
      if (waiting) await send();
    });
  };

  // Once now, then for every minute, starting early enough to be ready when it begins.
  const next = () => {
    const at = Math.ceil((Date.now() + HEAD_START) / EVERY) * EVERY;
    setTimeout(async () => {
      while (busy) await new Promise(resolve => setTimeout(resolve, 200));
      await update(at);
      next();
    }, at - HEAD_START - Date.now());
  };
  update(Date.now()).then(next);
  setInterval(checkTv, CHECK_TV_EVERY);
}

function isReachable(host) {
  return new Promise(resolve => {
    const socket = net.connect({ host, port: PORT });
    const done = answer => { socket.destroy(); resolve(answer); };
    socket.setTimeout(3_000, () => done(false));
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
  });
}

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "ignore", "pipe"] });
    let errors = "";
    child.stderr.on("data", chunk => { errors = (errors + chunk).slice(-2000); });
    const timer = setTimeout(() => child.kill("SIGKILL"), 120_000);
    child.on("error", error => { clearTimeout(timer); reject(error); });
    child.on("exit", code => {
      clearTimeout(timer);
      code === 0 ? resolve() : reject(new Error(`Chromium exited with ${code}: ${errors.trim().split("\n").pop()}`));
    });
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const picture = await renderFrame();
    if (process.argv.includes("--render")) {
      console.log(picture);
    } else {
      const shown = await showOnFrame(TV_IP, picture);
      console.log(shown ? "Frame: picture updated" : "Frame: the TV isn't in art mode");
    }
  } catch (error) {
    console.error(`Frame: ${error.message}`);
    process.exitCode = 1;
  }
}
