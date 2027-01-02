import React, {useEffect, useRef, useState} from 'react';
import {Animated, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';

import {Button, Card, Heading, Loading, Muted, SpeakButton} from './ui';
import {Dialogue, Listening, RepeatAfterMe, Story} from './lesson';
import {Flashcards, buildQueue} from './Flashcards';
import {Flame, GoalRing} from './game';
import {api} from '../api';
import {feel} from './feel';
import {post, useBump, useGo} from './data';
import {speech} from './speech';
import {useAppContext} from '../../context/AppContext';
import {useCelebrate, useRewards} from './rewards';
import {useBottomInset} from '../useCompactLayout';
import {useColor} from '../theme';

export const STEP_EMOJI = {intro: '👋', phrases: '💬', grammar: '🧩', dialogue: '🎭', listening: '🎧', story: '📖', speaking: '🗣️'};

// Today's session, one thing after the other so there's never a choice to make:
//   1. warm-up: the cards that are due
//   2. the next step on the path (and the one after, if you want)
//   3. the finish: points, streak, and the chest once the goal is reached
export function SessionView({onExit, startWith = 'warmup'}) {
  const styles = useStyles();
  const bottomInset = useBottomInset();
  const bump = useBump();
  const {get, set} = useAppContext();
  const [plan, setPlan] = useState(null);
  const [stage, setStage] = useState(null); // 'warmup' | 'step' | 'finish'
  const [error, setError] = useState(null);
  const startXp = useRef(null);
  const stepsDone = useRef(0);

  const load = async () => {
    try {
      const fresh = await api.getOrThrow('/portuguese');
      if (startXp.current == null) startXp.current = fresh.game.today_xp;
      set('portuguese.game', fresh.game);
      setPlan(fresh);
      setError(null);
      return fresh;
    } catch {
      setError('Couldn’t reach the server.');
      return null;
    }
  };

  useEffect(() => {
    load().then(fresh => {
      if (!fresh) return;
      if (startWith === 'warmup' && fresh.reviews.length) setStage('warmup');
      else setStage(fresh.step && !fresh.waiting ? 'step' : 'finish');
    });
    return () => speech.stop();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const afterWarmup = async () => {
    const fresh = await load();
    if (fresh) setStage(fresh.step && !fresh.waiting ? 'step' : 'finish');
  };

  const afterStep = async () => {
    stepsDone.current += 1;
    bump();
    await load();
    setStage('finish');
  };

  const nextStep = async () => {
    const fresh = await load();
    if (fresh?.step && !fresh.waiting) setStage('step');
  };

  if (!plan || !stage) return <Loading error={error} onRetry={load} />;

  const game = get('portuguese.game') ?? plan.game;

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Pressable onPress={onExit} style={styles.close} accessibilityLabel="Close the session"><Text style={styles.closeText}>✕</Text></Pressable>
        <Text style={styles.stageName}>{stage === 'warmup' ? 'Warm-up' : stage === 'step' ? plan.step?.title : 'Today'}</Text>
        <GoalRing value={game.today_xp} goal={game.goal} size={40}>
          <Text style={styles.ringText}>{game.goal_met ? '✓' : game.today_xp}</Text>
        </GoalRing>
      </View>

      <ScrollView contentContainerStyle={[styles.content, {paddingBottom: bottomInset + 32}]} keyboardShouldPersistTaps="handled">
        {stage === 'warmup' ? <Warmup plan={plan} onDone={afterWarmup} /> : null}
        {stage === 'step' && plan.step ? <StepRunner key={plan.step.key} plan={plan} onDone={afterStep} onExit={onExit} /> : null}
        {stage === 'finish' ? <Finish plan={plan} game={game} earned={game.today_xp - (startXp.current ?? game.today_xp)} onNext={nextStep} onExit={onExit} /> : null}
      </ScrollView>
    </View>
  );
}

function Warmup({plan, onDone}) {
  const styles = useStyles();
  const [started, setStarted] = useState(false);
  const [queue] = useState(() => buildQueue(plan.reviews, []));
  if (!started) {
    return (
      <Intro emoji="🏃" title={`Warm-up: ${queue.length} card${queue.length === 1 ? '' : 's'}`}
        text="Phrases you learned before, right when you’re about to forget them. Listen, think, then look."
        button="Let’s go" onPress={() => setStarted(true)}>
        <Muted style={styles.center}>Then: {plan.step ? `${STEP_EMOJI[plan.step.kind]} ${plan.step.title}` : 'the finish'}</Muted>
      </Intro>
    );
  }
  return <Flashcards queue={queue} onFinish={onDone} />;
}

// A big friendly start screen for each part.
function Intro({emoji, title, text, button, onPress, children, busy}) {
  const styles = useStyles();
  const bounce = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(bounce, {toValue: 1, friction: 4, tension: 60, useNativeDriver: true}).start();
  }, [bounce]);
  return (
    <View style={styles.intro}>
      <Animated.Text style={[styles.introEmoji, {transform: [{scale: bounce}]}]}>{emoji}</Animated.Text>
      <Heading style={styles.center}>{title}</Heading>
      {text ? <Muted style={styles.center}>{text}</Muted> : null}
      {children}
      {button ? <Button title={button} onPress={onPress} busy={busy} style={styles.bigButton} /> : null}
    </View>
  );
}

