import React, {useEffect, useRef, useState} from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';

import {Bar, Button, Card, Heading, Loading, Muted, SpeakButton} from './ui';
import {post, useBump, useGo, usePortuguese} from './data';
import {speech} from './speech';
import {useBottomInset} from '../useCompactLayout';
import {useColor} from '../theme';

// Flashcards, sound first. A review: you hear the phrase, think what it means, then look.
// A phrase you've seen a few times sometimes comes the other way round: you see the English and
// say the Portuguese out loud before you check. A new phrase is introduced with both sides showing.
// "Forgot" brings a card back once more at the end of today's round.
const GRADES = [
  {grade: 1, title: 'Forgot', kind: 'danger'},
  {grade: 2, title: 'Hard', kind: 'warning'},
  {grade: 3, title: 'Got it', kind: 'primary'},
  {grade: 4, title: 'Easy', kind: 'success'},
];

// After a handful of answers a card can be asked the other way round: every other card, chosen by its key.
const speakable = card => card.reps >= 3 && [...card.key].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 2 === 0;

// New phrases are mixed in between reviews rather than all at the end.
function buildQueue(plan) {
  const reviews = plan.reviews.map(card => ({...card, mode: speakable(card) ? 'say' : 'listen'}));
  const fresh = plan.new.map(card => ({...card, mode: 'new'}));
  const queue = [];
  const every = fresh.length ? Math.max(2, Math.floor(reviews.length / fresh.length)) : Infinity;
  reviews.forEach((card, i) => {
    queue.push(card);
    if ((i + 1) % every === 0 && fresh.length) queue.push(fresh.shift());
  });
  return [...queue, ...fresh];
}

export function PracticeView() {
  const {data: plan, error, reload} = usePortuguese('/portuguese');
  const [queue, setQueue] = useState(null);

  // A round is built once from the plan it started with, so answering doesn't reshuffle it.
  useEffect(() => {
    if (plan && queue === null) setQueue(buildQueue(plan));
  }, [plan, queue]);

  if (!plan || !queue) return <Loading error={error} onRetry={reload} />;
  return <Round queue={queue} onMore={() => { setQueue(null); reload(); }} />;
}

