import React, {useEffect, useRef, useState} from 'react';
import {Animated, Easing, Pressable, StyleSheet, Text, View} from 'react-native';

import {Button, Card, Muted, SpeakButton} from './ui';
import {feel} from './feel';
import {post} from './data';
import {speech} from './speech';
import {useAppContext} from '../../context/AppContext';
import {useRewards} from './rewards';
import {useColor} from '../theme';

// Flashcards, sound first. A review: you hear the phrase, think what it means, then look.
// A phrase you've seen a few times sometimes comes the other way round: you see the English and
// say the Portuguese out loud before you check. A new phrase is introduced with both sides showing.
// "Forgot" brings a card back once more at the end of the round.
//
// Right answers in a row build a combo: from 5 on, every answer is worth a bonus point.
const GRADES = [
  {grade: 1, title: 'Forgot', kind: 'danger'},
  {grade: 2, title: 'Hard', kind: 'warning'},
  {grade: 3, title: 'Got it', kind: 'primary'},
  {grade: 4, title: 'Easy', kind: 'success'},
];
const COMBO_AT = 5;

// After a handful of answers a card can be asked the other way round: every other card, chosen by its key.
const speakable = card => card.reps >= 3 && [...card.key].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 2 === 0;

// New phrases are mixed in between reviews rather than all at the end.
export function buildQueue(reviews, fresh) {
  const queue = [];
  const waiting = fresh.map(card => ({...card, mode: 'new'}));
  const every = waiting.length ? Math.max(2, Math.floor(reviews.length / waiting.length)) : Infinity;
  reviews.forEach((card, i) => {
    queue.push({...card, mode: speakable(card) ? 'say' : 'listen'});
    if ((i + 1) % every === 0 && waiting.length) queue.push(waiting.shift());
  });
  return [...queue, ...waiting];
}

