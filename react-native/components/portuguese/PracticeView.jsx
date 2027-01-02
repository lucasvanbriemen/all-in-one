import React, {useEffect, useState} from 'react';
import {ScrollView, StyleSheet, View} from 'react-native';

import {Button, Heading, Loading, Muted} from './ui';
import {Flashcards, buildQueue} from './Flashcards';
import {useBump, useGo, usePortuguese} from './data';
import {useBottomInset} from '../useCompactLayout';

// Extra practice outside the path: whatever cards are due, and the new phrases of the current phrase step.
export function PracticeView() {
  const {data: plan, error, reload} = usePortuguese('/portuguese');
  const [queue, setQueue] = useState(null);
  const [tally, setTally] = useState(null);
  const bump = useBump();
  const go = useGo();
  const styles = useStyles();
  const bottomInset = useBottomInset();

  // A round is built once from the plan it started with, so answering doesn't reshuffle it.
  useEffect(() => {
    if (plan && queue === null) setQueue(buildQueue(plan.reviews, plan.new));
  }, [plan, queue]);

  if (!plan || !queue) return <Loading error={error} onRetry={reload} />;

  if (tally || queue.length === 0) {
    return (
      <View style={[styles.center, {paddingBottom: bottomInset}]}>
        <Heading>{queue.length ? 'Round done! 🎉' : 'Nothing due right now'}</Heading>
        <Muted style={styles.centerText}>
          {queue.length ? `${tally.answered} answers${tally.best >= 5 ? `, best combo ${tally.best}` : ''}${tally.forgot ? `, ${tally.forgot} to look at again soon` : ''}.` : 'Your cards are all scheduled for later. The path, the library and the tutor are always open.'}
        </Muted>
        <View style={styles.row}>
          <Button title="Back to the path" kind="secondary" onPress={() => go('today')} />
          <Button title="Check for more" onPress={() => { setTally(null); setQueue(null); reload(); }} />
        </View>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={[styles.content, {paddingBottom: bottomInset + 24}]}>
      <Flashcards queue={queue} onFinish={result => { setTally(result); bump(); }} />
    </ScrollView>
  );
}

const useStyles = () => StyleSheet.create({
  content: {padding: 16, width: '100%', maxWidth: 640, alignSelf: 'center'},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24},
  centerText: {textAlign: 'center'},
  row: {flexDirection: 'row', gap: 10, flexWrap: 'wrap', justifyContent: 'center'},
});