// ---- Steps -----------------------------------------------------------------------------------

function StepRunner({plan, onDone, onExit}) {
  const step = plan.step;
  const [unit, setUnit] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.getOrThrow(`/portuguese/units/${step.unit}`).then(setUnit).catch(() => setError('Couldn’t load the lesson.'));
  }, [step.unit]);

  if (!unit) return <Loading error={error} />;
  const props = {plan, step, unit, onDone, onExit};
  switch (step.kind) {
    case 'intro': return <IntroStep {...props} />;
    case 'grammar': return <GrammarStep {...props} />;
    case 'phrases': return <PhrasesStep {...props} />;
    case 'dialogue': return <DialogueStep {...props} />;
    case 'listening': return <ListeningStep {...props} />;
    case 'story': return <StoryStep {...props} />;
    case 'speaking': return <SpeakingStep {...props} />;
    default: return null;
  }
}

// Ticks off a step that's done by hand, and celebrates.
function useComplete(step, onDone) {
  const handleRewards = useRewards();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const complete = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const result = await post(`/portuguese/steps/${step.key}/complete`);
      handleRewards(result.rewards);
      onDone();
    } catch {
      setFailed(true);
    }
    setBusy(false);
  };
  return {complete, busy, failed};
}

function IntroStep({step, unit, onDone}) {
  const styles = useStyles();
  const {complete, busy, failed} = useComplete(step, onDone);
  const [page, setPage] = useState(0);
  if (page === 0) {
    return (
      <Intro emoji="👋" title={`Lesson ${unit.number}: ${unit.title}`} text={unit.intro} button="Next: the sound" onPress={() => setPage(1)}>
        <Card style={styles.goal}><Text style={styles.goalText}>🎯 {unit.goal}</Text></Card>
      </Intro>
    );
  }
  return (
    <View style={styles.stack}>
      <Text style={styles.kicker}>Sound of the lesson</Text>
      <Heading>{unit.sound.title}</Heading>
      <Muted>{unit.sound.explain}</Muted>
      <Card><RepeatAfterMe examples={unit.sound.examples} /></Card>
      {failed ? <Muted style={styles.failed}>Couldn’t save. Try again.</Muted> : null}
      <Button title={`Done · +${step.xp} XP`} onPress={complete} busy={busy} style={styles.bigButton} />
    </View>
  );
}

function GrammarStep({step, unit, onDone}) {
  const styles = useStyles();
  const {complete, busy, failed} = useComplete(step, onDone);
  return (
    <View style={styles.stack}>
      <Text style={styles.kicker}>🧩 Grammar bite</Text>
      <Heading>{unit.grammar.title}</Heading>
      <Muted style={styles.explain}>{unit.grammar.explain}</Muted>
      <Card><RepeatAfterMe examples={unit.grammar.examples} /></Card>
      {failed ? <Muted style={styles.failed}>Couldn’t save. Try again.</Muted> : null}
      <Button title={`Got it · +${step.xp} XP`} onPress={complete} busy={busy} style={styles.bigButton} />
    </View>
  );
}

