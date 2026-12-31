// Plays the app's music on the Bluetooth speakers (SPEAKER_BLUETOOTH, see speaker.js) while you're home.
// The app sends a song with what comes after it (the queue) and what came before (history); from then on
// this file runs the queue, so music keeps going while the phone is locked. Songs stream from the app's
// /get-mp3/:id with the token Rails passes along, which also reports the plays, like the app's own player.
// When Jarvis talks, the music pauses for him and picks up where it was.
import { spawn } from "node:child_process";
import { BLUETOOTH, beforeBluetooth, connect } from "./speaker.js";

const APP_URL = "https://aio.ltvb.nl";
const REPORT_EVERY = 5_000; // like the app: /music/stats/create every 5 seconds
const BACK_TO_START_AFTER = 5; // seconds: past this, "previous" restarts the song (as in the app)

let current = null; // the song: { id, title, artist, album, image_url, ... } as the app has it
let queue = [];
let history = [];
let repeat = false;
let volume = -10; // decibels, 0 is the maximum
let token = null;

let playing = false;
let offset = 0; // seconds into the song where this stretch of playing started
let startedAt = 0; // ms
let processes = [];
let run = 0; // which stretch of playing an exit belongs to: stopping one never starts the next song

export const musicAvailable = () => Boolean(BLUETOOTH);

export function musicState() {
  return { available: musicAvailable(), song: current, playing, position: Math.floor(position()), queue, history, repeat };
}

// { action, ... } from POST /music (Rails' Music::Speakers). Throws on a request it can't do.
export async function control({ action, ...data }) {
  if (data.token) token = data.token;
  if (Number.isFinite(data.volume)) volume = Math.min(data.volume, 0);

  switch (action) {
    case "play": {
      if (!data.song?.id) throw new Error("Which song?");
      current = data.song;
      queue = Array.isArray(data.queue) ? data.queue : [];
      history = Array.isArray(data.history) ? data.history : [];
      repeat = Boolean(data.repeat);
      return start(Number(data.position) || 0);
    }
    case "pause": return pause();
    case "resume": return current && !playing ? start(offset) : undefined;
    case "next": return next();
    case "previous": return previous();
    case "repeat": repeat = Boolean(data.on); return;
    case "stop": pause(); current = null; queue = []; history = []; offset = 0; return;
    default: throw new Error(`Unknown action ${action}`);
  }
}

function position() {
  return playing ? offset + (Date.now() - startedAt) / 1000 : offset;
}

function pause() {
  offset = position();
  halt();
}

function halt() {
  run++;
  playing = false;
  processes.forEach(child => child.kill("SIGKILL"));
  processes = [];
}

async function next() {
  if (queue.length === 0) return pause();
  if (current) history = [...history, current];
  current = queue[0];
  queue = queue.slice(1);
  await start(0);
}

async function previous() {
  if (position() > BACK_TO_START_AFTER || history.length === 0) return start(0);
  if (current) queue = [current, ...queue];
  current = history.at(-1);
  history = history.slice(0, -1);
  await start(0);
}

// After a song played to the end.
function ended() {
  if (!repeat && queue.length === 0) {
    playing = false;
    offset = 0;
    return;
  }
  (repeat ? start(0) : next()).catch(error => console.error("Couldn't play the next song:", error.message));
}

async function start(from) {
  halt();
  const mine = run;
  const song = current;
  await connect();
  if (mine !== run) return; // something else was asked for while the speakers connected

  offset = from;
  startedAt = Date.now();
  playing = true;

  const headers = token ? `Authorization: Bearer ${token}\r\n` : "";
  // -re isn't needed: aplay takes the sound as fast as the speakers play it, so ffmpeg can't run ahead much.
  const decoder = spawn("ffmpeg", [
    "-v", "error", "-ss", String(from), "-headers", headers, "-i", `${APP_URL}/get-mp3/${encodeURIComponent(song.id)}`,
    "-af", `volume=${volume}dB,alimiter=limit=0.9:level=false`, "-ar", "44100", "-ac", "2", "-f", "s16le", "pipe:1",
  ], { stdio: ["ignore", "pipe", "pipe"] });
  const output = spawn("aplay", [
    "-q", "-t", "raw", "-f", "S16_LE", "-r", "44100", "-c", "2", "-D", `bluealsa:DEV=${BLUETOOTH},PROFILE=a2dp`, "-",
  ], { stdio: ["pipe", "ignore", "pipe"] });
  processes = [decoder, output];

  decoder.stdout.pipe(output.stdin);
  // A song the app still has to download takes a moment: the clock starts with the first sound.
  decoder.stdout.once("data", () => { if (mine === run) startedAt = Date.now(); });
  output.stdin.on("error", () => {}); // aplay stopped; its "close" says why
  let problem = "";
  let decoded;
  const decoderDone = new Promise(resolve => { decoded = resolve; });
  decoder.stderr.on("data", chunk => { problem += chunk; });
  output.stderr.on("data", chunk => { problem += chunk; });
  decoder.on("error", error => { problem += error.message; decoded(-1); });
  decoder.on("close", code => decoded(code));
  output.on("error", error => { problem += error.message; });

  output.on("close", async code => {
    // A song that couldn't be fetched also ends aplay cleanly, with nothing played: ffmpeg says how it went.
    const decoderCode = await decoderDone;
    if (mine !== run) return; // stopped on purpose
    processes = [];
    if (code === 0 && decoderCode === 0) return ended();
    console.error(`Couldn't play ${song.title}:`, problem.trim().slice(-300) || `stopped with ${decoderCode}/${code}`);
    offset = position();
    playing = false;
  });

  report(mine, song);
  if (queue[0]) appFetch(`/get-mp3/${encodeURIComponent(queue[0].id)}/prepare`).catch(() => {});
}

// Reports how far into the song we are while it plays, so the plays count on the Statistics page.
async function report(mine, song) {
  while (mine === run) {
    await appFetch("/music/stats/create", { song_id: song.id, seconds_played: Math.floor(position()) }).catch(error => console.error("Couldn't report a play:", error.message));
    await new Promise(resolve => setTimeout(resolve, REPORT_EVERY));
  }
}

async function appFetch(path, body = null) {
  const response = await fetch(APP_URL + path, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", Accept: "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
    redirect: "manual",
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`the app answered ${response.status}`);
}

// Jarvis first: the music pauses while he talks on the same speakers, then carries on.
beforeBluetooth(() => {
  if (!playing) return null;
  pause();
  const paused = run;
  // Unless something else was asked for in the meantime (a pause, another song).
  return () => paused === run && current && start(offset).catch(error => console.error("Couldn't pick the music up again:", error.message));
});