// onFinish(tally) when the last card is answered: {answered, forgot, fresh, best}.
export function Flashcards({queue: initial, onFinish}) {
  const styles = useStyles();
  const handleRewards = useRewards();
  const [queue, setQueue] = useState(initial);
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(false);
  const [tally, setTally] = useState({answered: 0, forgot: 0, fresh: 0, best: 0});
  const [combo, setCombo] = useState(0);
  const [help, setHelp] = useState(null);
  const [failed, setFailed] = useState(null);
  const [saving, setSaving] = useState(false);
  const startedAt = useRef(Date.now());
  const retried = useRef(new Set());
  const enter = useRef(new Animated.Value(0)).current;
  const flip = useRef(new Animated.Value(1)).current;

  const card = queue[index];

  // Each card slides in and starts by speaking, unless it asks you to say it yourself first.
  useEffect(() => {
    setShown(card?.mode === 'new');
    setHelp(null);
    startedAt.current = Date.now();
    enter.setValue(0);
    Animated.spring(enter, {toValue: 1, friction: 7, tension: 70, useNativeDriver: true}).start();
    if (card && card.mode !== 'say') speech.say(card.pt).catch(() => {});
    return () => speech.stop();
  }, [card, enter]);

  useEffect(() => {
    if (index >= queue.length) onFinish?.(tally);
  }, [index]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!card) return null;

  const reveal = () => {
    feel('tap');
    flip.setValue(0.6);
    Animated.spring(flip, {toValue: 1, friction: 5, useNativeDriver: true}).start();
    setShown(true);
    if (card.mode === 'say') speech.say(card.pt).catch(() => {});
  };

  const answer = async grade => {
    if (saving) return;
    const seconds = Math.round((Date.now() - startedAt.current) / 1000);
    const nextCombo = grade >= 3 ? combo + 1 : 0;
    setFailed(null);
    setSaving(true);
    try {
      const result = await post(`/portuguese/cards/${card.key}/review`, {grade, seconds: Math.min(seconds, 300), combo: nextCombo});
      handleRewards(result.rewards);
    } catch {
      setFailed('Couldn’t save that answer. Check the connection and try again.');
      setSaving(false);
      return;
    }
    setSaving(false);
    if (grade === 1) feel('wrong');
    else if (nextCombo > 0 && nextCombo % COMBO_AT === 0) feel('combo');
    else feel('right');
    setCombo(nextCombo);
    setTally(t => ({answered: t.answered + 1, forgot: t.forgot + (grade === 1 ? 1 : 0), fresh: t.fresh + (card.mode === 'new' ? 1 : 0), best: Math.max(t.best, nextCombo)}));
    if (grade === 1 && !retried.current.has(card.key)) {
      retried.current.add(card.key);
      setQueue(q => [...q, {...card, mode: 'listen', new: false, retry: true}]);
    }
    setIndex(i => i + 1);
  };

  const known = async () => {
    try {
      const result = await post(`/portuguese/cards/${card.key}/known`);
      handleRewards(result.rewards);
      feel('right');
      setTally(t => ({...t, answered: t.answered + 1}));
      setIndex(i => i + 1);
    } catch {
      setFailed('Couldn’t save that. Try again.');
    }
  };

  const getHelp = async () => {
    setHelp('…');
    try {
      setHelp((await post(`/portuguese/cards/${card.key}/help`)).help);
    } catch {
      setHelp('The tutor isn’t reachable right now.');
    }
  };

  const cardStyle = {
    opacity: enter,
    transform: [
      {translateX: enter.interpolate({inputRange: [0, 1], outputRange: [60, 0]})},
      {scale: flip},
    ],
  };

  return (
    <View style={styles.root}>
      <View style={styles.top}>
        <ProgressBar share={index / queue.length} />
        <View style={styles.topRow}>
          <Muted style={styles.small}>{index + 1} of {queue.length}{card.mode === 'new' ? ' · new phrase ✨' : ''}{card.retry ? ' · once more' : ''}{card.leech ? ' · tricky one' : ''}</Muted>
          <Combo count={combo} />
        </View>
      </View>

      <View>
        <Animated.View style={cardStyle}>
          <Card style={[styles.card, card.mode === 'new' && styles.newCard]}>
            {card.mode === 'say' ? (
              <>
                <Muted>🎙️ Say it in Portuguese, out loud:</Muted>
                <Text style={styles.english}>{card.en}</Text>
              </>
            ) : (
              <View style={styles.sounds}>
                <SpeakButton text={card.pt} size={76} label="Play again" />
                <SpeakButton text={card.pt} size={56} slow />
              </View>
            )}

            {shown ? (
              <View style={styles.answer}>
                <Text style={styles.portuguese}>{card.pt}</Text>
                {card.mode !== 'say' ? <Text style={styles.english}>{card.en}</Text> : null}
                {card.note ? <Muted style={styles.note}>{card.note}</Muted> : null}
                {card.mode === 'say' ? (
                  <View style={styles.sounds}>
                    <SpeakButton text={card.pt} size={56} />
                    <SpeakButton text={card.pt} size={48} slow />
                  </View>
                ) : null}
              </View>
            ) : (
              <Muted style={styles.centerText}>{card.mode === 'say' ? 'Then check.' : 'What does it mean? Think, then look.'}</Muted>
            )}
          </Card>
        </Animated.View>
        <XpPop />
      </View>

      {help ? <Card><Muted>{help}</Muted></Card> : null}
      {failed ? <Muted style={styles.failed}>{failed}</Muted> : null}

      {!shown ? (
        <Button title={card.mode === 'say' ? 'Check' : 'Show'} onPress={reveal} />
      ) : card.mode === 'new' ? (
        <View style={styles.row}>
          <Button title="I know this already" kind="secondary" onPress={known} style={styles.grow} />
          <Button title="Got it" onPress={() => answer(3)} style={styles.grow} busy={saving} />
        </View>
      ) : (
        <View style={styles.grades}>
          {GRADES.map(g => <Button key={g.grade} title={g.title} kind={g.kind} onPress={() => answer(g.grade)} style={styles.grade} disabled={saving} />)}
        </View>
      )}

      {shown && card.leech && !help ? (
        <Pressable onPress={getHelp}><Muted style={styles.link}>Keep forgetting this one? Ask the tutor for a memory trick</Muted></Pressable>
      ) : null}
    </View>
  );
}

