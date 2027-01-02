import React, {useEffect, useRef, useState} from 'react';
import {Animated, Pressable, StyleSheet, Text, View} from 'react-native';

import {Button, Card, Muted, SpeakButton} from './ui';
import {feel} from './feel';
import {post, useBump} from './data';
import {speech} from './speech';
import {useRewards} from './rewards';
import {useColor} from '../theme';

// The parts of a lesson, used both by the path's steps and by the library.

export function Line({pt, en, note, dot, highlight}) {
  const styles = useStyles();
  return (
    <View style={[styles.line, highlight && styles.lineHighlight]}>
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
// onDone(mode) once a run got to the end.
export function Dialogue({dialogue, onDone, bare = false}) {
  const styles = useStyles();
  const [playing, setPlaying] = useState(null); // 'listen' | 'shadow'
  const [current, setCurrent] = useState(-1);
  const [yourTurn, setYourTurn] = useState(false);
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
      if (mode === 'shadow' && !stopped.current) {
        setYourTurn(true);
        await speech.wait(Math.max(1500, (Date.now() - started) * 1.4));
        setYourTurn(false);
      } else {
        await speech.wait(300);
      }
    }
    const finished = !stopped.current;
    setPlaying(null);
    setCurrent(-1);
    if (finished) onDone?.(mode);
  };

  const stop = () => { stopped.current = true; speech.stop(); setPlaying(null); setCurrent(-1); setYourTurn(false); };

  const body = (
    <>
      <View style={styles.row}>
        {playing ? <Button title="Stop" kind="secondary" onPress={stop} /> : (
          <>
            <Button title="Listen" kind="secondary" onPress={() => run('listen')} />
            <Button title="Shadow" onPress={() => run('shadow')} />
          </>
        )}
        {yourTurn ? <Text style={styles.yourTurn}>🎙️ Your turn, say it!</Text> : null}
      </View>
      {dialogue.lines.map((line, i) => (
        <View key={i} style={[styles.dialogueLine, i === current && styles.dialogueCurrent]}>
          <Text style={styles.who}>{line.who}</Text>
          <Line pt={line.pt} en={line.en} />
        </View>
      ))}
    </>
  );

  if (bare) return body;
  return (
    <Card>
      <Text style={styles.sectionTitle}>Dialogue: {dialogue.title}</Text>
      <Muted style={styles.small}>Shadowing: listen to a line, then say it straight after, copying the rhythm. Don’t worry about every word.</Muted>
      {body}
    </Card>
  );
}

// The listening check: hear a sentence, pick what it means. 80% passes. onResult({score, passed}).
export function Listening({unit, onResult, bare = false}) {
  const styles = useStyles();
  const bump = useBump();
  const handleRewards = useRewards();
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
    if (option === item.answer) { setCorrect(c => c + 1); feel('right'); } else feel('wrong');
  };

  const next = async () => {
    if (index + 1 < items.length) {
      setIndex(index + 1);
      setPicked(null);
      return;
    }
    let outcome;
    try {
      outcome = await post(`/portuguese/units/${unit.number}/listening`, {correct, total: items.length});
      handleRewards(outcome.rewards);
      bump();
    } catch {
      outcome = {error: true};
    }
    setResult(outcome);
    setIndex(null);
    setPicked(null);
    if (!outcome.error) onResult?.(outcome);
  };

  const body = !item ? (
    <>
      {!result ? <Muted>{items.length} sentences. Listen (as often as you like), then pick what it means. No reading needed.</Muted> : null}
      {result?.error ? <Muted style={styles.failed}>Couldn’t save the score.</Muted> : null}
      {result && !result.error ? (
        <Text style={styles.score}>{result.passed ? `🎧 Passed with ${result.score}%!` : `${result.score}%. You need 80% to pass: listen to the dialogue again and have another go.`}</Text>
      ) : null}
      {!result?.passed ? <Button title={result ? 'Try again' : 'Start'} onPress={() => { setCorrect(0); setResult(null); setIndex(0); }} /> : null}
    </>
  ) : (
    <>
      <View style={styles.dots}>
        {items.map((_, i) => <View key={i} style={[styles.progressDot, i < index && styles.progressDone, i === index && styles.progressNow]} />)}
      </View>
      <View style={styles.row}>
        <SpeakButton text={item.pt} size={64} />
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
  );

  if (bare) return body;
  return (
    <Card>
      <Text style={styles.sectionTitle}>Listening check</Text>
      {body}
    </Card>
  );
}

