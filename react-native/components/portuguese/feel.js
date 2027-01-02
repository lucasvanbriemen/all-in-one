import {NativeModules} from 'react-native';

import {speech} from './speech';

// How the game feels on the Mac: short system sounds (native/Speech's effect). haptics: feel.ios.js.
const SOUNDS = {
  tap: 'Tink',
  right: 'Pop',
  wrong: 'Bottle',
  combo: 'Morse',
  step: 'Glass',
  big: 'Hero',
  chest: 'Purr',
};

export function feel(kind) {
  const sound = SOUNDS[kind];
  if (sound && speech.settings.effects !== false) NativeModules.Speech?.effect?.(sound);
}
