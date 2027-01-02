import React, {useEffect, useRef} from 'react';
import {Animated, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';

import {Button, Card, Loading, Muted} from './ui';
import {Chest, STEP_EMOJI, SessionView} from './SessionView';
import {Flame, GoalRing, Tile} from './game';
import {post, useBump, useGo, usePortuguese} from './data';
import {useAppContext} from '../../context/AppContext';
import {useRewards} from './rewards';
import {useBottomInset} from '../useCompactLayout';
import {useColor} from '../theme';

// Where every day starts: one big button for today's session, and the path of the course: the lessons
// you've done as azulejo tiles, the one you're on as a trail of steps, and what's ahead.
export function PathView() {
  const {get, set} = useAppContext();
  const session = get('portuguese.session');
  const {data: plan, error, reload} = usePortuguese('/portuguese');

  useEffect(() => {
    if (plan?.game) set('portuguese.game', plan.game);
  }, [plan, set]);

  if (session) return <SessionView startWith={session.startWith} onExit={() => { set('portuguese.session', null); reload(); }} />;
  if (!plan) return <Loading error={error} onRetry={reload} />;
  return <Path plan={plan} onStart={startWith => set('portuguese.session', {startWith, at: Date.now()})} />;
}

function Path({plan, onStart}) {
  const styles = useStyles();
  const bottomInset = useBottomInset();
  const go = useGo();
  const game = plan.game;
  const evening = new Date().getHours() >= 18;
  const lessons = plan.lessons;
  const done = lessons.filter(lesson => lesson.status === 'done');
  const ahead = lessons.filter(lesson => lesson.status === 'locked');

  return (
    <ScrollView contentContainerStyle={[styles.content, {paddingBottom: bottomInset + 32}]}>
      <Header game={game} onTrophies={() => go('rewards')} />

      {plan.saved_by_freeze.length ? (
        <Card style={styles.banner}><Text style={styles.bannerText}>🥮 A pastel de nata saved your streak on {plan.saved_by_freeze.map(formatDay).join(' and ')}. Delicioso.</Text></Card>
      ) : null}
      {game.streak_at_risk && evening ? (
        <Card style={styles.warning}><Text style={styles.warningText}>🔥 Your {game.streak}-day streak ends at midnight. {game.goal - game.today_xp} XP to go!</Text></Card>
      ) : null}

      {game.chest ? <Chest chest={game.chest} /> : null}

      <StartCard plan={plan} game={game} onStart={onStart} onTutor={() => go('tutor')} />

      {done.length ? (
        <Pressable onPress={() => go('rewards')}>
          <View style={styles.tiles}>
            {done.slice(-8).map(lesson => <Tile key={lesson.number} {...lesson} size={38} />)}
            {done.length > 8 ? <Muted style={styles.small}>+{done.length - 8}</Muted> : null}
          </View>
        </Pressable>
      ) : null}

      <Text style={styles.lessonKicker}>Lesson {plan.unit.number} of {lessons.length}</Text>
      <Text style={styles.lessonTitle}>{plan.unit.title}</Text>
      <Muted style={styles.centerText}>{plan.unit.goal}</Muted>

      <Trail steps={plan.steps} waiting={plan.waiting} onStart={() => onStart('step')} onOpen={() => go('units', {unit: plan.unit.number})} />

      {ahead.length ? (
        <View style={styles.ahead}>
          {ahead.slice(0, 3).map(lesson => (
            <Pressable key={lesson.number} onPress={() => go('units', {unit: lesson.number})} style={styles.aheadRow}>
              <Text style={styles.aheadLock}>🔒</Text>
              <Text style={styles.aheadTitle}>{lesson.number}. {lesson.title}</Text>
            </Pressable>
          ))}
          {ahead.length > 3 ? <Muted style={styles.centerText}>…and {ahead.length - 3} more lessons, all the way to A2.</Muted> : null}
        </View>
      ) : null}

      <Extras plan={plan} />
    </ScrollView>
  );
}

// Streak, freezes, today's goal and the level, always at the top.
function Header({game, onTrophies}) {
  const styles = useStyles();
  const level = game.level;
  return (
    <View style={styles.header}>
      <View style={styles.headerRow}>
        <View style={styles.stat}>
          <Flame streak={game.streak} />
          <Text style={styles.statNumber}>{game.streak}</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statEmoji}>🥮</Text>
          <Text style={styles.statNumber}>{game.freezes}</Text>
        </View>
        <Pressable style={styles.level} onPress={onTrophies}>
          <Text style={styles.levelName} numberOfLines={1}>🚋 {level.name}</Text>
          <View style={styles.levelTrack}><View style={[styles.levelFill, {width: `${Math.round(level.share * 100)}%`}]} /></View>
          <Text style={styles.levelNext} numberOfLines={1}>{level.next ? `${level.to - level.xp} XP to ${level.next}` : 'You made it to Porto!'}</Text>
        </Pressable>
        <GoalRing value={game.today_xp} goal={game.goal} size={54}>
          <Text style={styles.ringText}>{game.goal_met ? '✓' : `${game.today_xp}`}</Text>
        </GoalRing>
      </View>
    </View>
  );
}

