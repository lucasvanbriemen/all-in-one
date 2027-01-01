import {NativeModules, Platform} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Reads Portuguese out loud in a Portugal voice: Apple's own voices on iPhone and Mac (native/Speech),
// the browser's on the web. Normal or slow, and it can switch between voices for variety: hearing more
// than one voice trains the ear better.
const LANGUAGE = 'pt-PT';
const RATES = Platform.OS === 'web' ? {normal: 0.95, slow: 0.65} : {normal: 0.48, slow: 0.32};
const SETTINGS_KEY = 'portuguese-speech-v1';

let settings = {slow: false, vary: true};
let voices = [];
let turn = 0;

AsyncStorage.getItem(SETTINGS_KEY).then(json => { settings = {...settings, ...JSON.parse(json || '{}')}; }).catch(() => {});

async function loadVoices() {
  if (voices.length) return voices;
  try {
    if (NativeModules.Speech) voices = await NativeModules.Speech.voices(LANGUAGE);
    else if (typeof window !== 'undefined' && window.speechSynthesis) {
      voices = window.speechSynthesis.getVoices().filter(voice => voice.lang.replace('_', '-') === LANGUAGE).map(voice => ({id: voice.voiceURI, name: voice.name}));
    }
  } catch {
    voices = [];
  }
  return voices;
}

export const speech = {
  get settings() { return settings; },

  setSettings(changes) {
    settings = {...settings, ...changes};
    AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)).catch(() => {});
  },

  voices: loadVoices,

  // Resolves when the words have been spoken. options: {slow, voice: 'first' | 'second' | id}
  async say(text, options = {}) {
    if (!text?.trim()) return;
    const slow = options.slow ?? settings.slow;
    const list = await loadVoices();
    let voice = null;
    if (options.voice === 'second') voice = list[1]?.id ?? list[0]?.id;
    else if (options.voice === 'first') voice = list[0]?.id;
    else if (options.voice) voice = options.voice;
    else if (settings.vary && list.length > 1) voice = list[turn++ % Math.min(list.length, 3)].id;

    const rate = slow ? RATES.slow : RATES.normal;
    if (NativeModules.Speech) return NativeModules.Speech.speak(text, {language: LANGUAGE, rate, ...(voice ? {voice} : {})});

    if (typeof window !== 'undefined' && window.speechSynthesis) {
      return new Promise(resolve => {
        window.speechSynthesis.cancel();
        const utterance = new window.SpeechSynthesisUtterance(text);
        utterance.lang = LANGUAGE;
        utterance.rate = rate;
        const match = window.speechSynthesis.getVoices().find(v => v.voiceURI === voice);
        if (match) utterance.voice = match;
        utterance.onend = () => resolve(true);
        utterance.onerror = () => resolve(false);
        window.speechSynthesis.speak(utterance);
      });
    }
  },

  stop() {
    if (NativeModules.Speech) NativeModules.Speech.stop();
    else if (typeof window !== 'undefined') window.speechSynthesis?.cancel();
  },

  wait: ms => new Promise(resolve => setTimeout(resolve, ms)),
};

// The tutor writes Portuguese first, then "EN:" and "Tip:" lines: only the Portuguese is read out.
export function splitTutorReply(text) {
  const lines = (text ?? '').split('\n').map(line => line.trim()).filter(Boolean);
  const pick = prefix => lines.filter(line => line.toLowerCase().startsWith(prefix)).map(line => line.slice(prefix.length).trim());
  return {
    portuguese: lines.filter(line => !/^(en|tip):/i.test(line)).join('\n'),
    english: pick('en:').join(' '),
    tips: pick('tip:'),
  };
}