// A new short story each time, written by the tutor from phrases you already know. onListened once heard.
export function Story({unit, onListened, bare = false}) {
  const styles = useStyles();
  const [story, setStory] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [answers, setAnswers] = useState({});
  const [reading, setReading] = useState(-1);
  const stopped = useRef(false);

  useEffect(() => () => { stopped.current = true; speech.stop(); }, []);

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

  useEffect(() => {
    if (bare && !story && !busy && !error) make();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const listen = async () => {
    stopped.current = false;
    for (let i = 0; i < story.lines.length; i++) {
      if (stopped.current) break;
      setReading(i);
      await speech.say(story.lines[i].pt);
      await speech.wait(350);
    }
    const finished = !stopped.current;
    setReading(-1);
    if (finished) onListened?.();
  };

  const pick = (qi, i, q) => {
    if (answers[qi] != null) return;
    setAnswers(a => ({...a, [qi]: i}));
    feel(i === q.answer ? 'right' : 'wrong');
  };

  const body = (
    <>
      {error ? <><Muted style={styles.failed}>{error}</Muted><Button title="Try again" onPress={make} busy={busy} /></> : null}
      {!story ? (busy ? <Muted>✍️ The tutor is writing a story for you…</Muted> : !error ? <Button title="Write me a story" onPress={make} busy={busy} /> : null) : (
        <>
          <Text style={styles.storyTitle}>{story.title}</Text>
          <View style={styles.row}>
            {reading >= 0 ? <Button title="Stop" kind="secondary" onPress={() => { stopped.current = true; speech.stop(); setReading(-1); }} />
              : <Button title="▶ Listen to the story" onPress={listen} />}
            {!bare ? <Button title="Another one" kind="secondary" onPress={make} busy={busy} /> : null}
          </View>
          {story.lines.map((line, i) => <Line key={i} pt={line.pt} en={line.en} highlight={i === reading} />)}
          {(story.questions ?? []).map((q, qi) => (
            <View key={qi} style={styles.storyQuestion}>
              <Text style={styles.question}>{q.question}</Text>
              {q.options.map((option, i) => {
                const picked = answers[qi];
                const state = picked == null ? null : i === q.answer ? 'right' : i === picked ? 'wrong' : null;
                return (
                  <Pressable key={i} onPress={() => pick(qi, i, q)} style={[styles.option, state === 'right' && styles.right, state === 'wrong' && styles.wrong]}>
                    <Text style={styles.optionText}>{option}</Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </>
      )}
    </>
  );

  if (bare) return body;
  return (
    <Card>
      <Text style={styles.sectionTitle}>Story time</Text>
      <Muted style={styles.small}>A short story made from phrases you know. Listen first, then look at the text if you need it.</Muted>
      {body}
    </Card>
  );
}

// Plays a list of {pt, en} one by one, with a pause after each to say it yourself.
export function RepeatAfterMe({examples, onDone}) {
  const styles = useStyles();
  const [current, setCurrent] = useState(-1);
  const [yourTurn, setYourTurn] = useState(false);
  const stopped = useRef(false);
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => () => { stopped.current = true; speech.stop(); }, []);
  useEffect(() => {
    if (!yourTurn) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, {toValue: 1.15, duration: 400, useNativeDriver: true}),
      Animated.timing(pulse, {toValue: 1, duration: 400, useNativeDriver: true}),
    ]));
    loop.start();
    return () => loop.stop();
  }, [yourTurn, pulse]);

  const run = async () => {
    stopped.current = false;
    for (let i = 0; i < examples.length && !stopped.current; i++) {
      setCurrent(i);
      const started = Date.now();
      await speech.say(examples[i].pt, {slow: true});
      if (stopped.current) break;
      setYourTurn(true);
      await speech.wait(Math.max(1500, (Date.now() - started) * 1.2));
      setYourTurn(false);
    }
    const finished = !stopped.current;
    setCurrent(-1);
    if (finished) onDone?.();
  };

  return (
    <View style={styles.repeat}>
      <View style={styles.row}>
        {current >= 0 ? <Button title="Stop" kind="secondary" onPress={() => { stopped.current = true; speech.stop(); setCurrent(-1); setYourTurn(false); }} />
          : <Button title="🔁 Repeat after me" onPress={run} />}
        {yourTurn ? <Animated.Text style={[styles.yourTurn, {transform: [{scale: pulse}]}]}>🎙️ Your turn!</Animated.Text> : null}
      </View>
      {examples.map((example, i) => <Line key={`${example.pt}-${i}`} pt={example.pt} en={example.en} highlight={i === current} />)}
    </View>
  );
}

const useStyles = () => StyleSheet.create({
  small: {fontSize: 14, lineHeight: 20},
  sectionTitle: {fontSize: 19, fontWeight: '700', color: useColor('on-surface')},
  line: {flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4, paddingHorizontal: 4, borderRadius: 12},
  lineHighlight: {backgroundColor: useColor('surface-at-4')},
  lineText: {flex: 1, gap: 2},
  linePt: {fontSize: 18, lineHeight: 26, fontWeight: '600', color: useColor('on-surface'), letterSpacing: 0.2},
  note: {fontSize: 14, lineHeight: 20, fontStyle: 'italic'},
  dot: {width: 10, height: 10, borderRadius: 5, backgroundColor: useColor('warning')},
  dotKnown: {backgroundColor: useColor('success')},
  row: {flexDirection: 'row', gap: 10, flexWrap: 'wrap', alignItems: 'center'},
  dialogueLine: {borderRadius: 12, padding: 6},
  dialogueCurrent: {backgroundColor: useColor('surface-at-4')},
  who: {fontSize: 13, fontWeight: '700', color: useColor('primary'), marginLeft: 56},
  yourTurn: {fontSize: 17, fontWeight: '800', color: useColor('success')},
  question: {fontSize: 18, fontWeight: '600', color: useColor('on-surface'), lineHeight: 26},
  option: {minHeight: 52, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 14, backgroundColor: useColor('surface-at-3')},
  optionText: {fontSize: 17, color: useColor('on-surface')},
  right: {backgroundColor: useColor('success-container')},
  wrong: {backgroundColor: useColor('error-container')},
  failed: {color: useColor('error')},
  score: {fontSize: 20, lineHeight: 28, fontWeight: '700', color: useColor('on-surface')},
  dots: {flexDirection: 'row', gap: 6, justifyContent: 'center'},
  progressDot: {width: 12, height: 12, borderRadius: 6, backgroundColor: useColor('surface-at-4')},
  progressDone: {backgroundColor: useColor('primary-container')},
  progressNow: {backgroundColor: useColor('primary'), transform: [{scale: 1.2}]},
  storyTitle: {fontSize: 20, fontWeight: '700', color: useColor('on-surface')},
  storyQuestion: {gap: 8, marginTop: 8},
  repeat: {gap: 6},
});