// The one button that matters.
function StartCard({plan, game, onStart, onTutor}) {
  const styles = useStyles();
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, {toValue: 1.03, duration: 900, useNativeDriver: true}),
      Animated.timing(pulse, {toValue: 1, duration: 900, useNativeDriver: true}),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const step = plan.step;
  const cards = plan.reviews.length;
  const parts = [
    cards ? `🏃 Warm-up: ${cards} card${cards === 1 ? '' : 's'}` : null,
    step && !plan.waiting ? `${STEP_EMOJI[step.kind]} ${step.title}` : null,
  ].filter(Boolean);

  const title = game.goal_met ? 'Goal reached! 🎉' : game.today_xp > 0 ? 'Keep going' : greeting();
  const nothing = !parts.length;

  return (
    <Animated.View style={{transform: [{scale: game.goal_met || nothing ? 1 : pulse}]}}>
      <Card style={[styles.start, game.goal_met && styles.startDone]}>
        <Text style={styles.startTitle}>{title}</Text>
        {nothing ? (
          <Muted>{plan.waiting === 'tomorrow' ? 'All done for today: new phrases come tomorrow. Fancy a chat with the tutor?' : 'Nothing waiting right now. The tutor is always up for a chat.'}</Muted>
        ) : (
          <View style={styles.parts}>
            {parts.map(part => <Text key={part} style={styles.part}>{part}</Text>)}
            {plan.waiting === 'repair' ? <Muted style={styles.small}>🛠️ Repair day: reviews first, new phrases once they’re solid.</Muted> : null}
            {plan.waiting === 'tomorrow' ? <Muted style={styles.small}>😴 Today’s new phrases are in. More tomorrow.</Muted> : null}
          </View>
        )}
        {nothing
          ? <Button title="Chat with the tutor" kind="secondary" onPress={onTutor} />
          : <Button title={game.goal_met ? 'Keep going (bonus XP)' : game.today_xp > 0 ? 'Continue' : 'Start'} onPress={() => onStart('warmup')} style={styles.startButton} />}
        {!game.goal_met ? <Muted style={styles.small}>Today’s goal: {game.goal} XP · {game.goal - game.today_xp} to go</Muted> : null}
      </Card>
    </Animated.View>
  );
}

// The steps of the lesson you're on, as a winding trail, ending in the lesson's chest.
function Trail({steps, waiting, onStart, onOpen}) {
  const styles = useStyles();
  const offsets = [0, 46, 70, 46, 0, -46, -70, -46];
  const nodes = [...steps, {key: 'chest', kind: 'chest', title: 'Lesson chest', status: steps.every(step => step.status === 'done') ? 'done' : 'locked'}];

  return (
    <View style={styles.trail}>
      {nodes.map((node, i) => (
        <View key={node.key} style={styles.trailItem}>
          {i > 0 ? <Dots from={offsets[(i - 1) % offsets.length]} to={offsets[i % offsets.length]} done={nodes[i - 1].status === 'done'} /> : null}
          <View style={{transform: [{translateX: offsets[i % offsets.length]}]}}>
            <Node node={node} waiting={waiting} onPress={node.status === 'current' ? onStart : onOpen} />
          </View>
        </View>
      ))}
    </View>
  );
}