function Round({queue: initial, onMore}) {
  const styles = useStyles();
  const bottomInset = useBottomInset();
  const bump = useBump();
  const go = useGo();
  const [queue, setQueue] = useState(initial);
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(false);
  const [tally, setTally] = useState({answered: 0, forgot: 0, fresh: 0});
  const [help, setHelp] = useState(null);
  const [failed, setFailed] = useState(null);
  const startedAt = useRef(Date.now());
  const retried = useRef(new Set());

  const card = queue[index];

  // Each card starts by speaking, unless it asks you to say it yourself first.
  useEffect(() => {
    setShown(card?.mode === 'new');
    setHelp(null);
    startedAt.current = Date.now();
    if (card && card.mode !== 'say') speech.say(card.pt).catch(() => {});
    return () => speech.stop();
  }, [card]);

  const reveal = () => {
    setShown(true);
    if (card.mode === 'say') speech.say(card.pt).catch(() => {});
  };

  const answer = async grade => {
    const seconds = Math.round((Date.now() - startedAt.current) / 1000);
    setFailed(null);
    try {
      await post(`/portuguese/cards/${card.key}/review`, {grade, seconds: Math.min(seconds, 300)});
    } catch {
      setFailed('Couldn’t save that answer. Check the connection and try again.');
      return;
    }
    setTally(t => ({answered: t.answered + 1, forgot: t.forgot + (grade === 1 ? 1 : 0), fresh: t.fresh + (card.mode === 'new' ? 1 : 0)}));
    if (grade === 1 && !retried.current.has(card.key)) {
      retried.current.add(card.key);
      setQueue(q => [...q, {...card, mode: 'listen', new: false, retry: true}]);
    }
    setIndex(i => i + 1);
  };

  const known = async () => {
    try {
      await post(`/portuguese/cards/${card.key}/known`);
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

  useEffect(() => {
    if (index >= queue.length && tally.answered > 0) bump();
  }, [index, queue.length, tally.answered, bump]);

  if (index >= queue.length) {
    return (
      <View style={[styles.center, {paddingBottom: bottomInset}]}>
        <Heading>{queue.length ? 'Round done!' : 'Nothing due right now'}</Heading>
        <Muted style={styles.centerText}>
          {queue.length ? `${tally.answered} answers, ${tally.fresh} new phrases${tally.forgot ? `, ${tally.forgot} to look at again soon` : ''}.` : 'Your cards are all scheduled for later. Lessons and the tutor are always open.'}
        </Muted>
        <View style={styles.row}>
          <Button title="Today" kind="secondary" onPress={() => go('today')} />
          <Button title="Check for more" onPress={onMore} />
        </View>
      </View>
    );
  }

  const prompt = card.mode === 'say' ? card.en : null;

  return (
    <ScrollView contentContainerStyle={[styles.content, {paddingBottom: bottomInset + 24}]}>
      <View style={styles.progress}>
        <Bar share={index / queue.length} />
        <Muted style={styles.small}>{index + 1} of {queue.length}{card.mode === 'new' ? ' · new phrase' : ''}{card.retry ? ' · once more' : ''}{card.leech ? ' · tricky one' : ''}</Muted>
      </View>

      <Card style={styles.card}>
        {card.mode === 'say' ? (
          <>
            <Muted>Say it in Portuguese, out loud:</Muted>
            <Text style={styles.english}>{prompt}</Text>
          </>
        ) : (
          <View style={styles.sounds}>
            <SpeakButton text={card.pt} size={72} label="Play again" />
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

      {help ? <Card><Muted>{help}</Muted></Card> : null}
      {failed ? <Muted style={styles.failed}>{failed}</Muted> : null}

      {!shown ? (
        <Button title={card.mode === 'say' ? 'Check' : 'Show'} onPress={reveal} />
      ) : card.mode === 'new' ? (
        <View style={styles.row}>
          <Button title="I know this already" kind="secondary" onPress={known} style={styles.grow} />
          <Button title="Got it" onPress={() => answer(3)} style={styles.grow} />
        </View>
      ) : (
        <View style={styles.grades}>
          {GRADES.map(g => <Button key={g.grade} title={g.title} kind={g.kind} onPress={() => answer(g.grade)} style={styles.grade} />)}
        </View>
      )}

      {shown && card.leech && !help ? (
        <Pressable onPress={getHelp}><Muted style={styles.link}>Keep forgetting this one? Ask the tutor for a memory trick</Muted></Pressable>
      ) : null}
    </ScrollView>
  );
}

const useStyles = () => StyleSheet.create({
  content: {padding: 16, gap: 16, width: '100%', maxWidth: 640, alignSelf: 'center'},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24},
  centerText: {textAlign: 'center'},
  progress: {gap: 6, paddingTop: 8},
  small: {fontSize: 14},
  card: {alignItems: 'center', paddingVertical: 32, gap: 20, minHeight: 280, justifyContent: 'center'},
  sounds: {flexDirection: 'row', alignItems: 'center', gap: 16},
  answer: {alignItems: 'center', gap: 10},
  portuguese: {fontSize: 30, lineHeight: 40, fontWeight: '700', textAlign: 'center', color: useColor('on-surface'), letterSpacing: 0.4},
  english: {fontSize: 20, lineHeight: 28, textAlign: 'center', color: useColor('on-surface-variant')},
  note: {textAlign: 'center', fontSize: 15},
  row: {flexDirection: 'row', gap: 10, flexWrap: 'wrap', justifyContent: 'center'},
  grow: {flexGrow: 1},
  grades: {flexDirection: 'row', gap: 8},
  grade: {flex: 1, paddingHorizontal: 6},
  failed: {color: useColor('error'), textAlign: 'center'},
  link: {textAlign: 'center', color: useColor('primary'), fontWeight: '600'},
});
