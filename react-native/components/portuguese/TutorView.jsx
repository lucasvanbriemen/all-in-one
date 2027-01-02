import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';

import {Button, Card, Heading, Muted, SpeakButton} from './ui';
import {post, useBump, useGo, usePortuguese} from './data';
import {useRewards} from './rewards';
import {speech, splitTutorReply} from './speech';
import {MessageInput} from '../messages/MessageInput';
import {useAppContext} from '../../context/AppContext';
import {useBottomInset, useKeyboardHeight} from '../useCompactLayout';
import {useColor} from '../theme';

// Talking with the Claude tutor: the lesson's speaking task as a role-play (which the tutor then judges),
// or a free chat at your level. The tutor's Portuguese is read out; its English and tips are shown under it.
// Type, or use the keyboard's microphone to speak your answer.
export function TutorView() {
  const styles = useStyles();
  const {get, set} = useAppContext();
  const bump = useBump();
  const go = useGo();
  const handleRewards = useRewards();
  const bottomInset = useBottomInset();
  const keyboardHeight = useKeyboardHeight();
  const scrollRef = useRef(null);
  const {data: plan} = usePortuguese('/portuguese');

  const chat = get('portuguese.chat'); // {conversation, kind, unit, messages, verdict}
  const request = get('portuguese.tutor'); // a start asked for from another tab
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [autoSpeak, setAutoSpeak] = useState(speech.settings.tutorSpeaks ?? true);

  const update = useCallback(changes => set('portuguese.chat', current => ({...(current ?? {}), ...changes})), [set]);
  const addMessage = useCallback(message => set('portuguese.chat', current => ({...current, messages: [...(current?.messages ?? []), message]})), [set]);

  const speak = useCallback(text => {
    const {portuguese} = splitTutorReply(text);
    if (portuguese) speech.say(portuguese).catch(() => {});
  }, []);

  const start = useCallback(async (kind, unit, fromPath = false) => {
    if (!unit) return;
    if (get('portuguese.chat')?.conversation) post('/portuguese/tutor/reset', {conversation: get('portuguese.chat').conversation}).catch(() => {});
    set('portuguese.chat', {kind, unit, fromPath, messages: [], conversation: null, verdict: null});
    setBusy(true);
    setError(null);
    try {
      const {conversation, reply} = await post('/portuguese/tutor/start', {kind, unit});
      update({conversation});
      addMessage({id: Date.now(), fromMe: false, text: reply});
      if (autoSpeak) speak(reply);
    } catch {
      setError('The tutor isn’t reachable right now. Try again in a moment.');
    }
    setBusy(false);
  }, [get, set, update, addMessage, autoSpeak, speak]);

  // Started from Today or a lesson.
  useEffect(() => {
    if (request?.at && request.at !== get('portuguese.tutorHandled')) {
      set('portuguese.tutorHandled', request.at);
      start(request.kind, request.unit, request.fromPath);
    }
  }, [request, get, set, start]);

  useEffect(() => () => speech.stop(), []);

  const send = async text => {
    if (!text.trim() || busy || !chat?.conversation) return;
    addMessage({id: Date.now(), fromMe: true, text});
    setBusy(true);
    setError(null);
    try {
      const {reply} = await post('/portuguese/tutor/say', {conversation: chat.conversation, message: text});
      addMessage({id: Date.now() + 1, fromMe: false, text: reply});
      if (autoSpeak) speak(reply);
    } catch {
      setError('That didn’t reach the tutor. Send it again?');
    }
    setBusy(false);
  };

  const judge = async () => {
    setBusy(true);
    setError(null);
    try {
      const verdict = await post('/portuguese/tutor/judge', {conversation: chat.conversation, unit: chat.unit});
      update({verdict});
      handleRewards(verdict.rewards);
      bump();
    } catch {
      setError('The tutor couldn’t check it just now. Try again.');
    }
    setBusy(false);
  };

  const toggleSpeak = () => {
    const next = !autoSpeak;
    setAutoSpeak(next);
    speech.setSettings({tutorSpeaks: next});
    if (!next) speech.stop();
  };

  const unit = plan?.unit;
  const messages = chat?.messages ?? [];
  const mine = messages.filter(m => m.fromMe).length;

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Heading style={styles.title}>Tutor</Heading>
        <View style={styles.headerButtons}>
          <Pressable onPress={toggleSpeak} style={styles.pill}><Text style={styles.pillText}>{autoSpeak ? 'Voice on' : 'Voice off'}</Text></Pressable>
          {chat?.conversation ? <Pressable onPress={() => set('portuguese.chat', null)} style={styles.pill}><Text style={styles.pillText}>New</Text></Pressable> : null}
        </View>
      </View>

      <ScrollView ref={scrollRef} style={styles.list} contentContainerStyle={styles.listContent}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({animated: true})}>
        {!chat ? (
          <View style={styles.start}>
            <Muted>Practise speaking. Answer out loud first, then type it or use the keyboard’s microphone. The tutor corrects you gently and never counts spelling.</Muted>
            {unit ? (
              <>
                <Card>
                  <Text style={styles.cardTitle}>Speaking task · lesson {unit.number}</Text>
                  <Muted>{unit.title}{unit.speaking_passed ? ' (passed; practise it again any time)' : ''}</Muted>
                  <Button title="Start the role-play" onPress={() => start('task', unit.number)} busy={busy} />
                </Card>
                <Card>
                  <Text style={styles.cardTitle}>Free chat</Text>
                  <Muted>Talk about your day, work or plans, at your level.</Muted>
                  <Button title="Start chatting" kind="secondary" onPress={() => start('chat', unit.number)} busy={busy} />
                </Card>
              </>
            ) : null}
          </View>
        ) : null}

        {chat ? <Muted style={styles.mode}>{chat.kind === 'task' ? `Speaking task, lesson ${chat.unit}` : 'Free chat'}</Muted> : null}

        {messages.map(message => <Bubble key={message.id} message={message} />)}
        {busy ? <Text style={styles.thinking}>The tutor is thinking…</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}

        {chat?.verdict ? (
          <Card style={chat.verdict.passed ? styles.passed : null}>
            <Text style={styles.cardTitle}>{chat.verdict.passed ? '🎭 Passed!' : 'Not quite yet'}</Text>
            <Muted>{chat.verdict.feedback}</Muted>
            {chat.verdict.missing?.length ? <Muted style={styles.small}>Still to do: {chat.verdict.missing.join(', ')}</Muted> : null}
            {chat.verdict.passed || chat.fromPath ? (
              <Button title={chat.verdict.passed ? 'Back to the path' : 'Back to the path (try again later)'} kind={chat.verdict.passed ? 'primary' : 'secondary'}
                onPress={() => { set('portuguese.chat', null); go('today'); }} />
            ) : null}
          </Card>
        ) : null}

        {chat?.kind === 'task' && mine >= 2 && !busy ? (
          <Button title="I’m done: check my task" kind="secondary" onPress={judge} style={styles.judge} />
        ) : null}
      </ScrollView>

      {chat?.conversation ? (
        <View style={[styles.input, {marginBottom: keyboardHeight > 0 ? keyboardHeight + 8 : bottomInset}]}>
          <MessageInput onSend={text => { send(text); }} disabled={busy} placeholder="Answer in Portuguese" />
        </View>
      ) : null}
    </View>
  );
}

