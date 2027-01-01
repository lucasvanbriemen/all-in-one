import React, {useState} from 'react';
import {ActivityIndicator, Pressable, StyleSheet, Text, View} from 'react-native';

import {Icon} from '../icons';
import {speech} from './speech';
import {useColor} from '../theme';

// Shared pieces of the Portuguese pages. Text is large with room between lines, for easy reading.

export function SpeakButton({text, slow = false, size = 44, label, voice}) {
  const styles = useStyles();
  const [playing, setPlaying] = useState(false);
  const play = async () => {
    setPlaying(true);
    try { await speech.say(text, {slow, voice}); } finally { setPlaying(false); }
  };
  return (
    <Pressable onPress={play} accessibilityRole="button" accessibilityLabel={label ?? (slow ? 'Play slowly' : 'Play')}
      style={({pressed}) => [styles.speak, {width: size, height: size, borderRadius: size / 2}, slow && styles.speakSlow, (pressed || playing) && styles.pressed]}>
      <Icon name="speaker" size={size * 0.45} color={useColor(slow ? 'on-secondary-container' : 'on-primary-container')} />
      {slow ? <Text style={styles.slowLabel}>slow</Text> : null}
    </Pressable>
  );
}

export function Button({title, onPress, kind = 'primary', disabled = false, busy = false, style}) {
  const styles = useStyles();
  return (
    <Pressable onPress={onPress} disabled={disabled || busy} accessibilityRole="button"
      style={({pressed}) => [styles.button, styles[kind], (disabled || busy) && styles.disabled, pressed && styles.pressed, style]}>
      {busy ? <ActivityIndicator color={styles[`${kind}Text`]?.color} /> : <Text style={[styles.buttonText, styles[`${kind}Text`]]}>{title}</Text>}
    </Pressable>
  );
}

export function Card({children, style}) {
  return <View style={[useStyles().card, style]}>{children}</View>;
}

export function Bar({share, color}) {
  const styles = useStyles();
  return (
    <View style={styles.barTrack}>
      <View style={[styles.barFill, {width: `${Math.round(Math.min(Math.max(share, 0), 1) * 100)}%`}, color && {backgroundColor: color}]} />
    </View>
  );
}

export function Heading({children, style}) {
  return <Text style={[useStyles().heading, style]}>{children}</Text>;
}

export function Muted({children, style}) {
  return <Text style={[useStyles().muted, style]}>{children}</Text>;
}

export function Loading({error, onRetry}) {
  const styles = useStyles();
  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>{error}</Text>
        {onRetry ? <Button title="Try again" kind="secondary" onPress={onRetry} /> : null}
      </View>
    );
  }
  return <View style={styles.center}><ActivityIndicator /></View>;
}

export const useStyles = () => StyleSheet.create({
  speak: {alignItems: 'center', justifyContent: 'center', backgroundColor: useColor('primary-container')},
  speakSlow: {backgroundColor: useColor('secondary-container')},
  slowLabel: {position: 'absolute', bottom: 3, fontSize: 9, fontWeight: '700', color: useColor('on-secondary-container')},
  button: {minHeight: 48, paddingHorizontal: 20, borderRadius: 24, alignItems: 'center', justifyContent: 'center'},
  primary: {backgroundColor: useColor('primary-container')},
  primaryText: {color: useColor('on-primary-container')},
  secondary: {backgroundColor: useColor('surface-at-3')},
  secondaryText: {color: useColor('on-surface')},
  success: {backgroundColor: useColor('success-container')},
  successText: {color: useColor('on-success-container')},
  warning: {backgroundColor: useColor('warning-container')},
  warningText: {color: useColor('on-warning-container')},
  danger: {backgroundColor: useColor('error-container')},
  dangerText: {color: useColor('on-error-container')},
  buttonText: {fontSize: 16, fontWeight: '700'},
  disabled: {opacity: 0.45},
  pressed: {opacity: 0.7},
  card: {backgroundColor: useColor('surface-at-2'), borderRadius: 20, padding: 18, gap: 10},
  barTrack: {height: 8, borderRadius: 4, backgroundColor: useColor('surface-at-4'), overflow: 'hidden'},
  barFill: {height: 8, borderRadius: 4, backgroundColor: useColor('primary-container')},
  heading: {fontSize: 28, fontWeight: '700', color: useColor('on-surface'), letterSpacing: 0.2},
  muted: {fontSize: 16, lineHeight: 24, color: useColor('on-surface-variant')},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24},
});
