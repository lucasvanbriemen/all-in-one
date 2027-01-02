import React, {useState} from 'react';
import {Pressable, ScrollView, StyleSheet, Switch, Text, View} from 'react-native';

import {Card, Heading, Loading, Muted} from './ui';
import {Flame, Tile} from './game';
import {Trick} from './Celebrations';
import {feel} from './feel';
import {post, useBump, usePortuguese} from './data';
import {speech} from './speech';
import {useBottomInset} from '../useCompactLayout';
import {useColor} from '../theme';

const GOALS = {casual: 'Casual', regular: 'Regular', serious: 'Serious', intense: 'Intense'};

// What you've earned: where you are on the trip through Portugal, the azulejo mural (a tile per lesson),
// badges, your party-trick collection, and the daily goal.
export function TrophiesView() {
  const styles = useStyles();
  const bottomInset = useBottomInset();
  const bump = useBump();
  const {data, error, reload} = usePortuguese('/portuguese/rewards');
  const [tile, setTile] = useState(null);
  const [effects, setEffects] = useState(speech.settings.effects !== false);

  if (!data) return <Loading error={error} onRetry={reload} />;
  const {game, trip, badges, tricks, tiles, goals} = data;
  const level = game.level;
  const earned = badges.filter(badge => badge.earned_at);

  const setGoal = async goal => {
    feel('tap');
    try { await post('/portuguese/goal', {goal}); bump(); } catch {}
  };

  return (
    <ScrollView contentContainerStyle={[styles.content, {paddingBottom: bottomInset + 32}]}>
      <Heading>Trophies</Heading>

      <Card style={styles.levelCard}>
        <Text style={styles.kicker}>Level {level.number} · {level.region}</Text>
        <Text style={styles.levelName}>🚋 {level.name}</Text>
        <Muted>{level.fact}</Muted>
        <View style={styles.track}><View style={[styles.fill, {width: `${Math.round(level.share * 100)}%`}]} /></View>
        <Muted style={styles.small}>{level.next ? `${level.xp} XP · ${level.to - level.xp} more to ${level.next}` : `${level.xp} XP · the whole trip done!`}</Muted>
      </Card>

      <View style={styles.statsRow}>
        <Card style={styles.statCard}><Flame streak={game.streak} /><Text style={styles.statNumber}>{game.streak}</Text><Muted style={styles.small}>days in a row</Muted></Card>
        <Card style={styles.statCard}><Text style={styles.statEmoji}>🥮</Text><Text style={styles.statNumber}>{game.freezes}/{game.max_freezes}</Text><Muted style={styles.small}>streak freezes</Muted></Card>
        <Card style={styles.statCard}><Text style={styles.statEmoji}>🏅</Text><Text style={styles.statNumber}>{earned.length}</Text><Muted style={styles.small}>badges</Muted></Card>
      </View>

      <Text style={styles.section}>Daily goal</Text>
      <View style={styles.goals}>
        {Object.entries(goals).map(([name, xp]) => (
          <Pressable key={name} onPress={() => setGoal(name)} style={[styles.goal, game.goal_name === name && styles.goalOn]}>
            <Text style={[styles.goalName, game.goal_name === name && styles.goalNameOn]}>{GOALS[name]}</Text>
            <Text style={[styles.goalXp, game.goal_name === name && styles.goalNameOn]}>{xp} XP</Text>
          </Pressable>
        ))}
      </View>
      <Muted style={styles.small}>Regular is about a warm-up and one step. Reaching it keeps your streak alive; every 7 days in a row earns a pastel de nata that saves a missed day.</Muted>

      <Text style={styles.section}>The mural</Text>
      <Muted style={styles.small}>Every finished lesson paints a tile. It gets glazed with a golden edge once most of its phrases have really stuck, and a ⭐ for a passed speaking task.</Muted>
      <View style={styles.mural}>
        {tiles.map(entry => (
          <Pressable key={entry.number} onPress={() => setTile(entry)}>
            <Tile {...entry} size={44} />
          </Pressable>
        ))}
      </View>
      {tile ? <Muted style={styles.centerText}>Lesson {tile.number}: {tile.title} · {tile.status === 'done' ? (tile.mastered ? 'glazed ✨' : `${Math.round(tile.known_share * 100)}% stuck, 80% glazes it`) : 'not painted yet'}</Muted> : null}

      <Text style={styles.section}>Party tricks · {tricks.length} of {data.tricks_total}</Text>
      <Muted style={styles.small}>Phrases that make Portuguese people laugh. They come out of chests: one in every lesson chest, sometimes one in the daily chest.</Muted>
      {tricks.length ? tricks.map(trick => <Trick key={trick.key} trick={trick} />) : <Card><Muted>🎩 No tricks yet. Reach today’s goal and open the chest!</Muted></Card>}

      <Text style={styles.section}>Badges</Text>
      <View style={styles.badges}>
        {badges.map(badge => (
          <View key={badge.key} style={[styles.badge, !badge.earned_at && styles.badgeLocked]}>
            <Text style={styles.badgeEmoji}>{badge.earned_at ? badge.emoji : '🔒'}</Text>
            <Text style={styles.badgeTitle} numberOfLines={1}>{badge.title}</Text>
            <Text style={styles.badgeText} numberOfLines={3}>{badge.text}</Text>
          </View>
        ))}
      </View>

      <Text style={styles.section}>The trip</Text>
      <View style={styles.trip}>
        {trip.map(stop => {
          const reached = stop.level <= level.number;
          const here = stop.level === level.number;
          return (
            <View key={stop.name} style={styles.stop}>
              <View style={[styles.stopDot, reached && styles.stopReached, here && styles.stopHere]}>
                <Text style={styles.stopNumber}>{here ? '🚋' : stop.level}</Text>
              </View>
              <View style={styles.stopText}>
                <Text style={[styles.stopName, !reached && styles.stopFuture]}>{stop.name} <Text style={styles.stopRegion}>· {stop.region}</Text></Text>
                <Muted style={styles.small}>{reached ? stop.fact : `Unlocks at ${stop.xp} XP`}</Muted>
              </View>
            </View>
          );
        })}
      </View>

      <Card style={styles.setting}>
        <View style={styles.settingText}>
          <Text style={styles.settingTitle}>Sounds and haptics</Text>
          <Muted style={styles.small}>Taps, pops and buzzes for right answers and rewards.</Muted>
        </View>
        <Switch value={effects} onValueChange={value => { setEffects(value); speech.setSettings({effects: value}); if (value) feel('right'); }} />
      </Card>
    </ScrollView>
  );
}

