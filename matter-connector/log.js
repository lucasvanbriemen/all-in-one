// Keeps the last lines the bridge printed, so GET /logs can show them without access to the Pi.
// Imported first in index.js, so it also catches what devices.js prints while starting up.
const MAX_LINES = 500;

export const logLines = [];

for (const level of ["log", "warn", "error"]) {
  const original = console[level].bind(console);
  console[level] = (...args) => {
    const text = args.map(arg => (arg instanceof Error ? arg.stack : typeof arg === "string" ? arg : JSON.stringify(arg))).join(" ");
    logLines.push(`${new Date().toISOString()} ${level} ${text}`);
    if (logLines.length > MAX_LINES) logLines.shift();
    original(...args);
  };
}

process.on("unhandledRejection", reason => console.error("Unhandled rejection:", reason));
