import React from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';

import {Bar, Button, Card, Heading, Loading, Muted} from './ui';
import {Dialogue, Line, Listening, Story} from './lesson';
import {post, useBump, useGo, usePortuguese} from './data';
import {useAppContext} from '../../context/AppContext';
import {useBottomInset} from '../useCompactLayout';
import {useColor} from '../theme';

const STATUS = {done: 'Done', open: 'Open', locked: 'Later'};

export function UnitsView() {
  const {get, set} = useAppContext();
  const number = get('portuguese.unit');
  return number ? <UnitDetail number={number} onBack={() => set('portuguese.unit', null)} /> : <UnitList onOpen={n => set('portuguese.unit', n)} />;
}

function UnitList({onOpen}) {
  const styles = useStyles();
  const bottomInset = useBottomInset();
  const {data, error, reload} = usePortuguese('/portuguese/units');
  if (!data) return <Loading error={error} onRetry={reload} />;

  return (
    <ScrollView contentContainerStyle={[styles.content, {paddingBottom: bottomInset + 24}]}>
      <Heading>Lessons</Heading>
      <Muted>Every lesson, to look back or peek ahead. The path on the first tab takes you through them in order.</Muted>
      {data.units.map(unit => (
        <Pressable key={unit.number} onPress={() => onOpen(unit.number)}>
          <View style={[styles.unitRow, unit.number === data.current && styles.current, unit.status === 'locked' && styles.locked]}>
            <Text style={[styles.unitNumber, unit.status === 'done' && styles.doneNumber]}>{unit.status === 'done' ? (unit.starred ? '★' : '✓') : unit.number}</Text>
            <View style={styles.unitText}>
              <Text style={styles.unitTitle}>{unit.title}</Text>
              {unit.status !== 'locked' ? <Bar share={unit.status === 'done' ? unit.known_share : unit.steps_done / unit.steps_total} /> : <Muted style={styles.small}>{unit.goal}</Muted>}
            </View>
            <Muted style={styles.small}>{STATUS[unit.status]}</Muted>
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function UnitDetail({number, onBack}) {
  const styles = useStyles();
  const bottomInset = useBottomInset();
  const go = useGo();
  const bump = useBump();
  const {data: unit, error, reload} = usePortuguese(`/portuguese/units/${number}`);
  if (!unit) return <Loading error={error} onRetry={reload} />;
  const progress = unit.progress;

  return (
    <ScrollView contentContainerStyle={[styles.content, {paddingBottom: bottomInset + 24}]}>
      <Pressable onPress={onBack}><Muted style={styles.link}>‹ All lessons</Muted></Pressable>
      <Muted style={styles.small}>Lesson {unit.number} of 45 · {STATUS[progress.status]}</Muted>
      <Heading>{unit.title}</Heading>
      <Text style={styles.goal}>{unit.goal}</Text>
      <Muted>{unit.intro}</Muted>

      <Card>
        <Text style={styles.sectionTitle}>Progress</Text>
        <Bar share={progress.known_share} />
        <Muted style={styles.small}>{progress.known} of {progress.total} phrases stuck ({progress.introduced} started)</Muted>
        <Muted style={styles.small}>
          Listening check: {progress.listening_passed ? `passed (${progress.listening_score}%)` : progress.listening_score != null ? `${progress.listening_score}%, 80% to pass` : 'not done yet'}
          {'\n'}Speaking task: {progress.speaking_passed ? 'passed' : 'not done yet'}
        </Muted>
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Sound: {unit.sound.title}</Text>
        <Muted>{unit.sound.explain}</Muted>
        {unit.sound.examples.map(example => <Line key={example.pt} pt={example.pt} en={example.en} />)}
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>{unit.grammar.title}</Text>
        <Muted>{unit.grammar.explain}</Muted>
        {unit.grammar.examples.map(example => <Line key={example.pt} pt={example.pt} en={example.en} />)}
      </Card>

      <Dialogue dialogue={unit.dialogue} onDone={mode => mode === 'shadow' && post('/portuguese/today', {done: 'shadowing'}).then(bump).catch(() => {})} />
      <Listening unit={unit} />

      <Card>
        <Text style={styles.sectionTitle}>Speaking task</Text>
        <Muted>{unit.speaking.task}</Muted>
        <Muted style={styles.small}>The tutor plays {unit.speaking.tutor_role}.</Muted>
        {progress.speaking_feedback ? <Muted style={styles.small}>Last time: {progress.speaking_feedback}</Muted> : null}
        <Button title={progress.speaking_passed ? 'Practise it again' : 'Start the role-play'} onPress={() => go('tutor', {tutor: {kind: 'task', unit: unit.number}})} />
      </Card>

      <Story unit={unit.number} onListened={() => post('/portuguese/today', {done: 'listening'}).then(bump).catch(() => {})} />

      <Card>
        <Text style={styles.sectionTitle}>Phrases ({unit.phrases.length})</Text>
        <Muted style={styles.small}>They come to you in Practice, a few a day. Tap to hear one.</Muted>
        {unit.phrases.map(phrase => (
          <Line key={phrase.key} pt={phrase.pt} en={phrase.en} note={phrase.note}
            dot={phrase.known ? 'known' : phrase.started ? 'started' : null} />
        ))}
      </Card>
    </ScrollView>
  );
}

const useStyles = () => StyleSheet.create({
  content: {padding: 16, gap: 14, width: '100%', maxWidth: 760, alignSelf: 'center'},
  small: {fontSize: 14, lineHeight: 20},
  link: {color: useColor('primary'), fontWeight: '600', paddingVertical: 6},
  goal: {fontSize: 18, fontWeight: '600', color: useColor('on-surface'), lineHeight: 26},
  unitRow: {flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 16, backgroundColor: useColor('surface-at-2')},
  current: {borderWidth: 2, borderColor: useColor('primary-container')},
  locked: {opacity: 0.6},
  unitNumber: {width: 36, height: 36, borderRadius: 18, textAlign: 'center', lineHeight: 36, fontSize: 16, fontWeight: '700', overflow: 'hidden', color: useColor('on-surface'), backgroundColor: useColor('surface-at-4')},
  doneNumber: {backgroundColor: useColor('success-container'), color: useColor('on-success-container')},
  unitText: {flex: 1, gap: 6},
  unitTitle: {fontSize: 17, fontWeight: '600', color: useColor('on-surface')},
  sectionTitle: {fontSize: 19, fontWeight: '700', color: useColor('on-surface')},
  line: {flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4},
  lineText: {flex: 1, gap: 2},
  linePt: {fontSize: 18, lineHeight: 26, fontWeight: '600', color: useColor('on-surface'), letterSpacing: 0.2},
  note: {fontSize: 14, lineHeight: 20, fontStyle: 'italic'},
  dot: {width: 10, height: 10, borderRadius: 5, backgroundColor: useColor('warning')},
  dotKnown: {backgroundColor: useColor('success')},
  row: {flexDirection: 'row', gap: 10, flexWrap: 'wrap', alignItems: 'center'},
  dialogueLine: {borderRadius: 12, padding: 6},
  dialogueCurrent: {backgroundColor: useColor('surface-at-4')},
  who: {fontSize: 13, fontWeight: '700', color: useColor('primary'), marginLeft: 52},
  question: {fontSize: 18, fontWeight: '600', color: useColor('on-surface'), lineHeight: 26},
  option: {minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 14, backgroundColor: useColor('surface-at-3')},
  optionText: {fontSize: 17, color: useColor('on-surface')},
  right: {backgroundColor: useColor('success-container')},
  wrong: {backgroundColor: useColor('error-container')},
  failed: {color: useColor('error')},
  storyTitle: {fontSize: 20, fontWeight: '700', color: useColor('on-surface')},
  storyQuestion: {gap: 8, marginTop: 8},
});