function Bubble({message}) {
  const styles = useStyles();
  if (message.fromMe) {
    return <View style={[styles.bubble, styles.mine]}><Text style={styles.mineText}>{message.text}</Text></View>;
  }
  const {portuguese, english, tips} = splitTutorReply(message.text);
  return (
    <View style={[styles.bubble, styles.theirs]}>
      <View style={styles.bubbleRow}>
        <Text style={styles.portuguese}>{portuguese}</Text>
        {portuguese ? <SpeakButton text={portuguese} size={36} /> : null}
      </View>
      {english ? <Text style={styles.english}>{english}</Text> : null}
      {tips.map((tip, i) => <Text key={i} style={styles.tip}>Tip: {tip}</Text>)}
    </View>
  );
}

const useStyles = () => StyleSheet.create({
  root: {flex: 1},
  header: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8},
  title: {fontSize: 28},
  headerButtons: {flexDirection: 'row', gap: 8},
  pill: {paddingHorizontal: 14, height: 36, justifyContent: 'center', borderRadius: 18, backgroundColor: useColor('surface-at-2')},
  pillText: {color: useColor('on-surface'), fontSize: 14, fontWeight: '600'},
  list: {flex: 1},
  listContent: {paddingHorizontal: 12, paddingBottom: 12, gap: 10, width: '100%', maxWidth: 760, alignSelf: 'center'},
  start: {gap: 14, paddingTop: 8},
  cardTitle: {fontSize: 18, fontWeight: '700', color: useColor('on-surface')},
  mode: {textAlign: 'center', fontSize: 13},
  bubble: {borderRadius: 18, padding: 14, maxWidth: '88%', gap: 6},
  mine: {alignSelf: 'flex-end', backgroundColor: useColor('primary-container')},
  mineText: {fontSize: 17, lineHeight: 24, color: useColor('on-primary-container')},
  theirs: {alignSelf: 'flex-start', backgroundColor: useColor('surface-at-2')},
  bubbleRow: {flexDirection: 'row', alignItems: 'flex-start', gap: 10},
  portuguese: {flex: 1, fontSize: 18, lineHeight: 26, fontWeight: '600', color: useColor('on-surface'), letterSpacing: 0.2},
  english: {fontSize: 15, lineHeight: 22, color: useColor('on-surface-variant')},
  tip: {fontSize: 15, lineHeight: 22, color: useColor('tertiary')},
  thinking: {marginLeft: 4, color: useColor('outline'), fontSize: 14, fontStyle: 'italic'},
  error: {marginLeft: 4, color: useColor('error'), fontSize: 14, fontWeight: '600'},
  passed: {backgroundColor: useColor('success-container')},
  small: {fontSize: 14},
  judge: {alignSelf: 'center', marginTop: 4},
  input: {paddingHorizontal: 12, paddingTop: 4, width: '100%', maxWidth: 760, alignSelf: 'center'},
});
