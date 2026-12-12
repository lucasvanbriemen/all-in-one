// The house: lights, rooms, scenes and the thermostat (see LightsController in Rails).
import { app } from "./app.mjs";

const percent = level => (level == null ? null : Math.max(1, Math.round((level / 254) * 100)));
const toLevel = percentValue => Math.min(254, Math.max(1, Math.round((percentValue / 100) * 254)));
const kelvin = mireds => (mireds ? Math.round(1_000_000 / mireds / 100) * 100 : null);

// /lights, trimmed to what Claude needs to answer and act.
async function home() {
  const data = await app("GET", "/lights");

  const rooms = (data.rooms ?? []).map(room => {
    const byType = type => room.devices.filter(device => device.type === type);
    const lights = room.devices.filter(device => device.type?.endsWith("_light") || !device.reachable);

    return {
      room: room.slug,
      name: room.name,
      lights: lights.map(device => ({
        light: device.slug,
        name: device.name,
        kind: device.type ?? "unknown",
        reachable: device.reachable,
        on: device.state?.on ?? null,
        brightness_percent: device.state?.on ? percent(device.state.brightness) : null,
        color: device.type === "color_light" ? device.state?.hex ?? null : undefined,
        kelvin: device.type === "white_light" ? kelvin(device.state?.mireds) : undefined,
      })),
      doors: byType("contact_sensor").map(device => ({ name: device.name, open: !!device.state?.open })),
      plugs: byType("plug").map(device => ({ plug: device.slug, name: device.name, on: !!device.state?.on })),
    };
  });

  return {
    user_is_home: data.at_home,
    rooms,
    scenes: (data.scenes ?? []).map(scene => scene.name),
    thermostat: data.climate
      ? {
          temperature: data.climate.temperature,
          set_to: data.climate.setpoint,
          mode: data.climate.mode,
          presets: data.climate.presets,
        }
      : "not paired yet",
  };
}

export const HOME_TOOLS = [
  {
    name: "get_home",
    description:
      "The house right now: every room with its lights (on/off, brightness, colour or warmth), doors, plugs, " +
      "the scenes, the thermostat and whether the user is home. Use it to answer questions about the house " +
      "and to look up light and room ids before changing something.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: home,
  },
  {
    name: "set_light",
    description:
      "Change one light or plug by its id from get_home. Send only what should change. " +
      "Setting brightness, colour or warmth also turns it on. color only works on colour lights, kelvin only on white lights.",
    inputSchema: {
      type: "object",
      properties: {
        light: { type: "string", description: "The light's id, e.g. \"bed\"" },
        on: { type: "boolean" },
        brightness_percent: { type: "number", minimum: 1, maximum: 100 },
        color: { type: "string", description: "A hex colour like #ff8800" },
        kelvin: { type: "number", minimum: 2200, maximum: 6500, description: "Warm 2200 to cool 6500" },
      },
      required: ["light"],
      additionalProperties: false,
    },
    run: async ({ light, on, brightness_percent, color, kelvin: warmth }) => {
      const change = {};
      if (on != null) change.on = on;
      if (brightness_percent != null) change.brightness = toLevel(brightness_percent);
      if (color) change.hex = color;
      if (warmth) change.mireds = Math.round(1_000_000 / warmth);
      await app("POST", `/lights/devices/${encodeURIComponent(light)}`, change);
      return { done: true };
    },
  },
  {
    name: "set_room",
    description: "Turn every light in one room on or off, by the room's id from get_home.",
    inputSchema: {
      type: "object",
      properties: { room: { type: "string" }, on: { type: "boolean" } },
      required: ["room", "on"],
      additionalProperties: false,
    },
    run: async ({ room, on }) => {
      await app("POST", `/lights/rooms/${encodeURIComponent(room)}`, { on });
      return { done: true };
    },
  },
  {
    name: "set_all_lights",
    description: "Turn every light in the house on or off.",
    inputSchema: {
      type: "object",
      properties: { on: { type: "boolean" } },
      required: ["on"],
      additionalProperties: false,
    },
    run: async ({ on }) => {
      await app("POST", "/lights/all", { on });
      return { done: true };
    },
  },
  {
    name: "apply_scene",
    description: "Apply one of the scenes get_home lists, by its exact name.",
    inputSchema: {
      type: "object",
      properties: { name: { type: "string" } },
      required: ["name"],
      additionalProperties: false,
    },
    run: async ({ name }) => {
      await app("POST", "/lights/scenes", { name });
      return { done: true };
    },
  },
  {
    name: "set_heating",
    description:
      "Change the whole-house thermostat: a temperature in °C, one of its presets (home, away, night), or off. " +
      "Give exactly one of temperature, preset or off.",
    inputSchema: {
      type: "object",
      properties: {
        temperature: { type: "number", minimum: 5, maximum: 25 },
        preset: { type: "string", enum: ["home", "away", "night"] },
        off: { type: "boolean" },
      },
      additionalProperties: false,
    },
    run: async ({ temperature, preset, off }) => {
      const { climate } = await app("GET", "/lights");
      if (!climate) throw new Error("There's no thermostat paired yet.");

      let change;
      if (off) change = { mode: "off" };
      else if (preset) change = { setpoint: climate.presets[preset], mode: "heat" };
      else if (temperature != null) change = { setpoint: temperature, mode: "heat" };
      else throw new Error("Give a temperature, a preset or off.");

      await app("POST", `/lights/devices/${encodeURIComponent(climate.slug)}`, change);
      return { done: true, ...change };
    },
  },
];
