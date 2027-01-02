import HapticFeedback from 'react-native-haptic-feedback';

import {speech} from './speech';

// How the game feels on the iPhone: haptics for right and wrong answers, combos and celebrations.
const OPTIONS = {enableVibrateFallback: false, ignoreAndroidSystemSettings: false};
const PATTERNS = {
  tap: ['selection'],
  right: ['impactLight'],
  wrong: ['notificationWarning'],
  combo: ['impactMedium'],
  step: ['notificationSuccess'],
  big: ['notificationSuccess', 'impactHeavy', 'impactMedium', 'impactLight'],
  chest: ['impactHeavy', 'impactHeavy', 'notificationSuccess'],
};

export function feel(kind) {
  if (speech.settings.effects === false) return;
  (PATTERNS[kind] ?? []).forEach((type, i) => setTimeout(() => HapticFeedback.trigger(type, OPTIONS), i * 110));
}
