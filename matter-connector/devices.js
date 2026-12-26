import { Environment, Logger } from "@matter/main";
import { GeneralCommissioning } from "@matter/main/clusters";
import { ManualPairingCodeCodec } from "@matter/main/types";
import { CommissioningController } from "@project-chip/matter.js";
import { NodeStates } from "@project-chip/matter.js/device";
import { Device } from "./device.js";
import { recordEvent, recordSnapshot } from "./events.js";

Logger.level = "warn";

// How long to wait for a paired lamp to come online at startup before skipping it.
const CONNECT_TIMEOUT_MS = 15_000;

const env = Environment.default;
env.vars.set("storage.path", new URL("./storage", import.meta.url).pathname);

const controller = new CommissioningController({
  environment: { environment: env, id: "aio" },
  autoConnect: true,
  adminFabricLabel: "AIO",
});
await controller.start();

// Connects to one paired node and resolves once it's ready, or rejects after the timeout
// (so one unplugged lamp doesn't block the whole server from starting).
async function connectNode(nodeId) {
  const node = await controller.getNode(nodeId);
  nodes[nodeId] = node;
  node.events.stateChanged.on(state => console.log(`Node ${nodeId}: ${NodeStates[state]}`));
  node.connect();
  if (!node.initialized) {
    await Promise.race([
      new Promise(resolve => node.events.initialized.on(resolve)),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timed out")), CONNECT_TIMEOUT_MS)),
    ]);
  }
  return node;
}

// Every paired node by id, for GET /nodes: whether the bridge can actually reach it.
export const nodes = {};

export function nodeStates() {
  return Object.fromEntries(Object.entries(nodes).map(([id, node]) => [id, NodeStates[node.connectionState]]));
}

// All paired devices, keyed by Device#id ("<nodeId>-<endpoint>").
export const devices = {};

async function addNodedevices(nodeId, node) {
  const ids = [];
  for (const endpoint of node.getDevices()) {
    const device = new Device(nodeId, endpoint);
    if (!device.type) continue; // something we don't support
    devices[device.id] = device;
    await device.trackState();
    // A lamp that's unplugged keeps its last state, so Rails needs to know it isn't really there.
    device.state.reachable = node.connectionState === NodeStates.Connected;
    recordSnapshot(device);
    device.onChange = recordEvent;
    node.events.stateChanged.on(state => device.update("reachable", state === NodeStates.Connected));
    ids.push(device.id);
  }
  return ids;
}

const nodeIds = controller.getCommissionedNodes();
const results = await Promise.allSettled(nodeIds.map(connectNode));

for (const [i, result] of results.entries()) {
  const nodeId = nodeIds[i];
  if (result.status === "rejected") {
    console.warn(`Skipping node ${nodeId}: ${result.reason.message}`);
    continue;
  }
  await addNodedevices(nodeId, result.value);
}

console.log(`Found ${Object.keys(devices).length} device(s): ${Object.values(devices).map(d => `${d.id} (${d.type})`).join(", ")}`);

// Pairs a new device using its 11-digit manual pairing code (dashes/spaces are fine),
// connects to it, and adds its lights to `devices` right away. Returns the new lamp ids.
export async function pair(rawCode) {
  const code = String(rawCode ?? "").replace(/\D/g, "");
  const { shortDiscriminator, passcode } = ManualPairingCodeCodec.decode(code);

  const nodeId = await controller.commissionNode({
    commissioning: {
      regulatoryLocation: GeneralCommissioning.RegulatoryLocationType.IndoorOutdoor,
      regulatoryCountryCode: "NL",
    },
    discovery: {
      identifierData: { shortDiscriminator },
      discoveryCapabilities: { onIpNetwork: true },
    },
    passcode,
  });

  const node = await connectNode(nodeId);
  return { nodeId: String(nodeId), devices: await addNodedevices(nodeId, node) };
}

export async function disconnect() {
  await controller.close();
}

