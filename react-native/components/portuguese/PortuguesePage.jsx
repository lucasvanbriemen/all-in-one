import React, {useEffect} from 'react';
import {AppState, StyleSheet, View} from 'react-native';

import {Celebrations} from './Celebrations';
import {PathView} from './PathView';
import {PracticeView} from './PracticeView';
import {TrophiesView} from './TrophiesView';
import {TutorView} from './TutorView';
import {UnitsView} from './UnitsView';
import {YearView} from './YearView';
import {post} from './data';
import {speech} from './speech';
import {useAppContext} from '../../context/AppContext';

const VIEWS = {
  today: PathView,
  rewards: TrophiesView,
  practice: PracticeView,
  units: UnitsView,
  tutor: TutorView,
  year: YearView,
};

// Learning European Portuguese: a course of 45 lessons as one path of small steps, at your own pace (the server's
// Portuguese::Progress decides what's due and how much is new), made into a game (Portuguese::Game): points,
// streaks, levels, chests and badges. Plus extra practice, the library of lessons, a Claude tutor and the year.
export function PortuguesePage() {
  const {get} = useAppContext();
  const View_ = VIEWS[get('app.activeSidebarItem')] ?? PathView;

  usePracticeMinutes();
  useEffect(() => () => speech.stop(), []);

  return (
    <View style={styles.root}>
      <View_ />
      <Celebrations />
    </View>
  );
}

// Counts the minutes this page is open with the app in front: every full minute goes to today's total.
function usePracticeMinutes() {
  useEffect(() => {
    let active = AppState.currentState === 'active';
    const sub = AppState.addEventListener('change', state => { active = state === 'active'; });
    const timer = setInterval(() => {
      if (active) post('/portuguese/today', {minutes: 1}).catch(() => {});
    }, 60_000);
    return () => { clearInterval(timer); sub.remove(); };
  }, []);
}

const styles = StyleSheet.create({
  root: {flex: 1},
});
