import React, {useEffect, useRef, useState} from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';

import {Bar, Button, Card, Heading, Loading, Muted, SpeakButton} from './ui';
import {post, useBump, useGo, usePortuguese} from './data';
import {speech} from './speech';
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
      <Muted>Lessons open as you go: the next one starts when the last one’s phrases are nearly all introduced. You can always look ahead.</Muted>
      {data.units.map(unit => (
        <Pressable key={unit.number} onPress={() => onOpen(unit.number)}>
          <View style={[styles.unitRow, unit.number === data.current && styles.current, unit.status === 'locked' && styles.locked]}>
            <Text style={[styles.unitNumber, unit.status === 'done' && styles.doneNumber]}>{unit.status === 'done' ? '✓' : unit.number}</Text>
            <View style={styles.unitText}>
              <Text style={styles.unitTitle}>{unit.title}</Text>
              {unit.status !== 'locked' ? <Bar share={unit.known_share} /> : <Muted style={styles.small}>{unit.goal}</Muted>}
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

      <Dialogue dialogue={unit.dialogue} />
      <Listening unit={unit} />

      <Card>
        <Text style={styles.sectionTitle}>Speaking task</Text>
        <Muted>{unit.speaking.task}</Muted>
        <Muted style={styles.small}>The tutor plays {unit.speaking.tutor_role}.</Muted>
        {progress.speaking_feedback ? <Muted style={styles.small}>Last time: {progress.speaking_feedback}</Muted> : null}
        <Button title={progress.speaking_passed ? 'Practise it again' : 'Start the role-play'} onPress={() => go('tutor', {tutor: {kind: 'task', unit: unit.number}})} />
      </Card>

      <Story unit={unit.number} />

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

function Line({pt, en, note, dot}) {
  const styles = useStyles();
  return (
    <View style={styles.line}>
      <SpeakButton text={pt} size={40} />
      <View style={styles.lineText}>
        <Text style={styles.linePt}>{pt}</Text>
        {en ? <Muted style={styles.small}>{en}</Muted> : null}
        {note ? <Muted style={styles.note}>{note}</Muted> : null}
      </View>
      {dot ? <View style={[styles.dot, dot === 'known' && styles.dotKnown]} /> : null}
    </View>
  );
}

// The dialogue: listen to it all, or shadow it: each line is played, then there's a pause to say it yourself.
function Dialogue({dialogue}) {
  const styles = useStyles();
  const bump = useBump();
  const [playing, setPlaying] = useState(null); // 'listen' | 'shadow'
  const [current, setCurrent] = useState(-1);
  const stopped = useRef(false);
  const speakers = [...new Set(dialogue.lines.map(line => line.who))];

  useEffect(() => () => { stopped.current = true; speech.stop(); }, []);

  const run = async mode => {
    stopped.current = false;
    setPlaying(mode);
    for (let i = 0; i < dialogue.lines.length && !stopped.current; i++) {
      const line = dialogue.lines[i];
      setCurrent(i);
      const started = Date.now();
      await speech.say(line.pt, {voice: speakers.indexOf(line.who) === 1 ? 'second' : 'first', slow: false});
      // Time to repeat the line: a bit longer than it took to hear it.
      if (mode === 'shadow' && !stopped.current) await speech.wait(Math.max(1500, (Date.now() - started) * 1.4));
      else await speech.wait(300);
    }
    if (!stopped.current && mode === 'shadow') post('/portuguese/today', {done: 'shadowing'}).then(bump).catch(() => {});
    setPlaying(null);
    setCurrent(-1);
  };

  const stop = () => { stopped.current = true; speech.stop(); setPlaying(null); setCurrent(-1); };

  return (
    <Card>
      <Text style={styles.sectionTitle}>Dialogue: {dialogue.title}</Text>
      <Muted style={styles.small}>Shadowing: listen to a line, then say it straight after, copying the rhythm. Don’t worry about every word.</Muted>
      <View style={styles.row}>
        {playing ? <Button title="Stop" kind="secondary" onPress={stop} /> : (
          <>
            <Button title="Listen" kind="secondary" onPress={() => run('listen')} />
            <Button title="Shadow" onPress={() => run('shadow')} />
          </>
        )}
      </View>
      {dialogue.lines.map((line, i) => (
        <View key={i} style={[styles.dialogueLine, i === current && styles.dialogueCurrent]}>
          <Text style={styles.who}>{line.who}</Text>
          <Line pt={line.pt} en={line.en} />
        </View>
      ))}
    </Card>
  );
}

// The listening check: hear a sentence, pick what it means. 80% passes.
function Listening({unit}) {
  const styles = useStyles();
  const bump = useBump();
  const items = unit.listening;
  const [index, setIndex] = useState(null); // null: not started
  const [picked, setPicked] = useState(null);
  const [correct, setCorrect] = useState(0);
  const [result, setResult] = useState(null);

  const item = index != null ? items[index] : null;
  useEffect(() => {
    if (item) speech.say(item.pt).catch(() => {});
  }, [item]);

  const pick = option => {
    if (picked != null) return;
    setPicked(option);
    if (option === item.answer) setCorrect(c => c + 1);
  };

  const next = async () => {
    if (index + 1 < items.length) {
      setIndex(index + 1);
      setPicked(null);
      return;
    }
    try {
      setResult(await post(`/portuguese/units/${unit.number}/listening`, {correct, total: items.length}));
      bump();
    } catch {
      setResult({error: true});
    }
    setIndex(null);
    setPicked(null);
  };

  return (
    <Card>
      <Text style={styles.sectionTitle}>Listening check</Text>
      {!item ? (
        <>
          <Muted>{items.length} sentences. Listen (as often as you like), then pick what it means. No reading needed.</Muted>
          {result?.error ? <Muted style={styles.failed}>Couldn’t save the score.</Muted> : null}
          {result && !result.error ? <Muted>{result.passed ? `Passed with ${result.score}%! ` : `${result.score}%: 80% passes. Listen to the dialogue again and have another go.`}</Muted> : null}
          <Button title={result ? 'Try again' : 'Start'} onPress={() => { setCorrect(0); setResult(null); setIndex(0); }} />
        </>
      ) : (
        <>
          <Muted style={styles.small}>{index + 1} of {items.length}</Muted>
          <View style={styles.row}>
            <SpeakButton text={item.pt} size={56} />
            <SpeakButton text={item.pt} size={48} slow />
          </View>
          <Text style={styles.question}>{item.question}</Text>
          {item.options.map((option, i) => {
            const state = picked == null ? null : i === item.answer ? 'right' : i === picked ? 'wrong' : null;
            return (
              <Pressable key={i} onPress={() => pick(i)} style={[styles.option, state === 'right' && styles.right, state === 'wrong' && styles.wrong]}>
                <Text style={styles.optionText}>{option}</Text>
              </Pressable>
            );
          })}
          {picked != null ? (
            <>
              <Muted style={styles.small}>{item.pt}</Muted>
              <Button title={index + 1 < items.length ? 'Next' : 'Finish'} onPress={next} />
            </>
          ) : null}
        </>
      )}
    </Card>
  );
}

// A new short story each time, written by the tutor from phrases you already know.
function Story({unit}) {
  const styles = useStyles();
  const bump = useBump();
  const [story, setStory] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [answers, setAnswers] = useState({});
  const [reading, setReading] = useState(false);
  const stopped = useRef(false);

  useEffect(() => () => { stopped.current = true; }, []);

  const make = async () => {
    setBusy(true);
    setError(null);
    try {
      setStory(await post('/portuguese/story', {unit}));
      setAnswers({});
    } catch {
      setError('The tutor couldn’t write a story right now. Try again in a moment.');
    }
    setBusy(false);
  };

  const listen = async () => {
    stopped.current = false;
    setReading(true);
    for (const line of story.lines) {
      if (stopped.current) break;
      await speech.say(line.pt);
      await speech.wait(350);
    }
    setReading(false);
    post('/portuguese/today', {done: 'listening'}).then(bump).catch(() => {});
  };

  return (
    <Card>
      <Text style={styles.sectionTitle}>Story time</Text>
      <Muted style={styles.small}>A short story made from phrases you know. Listen first, then look at the text if you need it.</Muted>
      {error ? <Muted style={styles.failed}>{error}</Muted> : null}
      {!story ? <Button title="Write me a story" onPress={make} busy={busy} /> : (
        <>
          <Text style={styles.storyTitle}>{story.title}</Text>
          <View style={styles.row}>
            {reading ? <Button title="Stop" kind="secondary" onPress={() => { stopped.current = true; speech.stop(); setReading(false); }} />
              : <Button title="Listen to the story" onPress={listen} />}
            <Button title="Another one" kind="secondary" onPress={make} busy={busy} />
          </View>
          {story.lines.map((line, i) => <Line key={i} pt={line.pt} en={line.en} />)}
          {(story.questions ?? []).map((q, qi) => (
            <View key={qi} style={styles.storyQuestion}>
              <Text style={styles.question}>{q.question}</Text>
              {q.options.map((option, i) => {
                const picked = answers[qi];
                const state = picked == null ? null : i === q.answer ? 'right' : i === picked ? 'wrong' : null;
                return (
                  <Pressable key={i} onPress={() => picked == null && setAnswers(a => ({...a, [qi]: i}))} style={[styles.option, state === 'right' && styles.right, state === 'wrong' && styles.wrong]}>
                    <Text style={styles.optionText}>{option}</Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </>
      )}
    </Card>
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
