import {AppState} from 'react-native';

import {api} from '../api';
import {store} from '../../context/AppContext';

// While you're home, music plays on the Bluetooth speakers in the living room instead of on this device:
// the Pi plays it and runs the queue (matter-connector/music.js, through Rails' /music/speakers), and the
// player here becomes its remote. `local` is this device's own player (player.js / player.web.js).
//
// Where it plays (music.output): a song or playlist you start goes to the speakers when they're available,
// unless you moved the music to this device yourself (music.phone-chosen, until you leave home).
// What comes next stays where the music is. Pressing play away from home carries on here, at the same spot.
const POLL_EVERY = 3000;

const onSpeakers = () => store.get('music.output') === 'speakers';

async function speakerState() {
  try {
    const state = await api.get('/music/speakers');
    const available = state?.available === true;
    store.set('music.speakers-available', available);
    return typeof state === 'object' ? state : {available: false};
  } catch {
    return {available: false};
  }
}

async function send(command, body = {}) {
  try {
    const state = await api.post(`/music/speakers/${command}`, body);
    return state && typeof state === 'object' && !state.error ? state : null;
  } catch {
    return null;
  }
}

let poller = null;

function startPolling() {
  clearInterval(poller);
  poller = setInterval(async () => {
    if (!onSpeakers()) return stopPolling();
    show(await speakerState());
  }, POLL_EVERY);
}

function stopPolling() {
  clearInterval(poller);
  poller = null;
}

// Puts what the speakers report in the store, where the music screens read it.
// A state without a song key means the Pi couldn't be asked: then what's shown stays.
function show(state) {
  if (!state || !('song' in state) || !onSpeakers()) return;

  if (!state.song) {
    store.set('music.output', null);
    store.set('music.now-playing', null);
    return stopPolling();
  }

  if (store.get('music.now-playing.id') === state.song.id) {
    store.set('music.now-playing.is-playing', state.playing);
  } else {
    store.set('music.now-playing', {...state.song, 'is-playing': state.playing});
  }
  store.set('music.queue', state.queue || []);
  store.set('music.last-songs', state.history || []);
  store.set('music.repeat', Boolean(state.repeat));
}

export function withSpeakers(local) {
  async function toSpeakers(song, position = 0) {
    clearInterval(local.playInterval);
    const wasHere = !onSpeakers() && store.get('music.now-playing.is-playing');

    const state = await send('play', {
      song,
      queue: store.get('music.queue') || [],
      history: store.get('music.last-songs') || [],
      repeat: Boolean(store.get('music.repeat')),
      position: Math.floor(position),
    });
    // The speakers didn't take it: play here after all.
    if (!state) {
      store.set('music.output', 'phone');
      return local.play(song, store.set, store.get);
    }

    if (wasHere) await local.pause();
    store.set('music.output', 'speakers');
    show(state);
    startPolling();
  }

  // Carries on here with what the speakers were playing, and stops them.
  async function toPhone(state) {
    stopPolling();
    store.set('music.output', 'phone');
    if (!state?.song) return;

    await send('stop');
    store.set('music.queue', state.queue || []);
    store.set('music.last-songs', state.history || []);
    await local.play(state.song, store.set, store.get);
    if (state.position > 0) local.seek(state.position);
  }

  // When the app opens or comes back: is music playing on the speakers? Then this is its remote.
  async function adopt() {
    if (store.get('music.output') === 'phone' && store.get('music.now-playing.is-playing')) return;

    const state = await speakerState();
    if (!state.song || (!state.available && !onSpeakers())) return;
    store.set('music.output', 'speakers');
    show(state);
    startPolling();
  }

  const player = {
    ...local,

    // A song you picked (or the first of a playlist, playPlaylist comes through here).
    async play(song, set, get) {
      const state = await speakerState();
      // Away from home the choice to play here is over.
      if (!state.available) store.set('music.phone-chosen', false);

      if (state.available && !store.get('music.phone-chosen')) return toSpeakers(song);
      if (onSpeakers()) await send('stop');
      stopPolling();
      store.set('music.output', 'phone');
      return local.play(song, set, get);
    },

    async next(set, get) {
      if (!onSpeakers()) return local.next(set, get);
      show(await send('next'));
    },

    async previous(set, get) {
      if (!onSpeakers()) return local.previous(set, get);
      show(await send('previous'));
    },

    async pause() {
      if (!onSpeakers()) return local.pause();
      store.set('music.now-playing.is-playing', false);
      show(await send('pause'));
    },

    async resume() {
      if (!onSpeakers()) return local.resume();
      const state = await speakerState();
      if (!state.available) return toPhone(state);
      store.set('music.now-playing.is-playing', true);
      show(await send('resume'));
    },

    toggleRepeat(set, get) {
      if (!onSpeakers()) return local.toggleRepeat(set, get);
      const on = !get('music.repeat');
      set('music.repeat', on);
      send('repeat', {on});
    },

    async currentTime() {
      if (!onSpeakers()) return local.currentTime();
      return (await speakerState()).position ?? 0;
    },

    // The speaker button: moves what's playing between this device and the speakers, at the same spot.
    async moveTo(target) {
      if (target === 'speakers') {
        const song = store.get('music.now-playing');
        if (!song) return;
        store.set('music.phone-chosen', false);
        const {'is-playing': _, ...withoutState} = song;
        return toSpeakers(withoutState, await local.currentTime());
      }

      store.set('music.phone-chosen', true);
      return toPhone(await speakerState());
    },

    subscribe(set, get) {
      const unsubscribe = local.subscribe(set, get);
      adopt();
      const appState = AppState.addEventListener('change', next => {
        if (next === 'active') adopt();
      });
      return () => {
        unsubscribe();
        appState.remove();
        stopPolling();
      };
    },
  };

  return player;
}