function Dots({from, to, done}) {
  const styles = useStyles();
  return (
    <View style={styles.dots}>
      {[0.25, 0.5, 0.75].map(t => <View key={t} style={[styles.dot, done && styles.dotDone, {transform: [{translateX: from + (to - from) * t}]}]} />)}
    </View>
  );
}

function Node({node, waiting, onPress}) {
  const styles = useStyles();
  const ring = useRef(new Animated.Value(0)).current;
  const current = node.status === 'current';

  useEffect(() => {
    if (!current) return;
    const loop = Animated.loop(Animated.timing(ring, {toValue: 1, duration: 1600, useNativeDriver: true}));
    loop.start();
    return () => loop.stop();
  }, [current, ring]);

  const emoji = node.kind === 'chest' ? '🎁' : node.status === 'done' ? '✓' : STEP_EMOJI[node.kind];
  const sleeping = current && node.kind === 'phrases' && waiting;
  return (
    <Pressable onPress={onPress} style={styles.node} accessibilityRole="button" accessibilityLabel={`${node.title}, ${node.status}`}>
      {current ? (
        <Animated.View style={[styles.nodeRing, {
          opacity: ring.interpolate({inputRange: [0, 1], outputRange: [0.6, 0]}),
          transform: [{scale: ring.interpolate({inputRange: [0, 1], outputRange: [1, 1.6]})}],
        }]} />
      ) : null}
      <View style={[styles.nodeCircle, node.status === 'done' && styles.nodeDone, current && styles.nodeCurrent, node.status === 'locked' && styles.nodeLocked]}>
        <Text style={[styles.nodeEmoji, node.status === 'done' && node.kind !== 'chest' && styles.nodeCheck]}>{sleeping ? '😴' : emoji}</Text>
        {node.kind === 'phrases' && node.status !== 'done' && node.count ? <Text style={styles.nodeCount}>{node.count}/{node.size}</Text> : null}
      </View>
      <Text style={[styles.nodeTitle, node.status === 'locked' && styles.nodeTitleLocked]} numberOfLines={2}>{current ? (sleeping ? 'Tomorrow' : 'START') : node.title}</Text>
    </Pressable>
  );
}

// Practice outside the app counts too.
function Extras({plan}) {
  const styles = useStyles();
  const bump = useBump();
  const handleRewards = useRewards();
  const tick = async activity => {
    try {
      const result = await post('/portuguese/today', {done: activity});
      handleRewards(result.rewards);
      bump();
    } catch {}
  };
  const items = [
    {key: 'friend', emoji: '💬', title: 'Talked with your Portuguese friend', detail: plan.friend_due ? 'A voice message or a chat counts. +30 XP' : 'Done this week. Another one? +30 XP'},
    {key: 'audio', emoji: '🎧', title: 'Extra listening', detail: 'A podcast, Pimsleur or RTP Play. +10 XP'},
  ];
  return (
    <View style={styles.extras}>
      <Text style={styles.extrasTitle}>Away from the app</Text>
      {items.map(item => {
        const done = plan.done.includes(item.key);
        return (
          <Pressable key={item.key} onPress={() => !done && tick(item.key)} style={[styles.extra, done && styles.extraDone]}>
            <Text style={styles.extraEmoji}>{done ? '✅' : item.emoji}</Text>
            <View style={styles.extraText}>
              <Text style={styles.extraTitle}>{item.title}</Text>
              <Muted style={styles.small}>{done ? 'Ticked off today. Boa!' : item.detail}</Muted>
            </View>
          </Pressable>
        );
      })}
      <Muted style={styles.centerText}>{plan.minutes} minutes practised today · {plan.stats.phrases_started} of {plan.stats.phrases_total} phrases started</Muted>
    </View>
  );
}

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? 'Bom dia! ☀️' : hour < 20 ? 'Boa tarde! 👋' : 'Boa noite! 🌙';
}

function formatDay(date) {
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', {weekday: 'long'});
}

