import React, {useEffect, useRef} from 'react';
import {Animated, Pressable, StyleSheet} from 'react-native';

import {useColor} from '../theme';

// An on/off switch that fills with `color` (a light's own colour) when on.
export function Switch({on, color, onToggle, label}) {
  const styles = createStyles();
  const position = useRef(new Animated.Value(on ? 1 : 0)).current;
  const offColor = useColor('surface-at-4');
  const warning = useColor('warning');
  const onColor = color ?? warning;

  useEffect(() => {
    Animated.spring(position, {toValue: on ? 1 : 0, useNativeDriver: false, bounciness: 6, speed: 18}).start();
  }, [on, position]);

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{checked: on}}
      accessibilityLabel={label}
      onPress={onToggle}
      hitSlop={8}
      style={[styles.track, {backgroundColor: on ? onColor : offColor}]}>
      <Animated.View
        style={[styles.thumb, {transform: [{translateX: position.interpolate({inputRange: [0, 1], outputRange: [0, 20]})}]}]}
      />
    </Pressable>
  );
}

const createStyles = () => StyleSheet.create({
  track: {
    width: 48,
    height: 28,
    borderRadius: 14,
    padding: 3,
  },
  thumb: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#ffffff',
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowRadius: 3,
    shadowOffset: {width: 0, height: 1},
  },
});
