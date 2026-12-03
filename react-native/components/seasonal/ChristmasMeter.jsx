import {Pressable, StyleSheet, Text} from 'react-native';
import {boostMode, cycleBoost, effectiveShare} from './christmasMusic';

import React from 'react';
import {phaseOf} from './season';
import {useAppContext} from '../../context/AppContext';
import {usePersisted} from './store';
import {useSeason} from './useSeason';
import {useColor} from '../theme';

const MODE_LABELS = {auto: '', more: ' · turned up', max: ' · all in', off: ' · off for today'};

/**
 * "Christmas level: 34%" under the Now Playing controls, from 1 November to
 * Boxing Day. Tap to turn it up, all the way, off, and back to automatic —
 * for today only. The day after Boxing Day it says goodbye.
 */
export function ChristmasMeter() {
  const styles = createStyles();
  const {date} = useSeason();
  const {get} = useAppContext();
  // Subscribing re-renders the meter when the boost changes.
  usePersisted('music.boost', null);

  const phase = phaseOf(date);
  const isDay27 = date.getMonth() === 11 && date.getDate() === 27;
  if (isDay27) {
    return <Text style={styles.over}>🎄 It's over. Go back to your life.</Text>;
  }
  if (phase !== 'pre' && phase !== 'advent' && phase !== 'christmas') return null;

  const mode = boostMode(date);
  const share = Math.round(effectiveShare(date, mode) * 100);
  const festiveNow = get('music.now-playing.christmas');

  return (
    <Pressable onPress={() => cycleBoost(date)} style={styles.meter} hitSlop={6}>
      <Text style={styles.label}>
        🎄 Christmas level {share}%{MODE_LABELS[mode]}
        {festiveNow ? '  ·  ♫ this one counts' : ''}
      </Text>
    </Pressable>
  );
}

const createStyles = () =>
  StyleSheet.create({
    meter: {
      paddingVertical: 6,
      paddingHorizontal: 12,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 100,
      backgroundColor: useColor('surface-at-2'),
    },
    label: {fontSize: 13, color: useColor('on-surface-variant')},
    over: {fontSize: 13, color: useColor('outline')},
  });