const useStyles = () => StyleSheet.create({
  content: {padding: 16, gap: 16, width: '100%', maxWidth: 680, alignSelf: 'center'},
  small: {fontSize: 14, lineHeight: 20},
  centerText: {textAlign: 'center'},
  header: {paddingTop: 4},
  headerRow: {flexDirection: 'row', alignItems: 'center', gap: 14},
  stat: {flexDirection: 'row', alignItems: 'center', gap: 2},
  statEmoji: {fontSize: 26},
  statNumber: {fontSize: 20, fontWeight: '800', color: useColor('on-surface')},
  level: {flex: 1, gap: 4},
  levelName: {fontSize: 15, fontWeight: '800', color: useColor('on-surface')},
  levelTrack: {height: 8, borderRadius: 4, backgroundColor: useColor('surface-at-4'), overflow: 'hidden'},
  levelFill: {height: 8, borderRadius: 4, backgroundColor: useColor('tertiary-container')},
  levelNext: {fontSize: 12, color: useColor('on-surface-variant')},
  ringText: {fontSize: 14, fontWeight: '800', color: useColor('on-surface')},
  banner: {backgroundColor: useColor('surface-at-3')},
  bannerText: {fontSize: 16, lineHeight: 24, color: useColor('on-surface')},
  warning: {backgroundColor: useColor('warning-container')},
  warningText: {fontSize: 16, lineHeight: 24, fontWeight: '700', color: useColor('on-warning-container')},
  start: {gap: 12, padding: 22, backgroundColor: useColor('surface-at-3')},
  startDone: {backgroundColor: useColor('success-container')},
  startTitle: {fontSize: 28, fontWeight: '800', color: useColor('on-surface')},
  parts: {gap: 6},
  part: {fontSize: 18, lineHeight: 26, fontWeight: '600', color: useColor('on-surface')},
  startButton: {minHeight: 60, borderRadius: 30},
  tiles: {flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4, flexWrap: 'wrap'},
  lessonKicker: {textAlign: 'center', fontSize: 14, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase', color: useColor('primary'), marginTop: 8},
  lessonTitle: {textAlign: 'center', fontSize: 24, fontWeight: '800', color: useColor('on-surface')},
  trail: {alignItems: 'center', paddingVertical: 8},
  trailItem: {alignItems: 'center'},
  dots: {height: 30, justifyContent: 'space-evenly', alignItems: 'center'},
  dot: {width: 7, height: 7, borderRadius: 4, backgroundColor: useColor('surface-at-5')},
  dotDone: {backgroundColor: useColor('success')},
  node: {alignItems: 'center', width: 120, gap: 6},
  nodeRing: {position: 'absolute', top: 0, width: 72, height: 72, borderRadius: 36, backgroundColor: useColor('warning')},
  nodeCircle: {width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: useColor('surface-at-3'), borderBottomWidth: 5, borderBottomColor: useColor('surface-at-5')},
  nodeDone: {backgroundColor: useColor('success-container'), borderBottomColor: useColor('success')},
  nodeCurrent: {backgroundColor: useColor('warning-container'), borderBottomColor: useColor('warning')},
  nodeLocked: {opacity: 0.55},
  nodeEmoji: {fontSize: 30},
  nodeCheck: {fontSize: 30, fontWeight: '900', color: useColor('on-success-container')},
  nodeCount: {position: 'absolute', bottom: -2, fontSize: 11, fontWeight: '800', color: useColor('on-warning-container')},
  nodeTitle: {fontSize: 13, fontWeight: '700', textAlign: 'center', color: useColor('on-surface')},
  nodeTitleLocked: {color: useColor('on-surface-variant')},
  ahead: {gap: 8, marginTop: 4},
  aheadRow: {flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: useColor('surface-at-2')},
  aheadLock: {fontSize: 16},
  aheadTitle: {flex: 1, fontSize: 16, fontWeight: '600', color: useColor('on-surface-variant')},
  extras: {gap: 10, marginTop: 12},
  extrasTitle: {fontSize: 18, fontWeight: '700', color: useColor('on-surface')},
  extra: {flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 16, backgroundColor: useColor('surface-at-2')},
  extraDone: {opacity: 0.7},
  extraEmoji: {fontSize: 26},
  extraText: {flex: 1, gap: 2},
  extraTitle: {fontSize: 16, fontWeight: '700', color: useColor('on-surface')},
});
