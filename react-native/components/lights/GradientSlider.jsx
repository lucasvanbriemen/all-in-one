import React, {useId, useRef, useState} from 'react';
import {Platform, StyleSheet, View} from 'react-native';
import Svg, {Defs, LinearGradient, Rect, Stop} from 'react-native-svg';

import {svgId} from './color';

const HEIGHT = 32;
const THUMB = 26;
const PAD = (HEIGHT - THUMB) / 2;

// A horizontal slider drawn as a gradient track, used for brightness and for
// warm → cool. `filled` shades the part after the thumb, which reads as
// "how much" for brightness; a temperature has no "how much", so it leaves it out.
export function GradientSlider({
  value,
  min,
  max,
  step = 1,
  stops,
  thumbColor,
  filled = true,
  label,
  onChange,
  onChangeEnd,
  onDragStart,
  onDragEnd,
}) {
  const gradientId = svgId(useId());
  const [width, setWidth] = useState(0);
  const offsetX = useRef(0);

  // The thumb's centre stays PAD + THUMB/2 away from both ends, so it never leaves the track.
  const start = PAD + THUMB / 2;
  const usable = Math.max(width - 2 * start, 1);

  const pick = x => {
    const fraction = Math.min(Math.max((x - start) / usable, 0), 1);
    return Math.round((min + fraction * (max - min)) / step) * step;
  };

  const handleGrant = event => {
    // locationX is only right on the first touch, so remember where the track starts on the page.
    const {locationX, pageX} = event.nativeEvent;
    offsetX.current = pageX - locationX;
    onDragStart?.();
    onChange(pick(locationX));
  };

  const handleMove = event => onChange(pick(event.nativeEvent.pageX - offsetX.current));

  const handleRelease = event => {
    onChangeEnd?.(pick(event.nativeEvent.pageX - offsetX.current));
    onDragEnd?.();
  };

  // VoiceOver: swipe up/down moves a tenth of the range.
  const nudge = direction => {
    const next = Math.min(Math.max(value + direction * (max - min) / 10, min), max);
    onChangeEnd?.(Math.round(next / step) * step);
  };

  const fraction = (Math.min(Math.max(value, min), max) - min) / (max - min);
  const thumbX = start + fraction * usable;

  return (
    <View
      style={[styles.root, Platform.OS === 'web' && styles.noTouchScroll]}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{min, max, now: Math.round(value)}}
      accessibilityActions={[{name: 'increment'}, {name: 'decrement'}]}
      onAccessibilityAction={event => nudge(event.nativeEvent.actionName === 'increment' ? 1 : -1)}
      onStartShouldSetResponder={() => true}
      onStartShouldSetResponderCapture={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={handleGrant}
      onResponderMove={handleMove}
      onResponderRelease={handleRelease}
      onResponderTerminate={() => onDragEnd?.()}>
      {/* Sized from onLayout: macOS ignores percentage sizes on <Svg>. */}
      {width > 0 ? (
        <Svg width={width} height={HEIGHT} pointerEvents="none">
          <Defs>
            <LinearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
              {stops.map((color, index) => (
                <Stop key={index} offset={index / (stops.length - 1)} stopColor={color} />
              ))}
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={width} height={HEIGHT} rx={HEIGHT / 2} fill={`url(#${gradientId})`} opacity={filled ? 0.28 : 1} />
          {filled ? (
            <Rect
              x={0}
              y={0}
              width={Math.min(thumbX + THUMB / 2 + PAD, width)}
              height={HEIGHT}
              rx={HEIGHT / 2}
              fill={`url(#${gradientId})`}
            />
          ) : null}
        </Svg>
      ) : null}
      <View
        pointerEvents="none"
        style={[styles.thumb, {backgroundColor: thumbColor, transform: [{translateX: thumbX - THUMB / 2}]}]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    height: HEIGHT,
    alignSelf: 'stretch',
  },
  noTouchScroll: {
    touchAction: 'none',
    userSelect: 'none',
    cursor: 'pointer',
  },
  thumb: {
    position: 'absolute',
    top: PAD,
    left: 0,
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    borderWidth: 3,
    borderColor: '#ffffff',
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowRadius: 5,
    shadowOffset: {width: 0, height: 2},
  },
});