// New phrases as cards, then a quick "which one was it?" game with the ones just learned.
function PhrasesStep({plan, step, onDone}) {
  const [stage, setStage] = useState('intro');
  const [queue] = useState(() => buildQueue([], plan.new));
  if (!plan.new.length) return <Waiting plan={plan} onDone={onDone} />;
  if (stage === 'intro') {
    return (
      <Intro emoji="💬" title={`${plan.new.length} new phrase${plan.new.length === 1 ? '' : 's'}`}
        text="Listen first, then look. Say each one out loud a couple of times. Then a quick game to lock them in."
        button="Start" onPress={() => setStage('cards')}>
        <Muted>{step.count} of {step.size} in this step done</Muted>
      </Intro>
    );
  }
  if (stage === 'cards') return <Flashcards queue={queue} onFinish={() => (plan.new.length >= 3 ? setStage('quiz') : onDone())} />;
  return <Quiz cards={plan.new} onDone={onDone} />;
}

// Hear a phrase, pick what it means. Quick, no saving: just to lock in what you just learned.
function Quiz({cards, onDone}) {
  const styles = useStyles();
  const [rounds] = useState(() => shuffle(cards).slice(0, 5).map(card => ({
    card,
    options: shuffle([card, ...shuffle(cards.filter(other => other.key !== card.key)).slice(0, 2)]),
  })));
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState(null);
  const [right, setRight] = useState(0);
  const round = rounds[index];

  useEffect(() => {
    if (round) speech.say(round.card.pt).catch(() => {});
  }, [round]);

  if (!round) {
    return (
      <Intro emoji={right === rounds.length ? '🏆' : '👍'} title={`${right} of ${rounds.length} right`}
        text={right === rounds.length ? 'Perfeito! They’re in.' : 'They’ll come back tomorrow, that’s how they stick.'}
        button="Continue" onPress={onDone} />
    );
  }

  const pick = option => {
    if (picked) return;
    setPicked(option.key);
    if (option.key === round.card.key) { setRight(r => r + 1); feel('right'); } else feel('wrong');
    setTimeout(() => { setPicked(null); setIndex(i => i + 1); }, 1100);
  };

  return (
    <View style={styles.stack}>
      <Text style={styles.kicker}>⚡ Quick game · {index + 1} of {rounds.length}</Text>
      <View style={styles.centerRow}>
        <SpeakButton text={round.card.pt} size={76} />
        <SpeakButton text={round.card.pt} size={52} slow />
      </View>
      <Muted style={styles.center}>Which one did you hear?</Muted>
      {round.options.map(option => {
        const state = !picked ? null : option.key === round.card.key ? 'right' : option.key === picked ? 'wrong' : null;
        return (
          <Pressable key={option.key} onPress={() => pick(option)} style={[styles.option, state === 'right' && styles.right, state === 'wrong' && styles.wrong]}>
            <Text style={styles.optionText}>{option.en}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function DialogueStep({step, unit, onDone}) {
  const styles = useStyles();
  const {complete, busy, failed} = useComplete(step, onDone);
  const [listened, setListened] = useState(false);
  const [shadowed, setShadowed] = useState(false);
  return (
    <View style={styles.stack}>
      <Text style={styles.kicker}>🎭 Dialogue</Text>
      <Heading>{unit.dialogue.title}</Heading>
      <View style={styles.checklist}>
        <Text style={[styles.check, listened && styles.checkDone]}>{listened ? '✅' : '1️⃣'} Listen to it once</Text>
        <Text style={[styles.check, shadowed && styles.checkDone]}>{shadowed ? '✅' : '2️⃣'} Shadow it: say each line straight after the voice</Text>
      </View>
      <Card>
        <Dialogue bare dialogue={unit.dialogue} onDone={mode => {
          if (mode === 'listen') setListened(true);
          if (mode === 'shadow') { setShadowed(true); setListened(true); }
          feel('step');
        }} />
      </Card>
      {failed ? <Muted style={styles.failed}>Couldn’t save. Try again.</Muted> : null}
      <Button title={shadowed ? `Done · +${step.xp} XP` : 'Shadow it once to finish'} disabled={!shadowed} onPress={complete} busy={busy} style={styles.bigButton} />
    </View>
  );
}

function ListeningStep({step, unit, onDone}) {
  const styles = useStyles();
  const [passed, setPassed] = useState(false);
  return (
    <View style={styles.stack}>
      <Text style={styles.kicker}>🎧 Listening check</Text>
      <Heading>How much do you understand?</Heading>
      <Card><Listening bare unit={unit} onResult={result => setPassed(result.passed)} /></Card>
      {passed ? <Button title="Continue" onPress={onDone} style={styles.bigButton} /> : null}
    </View>
  );
}

function StoryStep({step, unit, onDone}) {
  const styles = useStyles();
  const {complete, busy, failed} = useComplete(step, onDone);
  const [heard, setHeard] = useState(false);
  return (
    <View style={styles.stack}>
      <Text style={styles.kicker}>📖 Story time</Text>
      <Muted>A short story made just for you, from phrases you know. Listen first; read along only if you need to.</Muted>
      <Card><Story bare unit={unit.number} onListened={() => { setHeard(true); feel('step'); }} /></Card>
      {failed ? <Muted style={styles.failed}>Couldn’t save. Try again.</Muted> : null}
      <Button title={heard ? `Done · +${step.xp} XP` : 'Listen to the story to finish'} disabled={!heard} onPress={complete} busy={busy} style={styles.bigButton} />
    </View>
  );
}

function SpeakingStep({step, unit, onDone, onExit}) {
  const styles = useStyles();
  const go = useGo();
  const handleRewards = useRewards();
  const [busy, setBusy] = useState(false);
  const skip = async () => {
    setBusy(true);
    try {
      handleRewards((await post(`/portuguese/steps/${step.key}/skip`)).rewards);
      onDone();
    } catch {
      setBusy(false);
    }
  };
  return (
    <Intro emoji="🗣️" title="Speaking task" text={unit.speaking.task}
      button={step.attempts ? 'Try the role-play again' : 'Start the role-play'}
      onPress={() => { onExit(); go('tutor', {tutor: {kind: 'task', unit: unit.number, fromPath: true}}); }}>
      <Muted style={styles.center}>The tutor plays {unit.speaking.tutor_role}. Say your answer out loud, then type it or use the keyboard’s microphone. Spelling never counts.</Muted>
      {step.attempts ? <Muted style={styles.center}>Tries so far: {step.attempts}</Muted> : null}
      {step.can_skip ? <Button title="Skip for now (no ⭐ for this lesson)" kind="secondary" onPress={skip} busy={busy} /> : null}
    </Intro>
  );
}

// The phrase step can't go on today.
function Waiting({plan, onDone}) {
  return plan.waiting === 'repair'
    ? <Intro emoji="🛠️" title="Repair day" text="Lots of cards slipped lately, so no new phrases until those are solid again. Doing your warm-up every day fixes it fast." button="OK" onPress={onDone} />
    : <Intro emoji="😴" title="New phrases are in for today" text="Your brain stores new phrases while you sleep. The next ones come tomorrow." button="OK" onPress={onDone} />;
}

// ---- The finish ------------------------------------------------------------------------------

function Finish({plan, game, earned, onNext, onExit}) {
  const styles = useStyles();
  const canGoOn = plan.step && !plan.waiting;
  return (
    <View style={styles.stack}>
      <View style={styles.intro}>
        <GoalRing value={game.today_xp} goal={game.goal} size={140}>
          <Text style={styles.finishXp}>{game.today_xp}</Text>
          <Text style={styles.finishGoal}>of {game.goal} XP</Text>
        </GoalRing>
        <Heading style={styles.center}>{game.goal_met ? 'Muito bem! Goal reached.' : earned > 0 ? `+${earned} XP this session` : 'Olá!'}</Heading>
        <View style={styles.centerRow}>
          <Flame streak={game.streak} />
          <Text style={styles.streakText}>{game.streak} day{game.streak === 1 ? '' : 's'} in a row</Text>
        </View>
        {!game.goal_met ? <Muted style={styles.center}>{game.goal - game.today_xp} XP more to reach today’s goal and keep the streak.</Muted> : null}
      </View>

      {game.chest ? <Chest chest={game.chest} /> : null}

      {canGoOn ? (
        <Card style={styles.next}>
          <Text style={styles.kicker}>Up next</Text>
          <Text style={styles.nextTitle}>{STEP_EMOJI[plan.step.kind]} {plan.step.title}</Text>
          <Button title={game.goal_met ? 'Keep going (bonus XP)' : 'Next step'} onPress={onNext} />
        </Card>
      ) : plan.waiting ? (
        <Muted style={styles.center}>{plan.waiting === 'repair' ? '🛠️ Repair day: no new phrases until the cards are solid again.' : '😴 The next phrases come tomorrow.'}</Muted>
      ) : null}
      <Button title="Done for today" kind="secondary" onPress={onExit} />
    </View>
  );
}

// The chest: it wobbles until you tap it, shakes, and bursts open.
export function Chest({chest}) {
  const styles = useStyles();
  const bump = useBump();
  const celebrate = useCelebrate();
  const handleRewards = useRewards();
  const wobble = useRef(new Animated.Value(0)).current;
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(wobble, {toValue: 1, duration: 120, useNativeDriver: true}),
      Animated.timing(wobble, {toValue: -1, duration: 120, useNativeDriver: true}),
      Animated.timing(wobble, {toValue: 0, duration: 120, useNativeDriver: true}),
      Animated.delay(1400),
    ]));
    loop.start();
    return () => loop.stop();
  }, [wobble]);

  const open = async () => {
    if (opening) return;
    setOpening(true);
    feel('chest');
    Animated.loop(Animated.sequence([
      Animated.timing(wobble, {toValue: 1, duration: 50, useNativeDriver: true}),
      Animated.timing(wobble, {toValue: -1, duration: 50, useNativeDriver: true}),
    ]), {iterations: 8}).start();
    try {
      const [result] = await Promise.all([post('/portuguese/chest'), speech.wait(800)]);
      celebrate([{type: 'prize', prize: result.prize}]);
      handleRewards(result.rewards);
      bump();
    } catch {
      setOpening(false);
    }
  };

  return (
    <Pressable onPress={open} accessibilityRole="button" accessibilityLabel="Open the chest">
      <Card style={styles.chest}>
        <Animated.Text style={[styles.chestEmoji, {transform: [{rotate: wobble.interpolate({inputRange: [-1, 1], outputRange: ['-12deg', '12deg']})}]}]}>🎁</Animated.Text>
        <View style={styles.chestText}>
          <Text style={styles.nextTitle}>{chest.kind === 'lesson' ? `Lesson ${chest.unit} chest` : 'Today’s chest'}</Text>
          <Muted>{opening ? 'Opening…' : 'Tap to open it!'}</Muted>
        </View>
      </Card>
    </Pressable>
  );
}

function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const useStyles = () => StyleSheet.create({
  root: {flex: 1},
  header: {flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, width: '100%', maxWidth: 680, alignSelf: 'center'},
  close: {width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: useColor('surface-at-2')},
  closeText: {fontSize: 18, fontWeight: '700', color: useColor('on-surface')},
  stageName: {flex: 1, fontSize: 18, fontWeight: '700', color: useColor('on-surface')},
  ringText: {fontSize: 12, fontWeight: '800', color: useColor('on-surface')},
  content: {padding: 16, gap: 16, width: '100%', maxWidth: 680, alignSelf: 'center'},
  stack: {gap: 14},
  intro: {alignItems: 'center', gap: 14, paddingVertical: 12},
  introEmoji: {fontSize: 80, lineHeight: 96},
  center: {textAlign: 'center'},
  centerRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14},
  bigButton: {alignSelf: 'stretch', minHeight: 56},
  kicker: {fontSize: 14, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase', color: useColor('primary')},
  explain: {fontSize: 18, lineHeight: 28},
  goal: {alignSelf: 'stretch', backgroundColor: useColor('surface-at-3')},
  goalText: {fontSize: 18, lineHeight: 26, fontWeight: '600', color: useColor('on-surface')},
  failed: {color: useColor('error'), textAlign: 'center'},
  option: {minHeight: 56, justifyContent: 'center', paddingHorizontal: 18, paddingVertical: 12, borderRadius: 16, backgroundColor: useColor('surface-at-3')},
  optionText: {fontSize: 18, color: useColor('on-surface')},
  right: {backgroundColor: useColor('success-container')},
  wrong: {backgroundColor: useColor('error-container')},
  checklist: {gap: 6},
  check: {fontSize: 17, lineHeight: 24, color: useColor('on-surface')},
  checkDone: {color: useColor('on-surface-variant')},
  finishXp: {fontSize: 38, fontWeight: '900', color: useColor('on-surface')},
  finishGoal: {fontSize: 14, color: useColor('on-surface-variant')},
  streakText: {fontSize: 20, fontWeight: '700', color: useColor('on-surface')},
  next: {gap: 10},
  nextTitle: {fontSize: 20, fontWeight: '700', color: useColor('on-surface')},
  chest: {flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: useColor('warning-container')},
  chestEmoji: {fontSize: 56, lineHeight: 68},
  chestText: {flex: 1, gap: 2},
});
