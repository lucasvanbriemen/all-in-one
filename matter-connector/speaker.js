// Plays sound files on the speakers in the Pi's headphone jack.
import { spawn } from "node:child_process";

const DEVICE = "plughw:CARD=Headphones,DEV=0";

export const isWav = audio => audio.length > 44 && audio.toString("latin1", 0, 4) === "RIFF" && audio.toString("latin1", 8, 12) === "WAVE";

// One after the other, so two messages never talk through each other.
let last = Promise.resolve();

export function play(audio, command = ["aplay", "-q", "-D", DEVICE, "-"]) {
  last = last.then(() => run(audio, command)).catch(error => console.error("Couldn't play sound:", error.message));
  return last;
}

function run(audio, [program, ...args]) {
  return new Promise((resolve, reject) => {
    const player = spawn(program, args, { stdio: ["pipe", "ignore", "pipe"] });
    let problem = "";
    player.stderr.on("data", chunk => { problem += chunk; });
    player.on("error", reject);
    player.on("close", code => code === 0 ? resolve() : reject(new Error(problem.trim() || `${program} stopped with ${code}`)));
    player.stdin.on("error", () => {}); // it stopped early; "close" says why
    player.stdin.end(audio);
  });
}