// The bar at the top, sliding smoothly to where you are.
export function ProgressBar({share}) {
  const styles = useStyles();
  const width = useRef(new Animated.Value(share)).current;
  useEffect(() => {
    Animated.timing(width, {toValue: share, duration: 350, easing: Easing.out(Easing.cubic), useNativeDriver: false}).start();
  }, [share, width]);
  return (
    <View style={styles.track}>
      <Animated.View style={[styles.fill, {width: width.interpolate({inputRange: [0, 1], outputRange: ['0%', '100%']})}]} />
    </View>
  );
}

// 🔥 and the number of right answers in a row, bouncing each time it grows.
function Combo({count}) {
  const styles = useStyles();
  const bounce = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (count < 2) return;
    bounce.setValue(1.5);
    Animated.spring(bounce, {toValue: 1, friction: 3, useNativeDriver: true}).start();
  }, [count, bounce]);
  if (count < 2) return null;
  return (
    <Animated.View style={[styles.combo, count >= COMBO_AT && styles.comboHot, {transform: [{scale: bounce}]}]}>
      <Text style={[styles.comboText, count >= COMBO_AT && styles.comboHotText]}>🔥 {count} in a row{count >= COMBO_AT ? ' · bonus!' : ''}</Text>
    </Animated.View>
  );
}

// "+3 XP" floating up from the card after each answer.
export function XpPop() {
  const {get} = useAppContext();
  const styles = useStyles();
  const pop = get('portuguese.xpPop');
  const rise = useRef(new Animated.Value(1)).current;
  const [shownPop, setShownPop] = useState(null);

  useEffect(() => {
    if (!pop?.at) return;
    setShownPop(pop);
    rise.setValue(0);
    Animated.timing(rise, {toValue: 1, duration: 1100, easing: Easing.out(Easing.quad), useNativeDriver: true}).start();
  }, [pop, rise]);

  if (!shownPop) return null;
  return (
    <Animated.Text pointerEvents="none" style={[styles.xp, {
      opacity: rise.interpolate({inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 1, 1, 0]}),
      transform: [
        {translateY: rise.interpolate({inputRange: [0, 1], outputRange: [10, -50]})},
        {scale: rise.interpolate({inputRange: [0, 0.2, 1], outputRange: [0.6, 1.2, 1]})},
      ],
    }]}>+{shownPop.amount} XP</Animated.Text>
  );
}

const useStyles = () => StyleSheet.create({
  root: {gap: 16},
  top: {gap: 8},
  topRow: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 30},
  small: {fontSize: 14},
  track: {height: 12, borderRadius: 6, backgroundColor: useColor('surface-at-4'), overflow: 'hidden'},
  fill: {height: 12, borderRadius: 6, backgroundColor: useColor('success')},
  combo: {paddingHorizontal: 12, paddingVertical: 4, borderRadius: 14, backgroundColor: useColor('surface-at-3')},
  comboHot: {backgroundColor: useColor('warning-container')},
  comboText: {fontSize: 14, fontWeight: '800', color: useColor('on-surface')},
  comboHotText: {color: useColor('on-warning-container')},
  card: {alignItems: 'center', paddingVertical: 32, gap: 20, minHeight: 280, justifyContent: 'center'},
  newCard: {borderWidth: 2, borderColor: useColor('warning')},
  sounds: {flexDirection: 'row', alignItems: 'center', gap: 16},
  answer: {alignItems: 'center', gap: 10},
  portuguese: {fontSize: 30, lineHeight: 40, fontWeight: '700', textAlign: 'center', color: useColor('on-surface'), letterSpacing: 0.4},
  english: {fontSize: 20, lineHeight: 28, textAlign: 'center', color: useColor('on-surface-variant')},
  note: {textAlign: 'center', fontSize: 15},
  centerText: {textAlign: 'center'},
  row: {flexDirection: 'row', gap: 10, flexWrap: 'wrap', justifyContent: 'center'},
  grow: {flexGrow: 1},
  grades: {flexDirection: 'row', gap: 8},
  grade: {flex: 1, paddingHorizontal: 6},
  failed: {color: useColor('error'), textAlign: 'center'},
  link: {textAlign: 'center', color: useColor('primary'), fontWeight: '600'},
  xp: {position: 'absolute', top: 12, right: 18, fontSize: 22, fontWeight: '900', color: useColor('warning')},
});
