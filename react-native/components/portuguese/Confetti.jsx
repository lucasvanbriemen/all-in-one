import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Animated, Easing, StyleSheet, View} from 'react-native';

// Confetti in the colours of Portugal (and of azulejos) raining down over the page. Each burst is its own
// component: give it a new key to fire again. Touches go straight through.
const COLORS = ['#046A38', '#DA291C', '#FFE900', '#1F4E9E', '#FFFFFF', '#7FB2E5'];

export function Confetti({count = 70, duration = 2800, onDone}) {
  const [size, setSize] = useState(null);
  const progress = useRef(new Animated.Value(0)).current;

  const pieces = useMemo(() => Array.from({length: count}, (_, i) => ({
    key: i,
    x: Math.random(),
    drift: (Math.random() - 0.5) * 160,
    delay: Math.random() * 0.35,
    spin: (Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 720),
    width: 6 + Math.random() * 7,
    height: 8 + Math.random() * 10,
    round: Math.random() < 0.3,
    color: COLORS[i % COLORS.length],
  })), [count]);

  useEffect(() => {
    if (!size) return;
    const animation = Animated.timing(progress, {toValue: 1, duration, easing: Easing.in(Easing.quad), useNativeDriver: true});
    animation.start(() => onDone?.());
    return () => animation.stop();
  }, [size, progress, duration, onDone]);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={e => setSize(e.nativeEvent.layout)}>
      {size ? pieces.map(piece => {
        const start = piece.delay;
        const translateY = progress.interpolate({inputRange: [0, start, 1], outputRange: [-40, -40, size.height + 40]});
        const translateX = progress.interpolate({inputRange: [0, 1], outputRange: [0, piece.drift]});
        const rotate = progress.interpolate({inputRange: [0, 1], outputRange: ['0deg', `${piece.spin}deg`]});
        const opacity = progress.interpolate({inputRange: [0, start, start + 0.01, 0.85, 1], outputRange: [0, 0, 1, 1, 0]});
        return (
          <Animated.View key={piece.key} style={{
            position: 'absolute', left: piece.x * size.width, top: 0,
            width: piece.width, height: piece.round ? piece.width : piece.height, borderRadius: piece.round ? piece.width / 2 : 2,
            backgroundColor: piece.color, opacity, transform: [{translateX}, {translateY}, {rotate}],
          }} />
        );
      }) : null}
    </View>
  );
}
