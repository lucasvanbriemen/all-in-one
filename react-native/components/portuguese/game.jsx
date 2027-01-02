import React, {useEffect, useRef} from 'react';
import {Animated, StyleSheet, Text, View} from 'react-native';
import Svg, {Circle, Ellipse, G, Path, Rect} from 'react-native-svg';

import {useColor} from '../theme';

// Small pieces of the game: the daily goal ring, the streak flame, and azulejo tiles for the mural.

const BLUE = '#1F4E9E';
const LIGHT = '#7FB2E5';
const YELLOW = '#E3A82B';
const CREAM = '#FBF7EE';

// A ring that fills up with today's points.
export function GoalRing({value, goal, size = 56, children}) {
  const track = useColor('surface-at-4');
  const done = useColor('success');
  const fill = useColor('warning');
  const share = Math.min(value / Math.max(goal, 1), 1);
  const stroke = size * 0.12;
  const radius = (size - stroke) / 2;
  const length = 2 * Math.PI * radius;
  return (
    <View style={{width: size, height: size, alignItems: 'center', justifyContent: 'center'}}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={track} strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={share >= 1 ? done : fill} strokeWidth={stroke} fill="none"
          strokeDasharray={`${length} ${length}`} strokeDashoffset={length * (1 - share)} strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      {children}
    </View>
  );
}

// 🔥 that grows with the streak and flickers while it's alive; grey when the streak is at zero.
export function Flame({streak, size = 30}) {
  const flicker = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!streak) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(flicker, {toValue: 1, duration: 600, useNativeDriver: true}),
      Animated.timing(flicker, {toValue: 0, duration: 800, useNativeDriver: true}),
    ]));
    loop.start();
    return () => loop.stop();
  }, [streak, flicker]);
  const grow = 1 + Math.min(streak, 100) / 150;
  return (
    <Animated.Text style={{
      fontSize: size * grow, lineHeight: size * grow * 1.2, opacity: streak ? 1 : 0.35,
      transform: [{scale: flicker.interpolate({inputRange: [0, 1], outputRange: [1, 1.08]})}, {rotate: flicker.interpolate({inputRange: [0, 1], outputRange: ['-3deg', '3deg']})}],
    }}>🔥</Animated.Text>
  );
}

// An azulejo for a lesson: its pattern comes from the lesson number. Locked: an empty outline.
// Done: painted. Mastered (most phrases stuck): glazed with a shine and a golden edge. Starred: speaking task passed.
export function Tile({number, status, mastered, starred, size = 64}) {
  const empty = useColor('surface-at-4');
  const outline = useColor('outline-variant');
  if (status !== 'done') {
    return (
      <View style={{width: size, height: size, borderRadius: 4, borderWidth: 1.5, borderStyle: 'dashed', borderColor: outline, backgroundColor: empty, alignItems: 'center', justifyContent: 'center'}}>
        <Text style={{fontSize: size * 0.28, fontWeight: '700', color: outline}}>{number}</Text>
      </View>
    );
  }
  const accent = number % 3 === 0 ? YELLOW : LIGHT;
  const pattern = PATTERNS[number % PATTERNS.length];
  return (
    <View style={{width: size, height: size}}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Rect x="0" y="0" width="100" height="100" fill={CREAM} />
        {pattern(accent, (number * 37) % 360)}
        <Rect x="1.5" y="1.5" width="97" height="97" fill="none" stroke={mastered ? YELLOW : BLUE} strokeWidth={mastered ? 4 : 2} />
        {mastered ? <Path d="M0 30 L30 0 L45 0 L0 45 Z" fill="#FFFFFF" opacity={0.45} /> : null}
      </Svg>
      {starred ? <Text style={{position: 'absolute', right: 2, bottom: 0, fontSize: size * 0.22}}>⭐</Text> : null}
    </View>
  );
}

// Each pattern draws on a 100×100 tile, symmetric like real azulejos so they join up on the mural.
const quarter = (accent) => (
  <G>
    {[[0, 0], [100, 0], [0, 100], [100, 100]].map(([x, y], i) => (
      <G key={i}>
        <Circle cx={x} cy={y} r="34" fill={BLUE} />
        <Circle cx={x} cy={y} r="22" fill={CREAM} />
        <Circle cx={x} cy={y} r="12" fill={accent} />
      </G>
    ))}
    <Path d="M50 22 L78 50 L50 78 L22 50 Z" fill={BLUE} />
    <Path d="M50 34 L66 50 L50 66 L34 50 Z" fill={CREAM} />
    <Circle cx="50" cy="50" r="7" fill={accent} />
  </G>
);

const flower = (accent, turn) => (
  <G>
    {[0, 45, 90, 135].map(angle => (
      <Ellipse key={angle} cx="50" cy="50" rx="40" ry="11" fill={BLUE} transform={`rotate(${angle + (turn % 45)} 50 50)`} />
    ))}
    <Circle cx="50" cy="50" r="16" fill={CREAM} />
    <Circle cx="50" cy="50" r="10" fill={accent} />
    {[[10, 10], [90, 10], [10, 90], [90, 90]].map(([x, y], i) => <Circle key={i} cx={x} cy={y} r="6" fill={accent} />)}
  </G>
);

const star = (accent) => (
  <G>
    <Rect x="22" y="22" width="56" height="56" fill={BLUE} />
    <Rect x="22" y="22" width="56" height="56" fill={BLUE} transform="rotate(45 50 50)" />
    <Rect x="32" y="32" width="36" height="36" fill={CREAM} transform="rotate(45 50 50)" />
    <Circle cx="50" cy="50" r="11" fill={accent} />
    {[[50, 4], [96, 50], [50, 96], [4, 50]].map(([x, y], i) => <Circle key={i} cx={x} cy={y} r="5" fill={BLUE} />)}
  </G>
);

const waves = (accent) => (
  <G>
    <Path d="M0 50 Q25 20 50 50 T100 50" stroke={BLUE} strokeWidth="9" fill="none" />
    <Path d="M0 20 Q25 -10 50 20 T100 20" stroke={accent} strokeWidth="6" fill="none" />
    <Path d="M0 80 Q25 50 50 80 T100 80" stroke={accent} strokeWidth="6" fill="none" />
    <Circle cx="25" cy="35" r="5" fill={BLUE} />
    <Circle cx="75" cy="65" r="5" fill={BLUE} />
  </G>
);

const lattice = (accent) => (
  <G>
    <Path d="M0 0 L100 100 M100 0 L0 100" stroke={BLUE} strokeWidth="10" />
    <Path d="M50 0 L100 50 L50 100 L0 50 Z" stroke={BLUE} strokeWidth="6" fill="none" />
    <Circle cx="50" cy="50" r="13" fill={accent} stroke={BLUE} strokeWidth="4" />
    {[[50, 18], [82, 50], [50, 82], [18, 50]].map(([x, y], i) => <Circle key={i} cx={x} cy={y} r="6" fill={accent} />)}
  </G>
);

const PATTERNS = [quarter, flower, star, waves, lattice];