const useStyles = () => StyleSheet.create({
  content: {padding: 16, gap: 14, width: '100%', maxWidth: 760, alignSelf: 'center'},
  small: {fontSize: 14, lineHeight: 20},
  centerText: {textAlign: 'center'},
  kicker: {fontSize: 14, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase', color: useColor('primary')},
  section: {fontSize: 20, fontWeight: '800', color: useColor('on-surface'), marginTop: 10},
  levelCard: {backgroundColor: useColor('surface-at-3')},
  levelName: {fontSize: 30, fontWeight: '900', color: useColor('on-surface')},
  track: {height: 12, borderRadius: 6, backgroundColor: useColor('surface-at-5'), overflow: 'hidden'},
  fill: {height: 12, borderRadius: 6, backgroundColor: useColor('tertiary-container')},
  statsRow: {flexDirection: 'row', gap: 10},
  statCard: {flex: 1, alignItems: 'center', gap: 2, padding: 12},
  statEmoji: {fontSize: 30, lineHeight: 36},
  statNumber: {fontSize: 22, fontWeight: '900', color: useColor('on-surface')},
  goals: {flexDirection: 'row', gap: 8, flexWrap: 'wrap'},
  goal: {flexGrow: 1, minWidth: 70, alignItems: 'center', paddingVertical: 10, paddingHorizontal: 12, borderRadius: 16, backgroundColor: useColor('surface-at-2')},
  goalOn: {backgroundColor: useColor('primary-container')},
  goalName: {fontSize: 15, fontWeight: '800', color: useColor('on-surface')},
  goalXp: {fontSize: 13, color: useColor('on-surface-variant')},
  goalNameOn: {color: useColor('on-primary-container')},
  mural: {flexDirection: 'row', flexWrap: 'wrap', gap: 3, justifyContent: 'center'},
  badges: {flexDirection: 'row', flexWrap: 'wrap', gap: 10},
  badge: {width: 104, alignItems: 'center', gap: 4, padding: 10, borderRadius: 16, backgroundColor: useColor('surface-at-2')},
  badgeLocked: {opacity: 0.45},
  badgeEmoji: {fontSize: 34, lineHeight: 42},
  badgeTitle: {fontSize: 13, fontWeight: '800', textAlign: 'center', color: useColor('on-surface')},
  badgeText: {fontSize: 11, lineHeight: 15, textAlign: 'center', color: useColor('on-surface-variant')},
  trip: {gap: 4},
  stop: {flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 6},
  stopDot: {width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: useColor('surface-at-3')},
  stopReached: {backgroundColor: useColor('success-container')},
  stopHere: {backgroundColor: useColor('warning-container')},
  stopNumber: {fontSize: 14, fontWeight: '800', color: useColor('on-surface')},
  stopText: {flex: 1, gap: 2},
  stopName: {fontSize: 17, fontWeight: '800', color: useColor('on-surface')},
  stopFuture: {color: useColor('on-surface-variant')},
  stopRegion: {fontSize: 13, fontWeight: '500', color: useColor('on-surface-variant')},
  setting: {flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12},
  settingText: {flex: 1, gap: 2},
  settingTitle: {fontSize: 16, fontWeight: '700', color: useColor('on-surface')},
});
