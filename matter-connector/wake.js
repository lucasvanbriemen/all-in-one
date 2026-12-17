import dgram from "node:dgram";
import os from "node:os";

const MAC = /^([0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i;

export const isMac = mac => typeof mac === "string" && MAC.test(mac);

// Wake-on-LAN: 6 x ff, then the network card's address 16 times.
export function magicPacket(mac) {
  const address = Buffer.from(mac.replace(/[:-]/g, ""), "hex");
  return Buffer.concat([Buffer.alloc(6, 0xff), ...Array(16).fill(address)]);
}

// The broadcast address of every network this machine is on. 255.255.255.255 alone could
// leave through ZeroTier instead of the home network.
export function broadcastAddresses(interfaces = os.networkInterfaces()) {
  return Object.values(interfaces).flat()
    .filter(({ family, internal }) => family === "IPv4" && !internal)
    .map(({ address, netmask }) => {
      const mask = netmask.split(".").map(Number);
      return address.split(".").map((part, i) => (Number(part) & mask[i]) | (~mask[i] & 255)).join(".");
    });
}

export async function wake(mac) {
  const socket = dgram.createSocket("udp4");
  try {
    await new Promise((resolve, reject) => {
      socket.once("error", reject);
      socket.bind(0, resolve);
    });
    socket.setBroadcast(true);
    const packet = magicPacket(mac);
    const sends = broadcastAddresses().map(address => new Promise((resolve, reject) =>
      socket.send(packet, 9, address, error => error ? reject(error) : resolve(address))));
    const sent = (await Promise.allSettled(sends)).filter(({ status }) => status === "fulfilled").map(({ value }) => value);
    if (!sent.length) throw new Error("no network to send it on");
    return sent;
  } finally {
    socket.close();
  }
}
