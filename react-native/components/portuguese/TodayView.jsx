import React from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';

import {Bar, Button, Card, Heading, Loading, Muted} from './ui';
import {post, useBump, useGo, usePortuguese} from './data';
import {useBottomInset} from '../useCompactLayout';
import {useColor} from '../theme';

// What the pace means today, in plain words.
const PACE = {
  normal: 'A normal day: your usual amount of new phrases.',
  faster: 'You’re remembering almost everything, so there are a few extra new phrases today.',
  slower: 'Some phrases didn’t stick this week, so fewer new ones today.',
  struggling: 'Lots slipped this week. Today is only review, to make what you know solid first.',
  catch_up: 'There’s a pile of cards waiting. Catch-up day: only review, no new phrases.',
};

const NEEDS = {
  listening: 'pass the listening check',
  speaking: 'do the speaking task with the tutor',
  reviews: 'keep reviewing until most phrases have stuck',
};

export function TodayView() {
  const styles = useStyles();
  const bottomInset = useBottomInset();
  const go = useGo();
  const bump = useBump();
  const {data: plan, error, reload} = usePortuguese('/portuguese');

  if (!plan) return <Loading error={error} onRetry={reload} />;

  const cardsLeft = plan.reviews.length + plan.new.length;
  const unit = plan.unit;
  const toggle = activity => post('/portuguese/today', plan.done.includes(activity) ? {undo: activity} : {done: activity}).then(bump).catch(() => {});

  // The rest of the 30 minutes, each with where it happens in the app.
  const activities = [
    {key: 'listening', title: 'Listen', detail: unit && !unit.listening_passed ? `Listening check, lesson ${unit.number}` : 'A short story from phrases you know', onPress: () => go('units', {unit: unit?.number})},
    {key: 'shadowing', title: 'Shadow', detail: `Repeat the dialogue of lesson ${unit?.number} straight after the voice`, onPress: () => go('units', {unit: unit?.number})},
    {key: 'tutor', title: 'Talk', detail: unit?.ready_for_speaking && !unit.speaking_passed ? `Speaking task, lesson ${unit.number}` : 'A chat with the tutor', onPress: () => go('tutor', {tutor: {kind: unit?.ready_for_speaking && !unit.speaking_passed ? 'task' : 'chat', unit: unit?.number}})},
    {key: 'friend', title: 'Your Portuguese friend', detail: plan.friend_due ? 'A voice message or chat this week' : 'Done this week', optional: !plan.friend_due},
    {key: 'audio', title: 'Extra listening', detail: 'Pimsleur, a podcast or RTP Play', optional: true},
  ];

  return (
    <ScrollView contentContainerStyle={[styles.content, {paddingBottom: bottomInset + 24}]}>
      <View style={styles.header}>
        <Heading>Bom dia!</Heading>
        <Text style={styles.streak}>{plan.streak > 0 ? `${plan.streak} day${plan.streak === 1 ? '' : 's'} in a row` : 'Start your streak today'}</Text>
      </View>

      <Card style={styles.hero}>
        <Text style={styles.heroTitle}>{cardsLeft > 0 ? `${cardsLeft} cards today` : 'Cards done for today'}</Text>
        <Muted>{cardsLeft > 0 ? `${plan.reviews.length} to review, ${plan.new.length} new.` : `${plan.reviewed_today} answered today. Muito bem!`} {PACE[plan.pace.reason]}</Muted>
        <View style={styles.minutes}>
          <Bar share={plan.minutes / plan.daily_minutes} />
          <Muted style={styles.small}>{plan.minutes} of {plan.daily_minutes} minutes</Muted>
        </View>
        {cardsLeft > 0 ? <Button title="Start practice" onPress={() => go('practice')} /> : null}
        {plan.blocked_by ? (
          <Muted style={styles.blocked}>
            New phrases are waiting for lesson {plan.blocked_by.unit}: {plan.blocked_by.needs.map(need => NEEDS[need]).join(' and ')}.
          </Muted>
        ) : null}
      </Card>

      {unit ? (
        <Pressable onPress={() => go('units', {unit: unit.number})}>
          <Card>
            <Muted style={styles.small}>Lesson {unit.number} of 45</Muted>
            <Text style={styles.unitTitle}>{unit.title}</Text>
            <Muted>{unit.goal}</Muted>
            <Bar share={unit.known_share} />
            <Muted style={styles.small}>
              {unit.known} of {unit.total} phrases stuck · listening {unit.listening_passed ? '✓' : 'to do'} · speaking {unit.speaking_passed ? '✓' : 'to do'}
            </Muted>
          </Card>
        </Pressable>
      ) : null}

      <Text style={styles.section}>The rest of your 30 minutes</Text>
      {activities.map(activity => {
        const done = plan.done.includes(activity.key);
        return (
          <View key={activity.key} style={styles.activity}>
            <Pressable onPress={() => toggle(activity.key)} accessibilityRole="checkbox" accessibilityState={{checked: done}} style={[styles.check, done && styles.checked]}>
              {done ? <Text style={styles.checkMark}>✓</Text> : null}
            </Pressable>
            <Pressable style={styles.activityText} onPress={activity.onPress ?? (() => toggle(activity.key))}>
              <Text style={[styles.activityTitle, done && styles.activityDone]}>{activity.title}{activity.optional ? ' (optional)' : ''}</Text>
              <Muted style={styles.small}>{activity.detail}</Muted>
            </Pressable>
          </View>
        );
      })}

      <Muted style={styles.footer}>
        {plan.stats.phrases_known} of {plan.stats.phrases_total} phrases known · {plan.stats.units_done} of {plan.stats.units_total} lessons done
      </Muted>
    </ScrollView>
  );
}

const useStyles = () => StyleSheet.create({
  content: {padding: 16, gap: 14, width: '100%', maxWidth: 760, alignSelf: 'center'},
  header: {gap: 2, paddingTop: 8},
  streak: {fontSize: 16, fontWeight: '600', color: useColor('primary')},
  hero: {backgroundColor: useColor('surface-at-3'), gap: 12},
  heroTitle: {fontSize: 24, fontWeight: '700', color: useColor('on-surface')},
  minutes: {gap: 6},
  small: {fontSize: 14, lineHeight: 20},
  blocked: {color: useColor('warning')},
  unitTitle: {fontSize: 22, fontWeight: '700', color: useColor('on-surface')},
  section: {fontSize: 18, fontWeight: '700', color: useColor('on-surface'), marginTop: 6},
  activity: {flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 6},
  check: {width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: useColor('outline'), alignItems: 'center', justifyContent: 'center'},
  checked: {backgroundColor: useColor('success-container'), borderColor: useColor('success-container')},
  checkMark: {color: useColor('on-success-container'), fontSize: 16, fontWeight: '800'},
  activityText: {flex: 1, gap: 2},
  activityTitle: {fontSize: 17, fontWeight: '600', color: useColor('on-surface')},
  activityDone: {color: useColor('on-surface-variant')},
  footer: {textAlign: 'center', fontSize: 14, marginTop: 8},
});
