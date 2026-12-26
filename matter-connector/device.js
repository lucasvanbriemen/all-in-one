import { OnOff, LevelControl, ColorControl, BooleanState, OccupancySensing, Thermostat } from "@matter/main/clusters";
import { colorUtils } from "./colors.js";

// Fades send many in-between values, so these are only reported once they've been stable for a moment.
const SETTLING_ATTRIBUTES = ["brightness", "currentHex", "mireds"];
const SETTLE_MS = 1000;

// Tenths of a second: how long a lamp that's already on takes to fade to a new colour or brightness.
const FADE = 5;

// Add this to colour and brightness commands so they also work while the lamp is off.
export const EVEN_IF_OFF = {
  optionsMask: { executeIfOff: true },
  optionsOverride: { executeIfOff: true },
};

// A change asks for something this device can't do (a colour for a plug, anything for a sensor).
export class UnsupportedChange extends Error {}

export class Device {
  constructor(nodeId, endpoint) {
    // One node (a bridge, a multi-zone strip) can expose several devices, so the endpoint is part of the id.
    this.id = `${nodeId}-${endpoint.number}`;
    this.onOff = endpoint.getClusterClient(OnOff.Complete);
    this.level = endpoint.getClusterClient(LevelControl.Complete);
    this.color = endpoint.getClusterClient(ColorControl.Complete);
    this.contact = endpoint.getClusterClient(BooleanState.Complete);
    this.motion = endpoint.getClusterClient(OccupancySensing.Complete);
    this.thermostat = endpoint.getClusterClient(Thermostat.Complete);
    this.type = this.detectType();
    this.state = {};
    this.onChange = null; // (device, attribute, value) => void
    this.settleTimers = {};
  }

  async trackState() {
    const { onOff, level, color, contact, motion, thermostat, state } = this;

    if (this.type === "thermostat") {
      // Matter sends temperatures in hundredths of a degree.
      const toCelsius = value => (value == null ? null : value / 100);
      state.temperature = toCelsius(await thermostat.getLocalTemperatureAttribute());
      state.setpoint = toCelsius(await thermostat.getOccupiedHeatingSetpointAttribute());
      state.mode = modeName(await thermostat.getSystemModeAttribute());
      thermostat.addLocalTemperatureAttributeListener(value => this.update("temperature", toCelsius(value)));
      thermostat.addOccupiedHeatingSetpointAttributeListener(value => this.update("setpoint", toCelsius(value)));
      thermostat.addSystemModeAttributeListener(value => this.update("mode", modeName(value)));
      return;
    }

    if (onOff) {
      state.isTurnedOn = await onOff.getOnOffAttribute();
      onOff.addOnOffAttributeListener(on => this.update("isTurnedOn", on));
    }

    if (level) {
      state.brightness = await level.getCurrentLevelAttribute();
      level.addCurrentLevelAttributeListener(brightness => this.update("brightness", brightness));
    }

    if (this.type === "color_light") {
      // Hue and saturation arrive separately, so remember both and rebuild the hex from them.
      let hue = await color.getEnhancedCurrentHueAttribute();
      let saturation = await color.getCurrentSaturationAttribute();
      const toHex = () => colorUtils.hueAndSaturationToHex(hue / 65535 * 360, saturation);
      const updateHex = () => this.update("currentHex", toHex());
      state.currentHex = toHex();
      color.addEnhancedCurrentHueAttributeListener(value => { hue = value; updateHex(); });
      color.addCurrentSaturationAttributeListener(value => { saturation = value; updateHex(); });
    }

    if (this.type === "white_light") {
      state.mireds = await color.getColorTemperatureMiredsAttribute();
      color.addColorTemperatureMiredsAttributeListener(mireds => this.update("mireds", mireds));
    }

    if (contact) {
      state.open = !(await contact.getStateValueAttribute());
      contact.addStateValueAttributeListener(closed => this.update("open", !closed));
    }

    // The sensor stays "occupied" while it keeps seeing movement, then flips back after its own hold time.
    if (motion) {
      state.occupied = (await motion.getOccupancyAttribute()).occupied;
      motion.addOccupancyAttributeListener(occupancy => this.update("occupied", occupancy.occupied));
    }
  }

