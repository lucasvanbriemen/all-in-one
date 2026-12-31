// Plays sound files on the Pi's speakers: the ones in its headphone jack, or the Bluetooth ones
// (SPEAKER_BLUETOOTH in .env, the address of a speaker that's already paired).
import { spawn } from "node:child_process";

const HEADPHONE_JACK = "plughw:CARD=Headphones,DEV=0";
export const BLUETOOTH = process.env.SPEAKER_BLUETOOTH;

// Clearer words through a wall and less rumble for the neighbours; the limiter keeps the boost from crackling.
const CLEAR_VOICE = "highpass=f=150,equalizer=f=3000:t=q:w=1:g=4";
// A speaker that just woke up or connected misses the first moment, so that's silence.
const LEAD_IN = 700; // ms
const CONNECT_TIMEOUT = 12_000;
const PLAY_TIMEOUT = 20_000; // on top of the sound's own length, so a stuck speaker never blocks the next sound

export const isWav = audio => audio.length > 44 && audio.toString("latin1", 0, 4) === "RIFF" && audio.toString("latin1", 8, 12) === "WAVE";

// One after the other, so two messages never talk through each other.
let last = Promise.resolve();

// decibels: how loud on the Bluetooth speakers, 0 is the maximum. Without it, or when those
// can't be reached, the sound goes to the headphone jack, as it is.
export function play(audio, decibels = null) {
  last = last.then(() => playNow(audio, decibels)).catch(error => console.error("Couldn't play sound:", error.message));
  return last;
}

async function playNow(audio, decibels) {
  if (BLUETOOTH && decibels !== null) {
    try {
      return await playOnBluetooth(audio, Math.min(decibels, 0));
    } catch (error) {
      console.error("Bluetooth speakers failed, using the headphone jack:", error.message);
    }
  }
  await run("aplay", ["-q", "-D", HEADPHONE_JACK, "-"], { input: audio, timeout: lengthOf(audio) + PLAY_TIMEOUT });
}

// Something else on the Bluetooth speakers (the music, music.js) can step aside while Jarvis talks:
// the function given here runs first and may return one that runs when he's done.
let stepAside = () => null;
export const beforeBluetooth = fn => { stepAside = fn; };

async function playOnBluetooth(audio, decibels) {
  await connect();
  const filter = `${CLEAR_VOICE},volume=${decibels}dB,alimiter=limit=0.9:level=false,adelay=${LEAD_IN}:all=1`;
  const sound = await run("ffmpeg", ["-v", "error", "-i", "pipe:0", "-af", filter, "-ar", "44100", "-ac", "2", "-f", "s16le", "pipe:1"], { input: audio, timeout: 30_000 });
  const resume = stepAside();
  try {
    await run("aplay", ["-q", "-t", "raw", "-f", "S16_LE", "-r", "44100", "-c", "2", "-D", `bluealsa:DEV=${BLUETOOTH},PROFILE=a2dp`, "-"], { input: sound, timeout: lengthOf(audio) + PLAY_TIMEOUT });
  } finally {
    resume?.();
  }
}

export async function connect() {
  const isConnected = async () => (await run("bluetoothctl", ["info", BLUETOOTH], { timeout: 5_000 })).toString().includes("Connected: yes");
  if (await isConnected()) return;

  await run("bluetoothctl", ["connect", BLUETOOTH], { timeout: CONNECT_TIMEOUT });
  if (!await isConnected()) throw new Error("not connected");
  await new Promise(resolve => setTimeout(resolve, 1_500)); // until the audio side is ready too
}

// Milliseconds, from the bytes per second in the WAV header.
const lengthOf = wav => Math.ceil(wav.length / (wav.readUInt32LE(28) || 32_000) * 1000);

// Runs a program with input on stdin; resolves with what it printed.
function run(program, args, { input, timeout }) {
  return new Promise((resolve, reject) => {
    const child = spawn(program, args, { stdio: ["pipe", "pipe", "pipe"], timeout, killSignal: "SIGKILL" });
    const output = [];
    let problem = "";
    child.stdout.on("data", chunk => output.push(chunk));
    child.stderr.on("data", chunk => { problem += chunk; });
    child.on("error", reject);
    child.on("close", (code, signal) => {
      if (code === 0) return resolve(Buffer.concat(output));
      reject(new Error(signal ? `${program} took too long` : problem.trim().slice(-300) || `${program} stopped with ${code}`));
    });
    child.stdin.on("error", () => {}); // it stopped early; "close" says why
    child.stdin.end(input);
  });
}
