import {useCallback} from 'react';

import {feel} from './feel';
import {useAppContext} from '../../context/AppContext';

// Turns what the server says an action earned (Portuguese::Game#result) into celebrations: the points
// float up, and goals, levels, badges, freezes and finished lessons each get their own moment
// (Celebrations.jsx shows them one after the other, with confetti).
export function useRewards() {
  const {set} = useAppContext();
  return useCallback(rewards => {
    if (!rewards) return;
    if (rewards.summary) set('portuguese.game', rewards.summary);
    if (rewards.xp > 0) set('portuguese.xpPop', {amount: rewards.xp, at: Date.now()});

    const moments = [];
    if (rewards.lesson_done) moments.push({type: 'lesson', unit: rewards.lesson_done});
    if (rewards.goal_reached) moments.push({type: 'goal', streak: rewards.summary?.streak ?? 1});
    if (rewards.level_up) moments.push({type: 'level', level: rewards.level_up});
    if (rewards.freeze_earned) moments.push({type: 'freeze'});
    (rewards.badges ?? []).forEach(badge => moments.push({type: 'badge', badge}));

    if (moments.length) celebrate(set, moments);
    else if (rewards.steps?.length) feel('step');
  }, [set]);
}

export function useCelebrate() {
  const {set} = useAppContext();
  return useCallback(moments => celebrate(set, moments), [set]);
}

function celebrate(set, moments) {
  set('portuguese.celebrations', current => [...(current ?? []), ...moments.map((moment, i) => ({...moment, id: `${Date.now()}-${i}`}))]);
}