  // Called by the listeners: stores the new value and tells onChange about it.
  update(attribute, value) {
    if (this.state[attribute] === value) return;
    this.state[attribute] = value;

    if (!SETTLING_ATTRIBUTES.includes(attribute)) {
      this.onChange?.(this, attribute, value);
      return;
    }

    clearTimeout(this.settleTimers[attribute]);
    this.settleTimers[attribute] = setTimeout(() => {
      this.onChange?.(this, attribute, this.state[attribute]);
    }, SETTLE_MS);
  }

  // Throws UnsupportedChange before anything is queued, so the caller can answer 422.
  // change: { on, brightness (1-254), hex, mireds, setpoint (°C), mode ("heat" | "off") }
  checkChange(change) {
    const can = {
      on: !!this.onOff,
      brightness: !!this.level,
      hex: this.type === "color_light",
      // A colour light takes it too: as its own colour temperature, or as the matching colour.
      mireds: this.type === "white_light" || this.type === "color_light",
      setpoint: this.type === "thermostat",
      mode: this.type === "thermostat",
    };
    const asked = Object.keys(change).filter(key => change[key] != null);
    if (asked.length === 0) throw new UnsupportedChange("Nothing to change");

    const unsupported = asked.filter(key => !can[key]);
    if (unsupported.length) throw new UnsupportedChange(`${this.type ?? "device"} ${this.id} can't change ${unsupported.join(", ")}`);
  }

  // Does only what's in the change. Runs from the queue in index.js.
  async apply(change) {
    const { onOff, level, color, thermostat } = this;

    if (change.setpoint != null) {
      await thermostat.setOccupiedHeatingSetpointAttribute(Math.round(change.setpoint * 100));
    }
    if (change.mode != null) {
      await thermostat.setSystemModeAttribute(change.mode === "off" ? Thermostat.SystemMode.Off : Thermostat.SystemMode.Heat);
    }
    if (this.type === "thermostat") return;

    if (change.on === false) {
      await onOff.off();
      return;
    }

    // A lamp that's off switches on at once (with its colour and warmth already set);
    // one that's already on fades smoothly to the new values.
    const wasOff = !this.state.isTurnedOn;
    const fade = wasOff ? 0 : FADE;

    if (change.hex != null) {
      const { hue, saturation } = colorUtils.hexToHueAndSaturation(change.hex);
      await color.enhancedMoveToHueAndSaturation({ enhancedHue: Math.round((hue / 360) * 65535), saturation, transitionTime: fade, ...EVEN_IF_OFF });
    }

    if (change.mireds != null && change.hex == null) {
      if (this.type === "white_light" || color.supportedFeatures.colorTemperature) {
        await color.moveToColorTemperature({ colorTemperatureMireds: Math.round(change.mireds), transitionTime: fade, ...EVEN_IF_OFF });
      } else {
        const { hue, saturation } = colorUtils.hexToHueAndSaturation(colorUtils.miredsToHex(change.mireds));
        await color.enhancedMoveToHueAndSaturation({ enhancedHue: Math.round((hue / 360) * 65535), saturation, transitionTime: fade, ...EVEN_IF_OFF });
      }
    }

    if (change.brightness != null && level) {
      await level.moveToLevelWithOnOff({ level: Math.round(change.brightness), transitionTime: fade, ...EVEN_IF_OFF });
    } else if (change.on === true || change.hex != null || change.mireds != null) {
      await onOff.on();
    }
  }

  toJSON() {
    return { id: this.id, type: this.type, ...this.state };
  }

  // Check the most capable kinds first: a colour bulb also has brightness and on/off.
  detectType() {
    if (this.thermostat) return "thermostat";
    if (this.color?.supportedFeatures.hueSaturation) return "color_light";
    if (this.color?.supportedFeatures.colorTemperature) return "white_light";
    if (this.level) return "dimmable_light";
    if (this.contact) return "contact_sensor";
    if (this.motion) return "motion_sensor";
    if (this.onOff) return "plug";
  }
}

function modeName(systemMode) {
  return systemMode === Thermostat.SystemMode.Off ? "off" : "heat";
}
