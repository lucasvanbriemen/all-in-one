const FLUSH_EVERY_MS = 2000;
const MAX_QUEUED = 5000;

// Rails' Lights::EventsController.
const EVENTS_URL = "https://aio.ltvb.nl/lights/events";

let queue = [];
let sending = false;

export function recordEvent(device, attribute, value, { snapshot = false } = {}) {
  queue.push({
    device_id: device.id,
    device_type: device.type,
    attribute,
    value,
    snapshot,
    at: new Date().toISOString(),
  });
  if (queue.length > MAX_QUEUED) queue = queue.slice(-MAX_QUEUED);
  // A real change (a door opening) can set off an automation, so it goes out right away.
  // Snapshots aren't urgent and wait for the next tick.
  if (!snapshot) setImmediate(flush);
}

// Records every value a device has right now, so the timeline has a known starting point after a restart.
export function recordSnapshot(device) {
  for (const [attribute, value] of Object.entries(device.state)) {
    recordEvent(device, attribute, value, { snapshot: true });
  }
}

async function flush() {
  if (sending || queue.length === 0) return;

  sending = true;
  const batch = queue;
  queue = [];
  let sent = false;
  try {
    const response = await fetch(EVENTS_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ events: batch }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`Rails answered ${response.status}`);
    sent = true;
  } catch (error) {
    // Keep them for the next try; older ones go first once the queue is full.
    console.error("Sending events failed:", error.message);
    queue = [...batch, ...queue].slice(-MAX_QUEUED);
  } finally {
    sending = false;
  }
  // Whatever came in while this batch was on its way. After a failure, wait for the next tick.
  if (sent && queue.some(event => !event.snapshot)) setImmediate(flush);
}

setInterval(flush, FLUSH_EVERY_MS).unref();
