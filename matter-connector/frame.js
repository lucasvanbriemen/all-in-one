// Puts the app's /frame picture on the Samsung Frame TV every 5 minutes: fetch the page with the
// frame secret, screenshot it at 3840×2160 with headless Chromium, and upload it to the TV's art mode.
// Off unless FRAME_TV_IP and FRAME_SECRET are set (in matter-connector/.env on the Pi).
//
//   node frame.js --render   only writes the picture (prints its path), no TV needed
//   node frame.js            one full update, then exits
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { showOnFrame } from "./frame-tv.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
try {
  process.loadEnvFile?.(path.join(HERE, ".env"));
} catch {
  // No .env: the frame stays off unless the variables come from the environment.
}

const EVERY = 5 * 60 * 1000;
const PAGE_URL = process.env.FRAME_URL || "https://aio.ltvb.nl/frame";
const WORK_DIR = path.join(tmpdir(), "frame");
const CHROMIUM = [
  process.env.FRAME_CHROMIUM,
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find(candidate => candidate && existsSync(candidate));

// Fetches the page and screenshots it; resolves to the PNG's path.
export async function renderFrame() {
  const response = await fetch(PAGE_URL, {
    headers: { "X-Frame-Secret": process.env.FRAME_SECRET ?? "" },
    redirect: "manual",
    signal: AbortSignal.timeout(30_000),
  });
  if (response.status !== 200) {
    const hint = response.status === 302 ? " (the app sent it to the login page: is FRAME_SECRET the same on both sides?)" : "";
    throw new Error(`${PAGE_URL} answered ${response.status}${hint}`);
  }

  await mkdir(WORK_DIR, { recursive: true });
  const html = path.join(WORK_DIR, "frame.html");
  const png = path.join(WORK_DIR, "frame.png");
  await writeFile(html, await response.text());

  if (!CHROMIUM) throw new Error("no Chromium found: install it (sudo apt install chromium) or set FRAME_CHROMIUM");
  await run(CHROMIUM, [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--window-size=1920,1080",
    "--force-device-scale-factor=2",
    // Lets the web font load before the screenshot is taken.
    "--virtual-time-budget=10000",
    `--screenshot=${png}`,
    `file://${html}`,
  ]);
  return png;
}

export function startFrame() {
  const ip = process.env.FRAME_TV_IP;
  if (!ip || !process.env.FRAME_SECRET) {
    console.log("Frame: off (set FRAME_TV_IP and FRAME_SECRET in matter-connector/.env to turn it on)");
    return;
  }

  let busy = false;
  const update = async () => {
    if (busy) return;
    busy = true;
    try {
      await showOnFrame(ip, await renderFrame());
      console.log("Frame: picture updated");
    } catch (error) {
      console.log(`Frame: not updated: ${error.message}`);
    } finally {
      busy = false;
    }
  };

  // Once now, then on every 5-minute mark of the clock, so the time in the picture reads right.
  update();
  setTimeout(() => {
    update();
    setInterval(update, EVERY);
  }, EVERY - (Date.now() % EVERY));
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
    const png = await renderFrame();
    if (process.argv.includes("--render")) {
      console.log(png);
    } else {
      await showOnFrame(process.env.FRAME_TV_IP, png);
      console.log("Frame: picture updated");
    }
  } catch (error) {
    console.error(`Frame: ${error.message}`);
    process.exitCode = 1;
  }
}
