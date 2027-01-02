import React, {useEffect, useRef} from 'react';
import {Animated, Pressable, StyleSheet, Text, View} from 'react-native';

import {Button, SpeakButton} from './ui';
import {Confetti} from './Confetti';
import {feel} from './feel';
import {useAppContext} from '../../context/AppContext';
import {useColor} from '../theme';

// The big moments, one at a time over the whole page: a reached goal, a new level (the next stop on the
// trip through Portugal), a badge, a pastel de nata, a finished lesson, or what came out of a chest.
export function Celebrations() {
  const {get, set} = useAppContext();
  const queue = get('portuguese.celebrations') ?? [];
  const moment = queue[0];
  if (!moment) return null;

  const next = () => set('portuguese.celebrations', current => (current ?? []).slice(1));
  return <Moment key={moment.id} moment={moment} onNext={next} />;
}

function Moment({moment, onNext}) {
  const styles = useStyles();
  const scale = useRef(new Animated.Value(0.6)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const wobble = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    feel(moment.type === 'badge' || moment.type === 'freeze' ? 'step' : 'big');
    Animated.parallel([
      Animated.spring(scale, {toValue: 1, friction: 5, tension: 80, useNativeDriver: true}),
      Animated.timing(fade, {toValue: 1, duration: 180, useNativeDriver: true}),
    ]).start();
    Animated.loop(Animated.sequence([
      Animated.timing(wobble, {toValue: 1, duration: 700, useNativeDriver: true}),
      Animated.timing(wobble, {toValue: 0, duration: 700, useNativeDriver: true}),
    ])).start();
  }, [moment.type, scale, fade, wobble]);

  const content = describe(moment);
  const emojiStyle = {transform: [
    {rotate: wobble.interpolate({inputRange: [0, 1], outputRange: ['-8deg', '8deg']})},
    {scale: wobble.interpolate({inputRange: [0, 0.5, 1], outputRange: [1, 1.12, 1]})},
  ]};

  return (
    <Animated.View style={[styles.backdrop, {opacity: fade}]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onNext} accessibilityLabel="Close" />
      {content.confetti ? <Confetti /> : null}
      <Animated.View style={[styles.card, {transform: [{scale}]}]}>
        <Animated.Text style={[styles.emoji, emojiStyle]}>{content.emoji}</Animated.Text>
        {content.kicker ? <Text style={styles.kicker}>{content.kicker}</Text> : null}
        <Text style={styles.title}>{content.title}</Text>
        {content.text ? <Text style={styles.text}>{content.text}</Text> : null}
        {content.trick ? <Trick trick={content.trick} /> : null}
        <Button title={content.button ?? 'Fixe!'} onPress={onNext} style={styles.button} />
      </Animated.View>
    </Animated.View>
  );
}

export function Trick({trick}) {
  const styles = useStyles();
  return (
    <View style={styles.trick}>
      <View style={styles.trickRow}>
        <Text style={styles.trickPt}>{trick.pt}</Text>
        <SpeakButton text={trick.pt} size={40} />
      </View>
      <Text style={styles.trickEn}>{trick.en}</Text>
      {trick.tip ? <Text style={styles.trickTip}>{trick.tip}</Text> : null}
    </View>
  );
}

function describe(moment) {
  switch (moment.type) {
    case 'goal':
      return {emoji: '🔥', kicker: 'Daily goal reached', title: moment.streak > 1 ? `${moment.streak} days in a row!` : 'Day one of your streak!', text: 'A chest is waiting for you on the path.', confetti: true};
    case 'level':
      return {emoji: '🚋', kicker: `Level ${moment.level.number} · ${moment.level.region}`, title: `You’ve arrived in ${moment.level.name}!`, text: `${moment.level.fact}${moment.level.next ? `\n\nNext stop: ${moment.level.next}.` : ''}`, confetti: true, button: 'Boa viagem!'};
    case 'badge':
      return {emoji: moment.badge.emoji, kicker: 'New badge', title: moment.badge.title, text: moment.badge.text, confetti: true};
    case 'freeze':
      return {emoji: '🥮', kicker: 'Streak freeze', title: 'You earned a pastel de nata', text: 'If you miss a day, it’s eaten instead of your streak. You can keep three.'};
    case 'lesson':
      return {emoji: '🎓', kicker: `Lesson ${moment.unit}`, title: 'Lesson complete!', text: 'A new tile for your azulejo mural, and a chest to open on the path.', confetti: true, button: 'Obrigado!'};
    case 'prize': {
      const prize = moment.prize;
      if (prize.trick) return {emoji: '🎩', kicker: prize.kind === 'lesson' ? `Lesson chest${prize.xp ? ` · +${prize.xp} XP` : ''}` : 'From the chest', title: 'A new party trick!', trick: prize.trick, confetti: true, button: 'Vou usar isto!'};
      if (prize.freeze) return {emoji: '🥮', kicker: 'From the chest', title: 'A pastel de nata!', text: 'It saves your streak on a day you miss.', confetti: true};
      return {emoji: '✨', kicker: 'From the chest', title: `+${prize.xp} XP`, text: 'Bonus points towards your next stop.', confetti: true};
    }
    default:
      return {emoji: '🎉', title: 'Muito bem!'};
  }
}

const useStyles = () => StyleSheet.create({
  backdrop: {...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0, 0, 0, 0.55)', zIndex: 50},
  card: {width: '100%', maxWidth: 420, borderRadius: 28, padding: 28, gap: 10, alignItems: 'center', backgroundColor: useColor('surface-at-1')},
  emoji: {fontSize: 84, lineHeight: 100},
  kicker: {fontSize: 14, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', color: useColor('primary')},
  title: {fontSize: 26, lineHeight: 32, fontWeight: '800', textAlign: 'center', color: useColor('on-surface')},
  text: {fontSize: 17, lineHeight: 25, textAlign: 'center', color: useColor('on-surface-variant')},
  button: {alignSelf: 'stretch', marginTop: 10},
  trick: {alignSelf: 'stretch', gap: 6, padding: 16, borderRadius: 18, backgroundColor: useColor('surface-at-3')},
  trickRow: {flexDirection: 'row', alignItems: 'center', gap: 10},
  trickPt: {flex: 1, fontSize: 20, lineHeight: 28, fontWeight: '700', color: useColor('on-surface')},
  trickEn: {fontSize: 16, lineHeight: 22, color: useColor('on-surface-variant')},
  trickTip: {fontSize: 15, lineHeight: 22, fontStyle: 'italic', color: useColor('tertiary')},
});
