import {useCallback, useEffect, useRef, useState} from 'react';

import {api} from '../api';
import {useApi} from '../useApi';
import {hexToHsv, hsvToHex} from './color';

// While the page is open, /lights is fetched this often, so lamps changed
// elsewhere (Apple Home, an automation, a door) show up.
const POLL_MS = 4000;
// A tap shows straight away. For this long, it wins over what the server says,
// because the lamp's new state takes a few seconds to come back through the bridge.
const OVERRIDE_MS = 10_000;
// While dragging, a lamp gets at most one change this often; letting go always sends.
const LIVE_INTERVAL_MS = 180;

const LIGHT_TYPES = ['color_light', 'white_light', 'dimmable_light'];
export const isLight = device => LIGHT_TYPES.includes(device.type);

const FALLBACK = {on: false, brightness: 200, hue: 36, saturation: 0.5, mireds: 370};

// The server's state as the screens use it: hue/saturation instead of a hex.
function fromServer(state) {
  if (!state) return FALLBACK;
  return {
    ...FALLBACK,
    ...(hexToHsv(state.hex) ?? {}),
    on: !!state.on,
    // Turning off drops the level to its minimum, so don't show 1% for a lamp that's off.
    brightness: state.on && state.brightness > 1 ? state.brightness : FALLBACK.brightness,
    mireds: state.mireds ?? FALLBACK.mireds,
    open: state.open,
  };
}

// Everything the Lights and Climate pages show and do.
export function useLights() {
  const {data, refresh} = useApi('/lights');
  const [overrides, setOverrides] = useState({}); // slug -> {patch, at}
  const [activeScene, setActiveScene] = useState(null);
  const [guestsOverride, setGuestsOverride] = useState(null); // {on, at}
  const [dragging, setDraggingState] = useState(false);
  const draggingRef = useRef(false);
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  const send = useLiveSender();

  useEffect(() => {
    const timer = setInterval(() => {
      if (!draggingRef.current) refreshRef.current().catch(() => {});
    }, POLL_MS);
    return () => clearInterval(timer);
  }, []);

  const setDragging = value => {
    draggingRef.current = value;
    setDraggingState(value);
  };

  const now = Date.now();
  const overrideFor = slug => {
    const override = overrides[slug];
    return override && now - override.at < OVERRIDE_MS ? override.patch : {};
  };

  // An older cached response was a plain list of rooms; only trust the new shape.
  const rooms = (Array.isArray(data?.rooms) ? data.rooms : []).map(room => ({
    ...room,
    devices: room.devices.map(device => ({...device, state: {...fromServer(device.state), ...overrideFor(device.slug)}})),
  }));
  const lights = rooms.flatMap(room => room.devices.filter(isLight));

  const climate = data?.climate ? {...data.climate, ...overrideFor(data.climate.slug)} : null;

  const override = (slugs, patch) => {
    setOverrides(current => {
      const at = Date.now();
      const next = {...current};
      slugs.forEach(slug => {
        const previous = current[slug] && at - current[slug].at < OVERRIDE_MS ? current[slug].patch : {};
        next[slug] = {patch: {...previous, ...patch}, at};
      });
      return next;
    });
  };

  // patch: {on, brightness, hue, saturation, mireds}. Any change but "off" also turns the light on.
  const changeLight = (device, patch, {final = true} = {}) => {
    const on = patch.on ?? true;
    const next = {...device.state, ...patch, on};
    override([device.slug], {...patch, on});
    setActiveScene(null);

    let payload = {on};
    if (on) {
      if (patch.brightness != null) payload.brightness = patch.brightness;
      if (patch.hue != null || patch.saturation != null) payload.hex = hsvToHex(next.hue, next.saturation);
      if (patch.mireds != null) payload.mireds = patch.mireds;
    }
    send(device.slug, `/lights/devices/${device.slug}`, payload, final);
  };

  const setRoom = (room, on) => {
    override(room.devices.filter(isLight).map(device => device.slug), {on});
    setActiveScene(null);
    api.post(`/lights/rooms/${room.slug}`, {on});
  };

  const setAll = on => {
    override(lights.map(device => device.slug), {on});
    setActiveScene(null);
    api.post('/lights/all', {on});
  };

  const applyScene = scene => {
    Object.entries(scene.devices ?? {}).forEach(([slug, settings]) => {
      override([slug], {
        on: true,
        ...(settings.brightness != null ? {brightness: settings.brightness} : {}),
        ...(hexToHsv(settings.hex) ?? {}),
        ...(settings.mireds != null ? {mireds: settings.mireds} : {}),
      });
    });
    setActiveScene(scene.name);
    api.post('/lights/scenes', {name: scene.name});
  };

  // Guest mode: automations stop assuming you're the only one home.
  const guests = guestsOverride && now - guestsOverride.at < OVERRIDE_MS ? guestsOverride.on : !!data?.guests;
  const setGuests = on => {
    setGuestsOverride({on, at: Date.now()});
    api.post('/lights/guests', {on});
  };

  // patch: {setpoint} or {mode}.
  const changeClimate = patch => {
    if (!climate) return;
    override([climate.slug], patch);
    send(climate.slug, `/lights/devices/${climate.slug}`, patch, true);
  };

  return {
    loaded: !!data,
    rooms,
    lights,
    scenes: Array.isArray(data?.scenes) ? data.scenes : [],
    climate,
    atHome: data?.at_home ?? true,
    guests,
    setGuests,
    activeScene,
    dragging,
    setDragging,
    changeLight,
    setRoom,
    setAll,
    applyScene,
    changeClimate,
  };
}

// Throttles changes per device while dragging; `final` sends right away.
function useLiveSender() {
  const devices = useRef({}); // slug -> {last, timer, pending, url}

  useEffect(() => () => Object.values(devices.current).forEach(device => clearTimeout(device.timer)), []);

  return useCallback((slug, url, payload, final) => {
    const device = (devices.current[slug] ??= {last: 0, timer: null, pending: null});
    device.pending = {...device.pending, ...payload};

    const flush = () => {
      clearTimeout(device.timer);
      device.timer = null;
      if (!device.pending) return;
      api.post(url, device.pending);
      device.pending = null;
      device.last = Date.now();
    };

    const wait = LIVE_INTERVAL_MS - (Date.now() - device.last);
    if (final || wait <= 0) flush();
    else if (!device.timer) device.timer = setTimeout(flush, wait);
  }, []);
}
