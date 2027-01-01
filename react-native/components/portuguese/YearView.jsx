import React from 'react';
import {ScrollView, StyleSheet, Text, View} from 'react-native';

import {Bar, Card, Heading, Loading, Muted} from './ui';
import {usePortuguese} from './data';
import {useBottomInset} from '../useCompactLayout';
import {useColor} from '../theme';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_MS = 86_400_000;

// Dates from the server are plain YYYY-MM-DD: build them as local dates, not UTC.
const localDate = text => {
  const [y, m, d] = text.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const key = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

// The year at a glance: a square per day (darker for more practice), per month the cards and minutes,
// and the lessons finished along the way.
export function YearView() {
  const styles = useStyles();
  const bottomInset = useBottomInset();
  const {data, error, reload} = usePortuguese('/portuguese/year');
  const levels = [useColor('surface-at-4'), 'rgb(176 206 179)', 'rgb(123 152 127)', 'rgb(72 99 77)', 'rgb(34 60 40)'];

  if (!data) return <Loading error={error} onRetry={reload} />;

  const byDate = Object.fromEntries(data.days.map(day => [day.date, day]));
  const level = day => {
    if (!day) return 0;
    const score = day.cards + day.minutes * 2 + day.done.length * 5;
    return score >= 80 ? 4 : score >= 45 ? 3 : score >= 15 ? 2 : 1;
  };

  // Weeks as columns, Monday at the top, like a wall calendar turned on its side.
  const jan1 = new Date(data.year, 0, 1);
  const start = new Date(jan1.getTime() - ((jan1.getDay() + 6) % 7) * DAY_MS);
  const weeks = [];
  for (let w = 0; w < 53; w++) {
    weeks.push(Array.from({length: 7}, (_, d) => {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d);
      return date.getFullYear() === data.year ? date : null;
    }));
  }

  const months = MONTHS.map((name, m) => {
    const days = data.days.filter(day => localDate(day.date).getMonth() === m);
    return {name, cards: days.reduce((sum, day) => sum + day.cards, 0), minutes: days.reduce((sum, day) => sum + day.minutes, 0), days: days.length};
  });
  const mostMinutes = Math.max(60, ...months.map(month => month.minutes));
  const totalMinutes = months.reduce((sum, month) => sum + month.minutes, 0);
  const today = key(new Date());

  return (
    <ScrollView contentContainerStyle={[styles.content, {paddingBottom: bottomInset + 24}]}>
      <Heading>{data.year}</Heading>

      <View style={styles.figures}>
        <Figure value={data.streak} label="days in a row" />
        <Figure value={data.days.length} label="days practised" />
        <Figure value={Math.round(totalMinutes / 60)} label="hours" />
        <Figure value={`${data.stats.phrases_known}`} label={`of ${data.stats.phrases_total} phrases known`} />
      </View>

      <Card>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.calendar}>
            {weeks.map((week, w) => (
              <View key={w} style={styles.week}>
                {week.map((date, d) => (
                  <View key={d} style={[styles.square, date ? {backgroundColor: levels[level(byDate[key(date)])]} : styles.empty, date && key(date) === today && styles.today]} />
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
        <Muted style={styles.small}>Each square is a day; darker is more practice. Today has a ring.</Muted>
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Lessons: {data.stats.units_done} of {data.stats.units_total}</Text>
        <Bar share={data.stats.units_done / data.stats.units_total} />
        <Muted style={styles.small}>Lesson 24 is the A1 checkpoint (beginner), lesson 45 is A2 (basic conversations).</Muted>
        {data.units_finished.map(unit => (
          <Muted key={unit.number} style={styles.small}>Lesson {unit.number} finished on {localDate(unit.date).toLocaleDateString('en-GB', {day: 'numeric', month: 'long'})}</Muted>
        ))}
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Minutes per month</Text>
        {months.map(month => (
          <View key={month.name} style={styles.monthRow}>
            <Text style={styles.monthName}>{month.name}</Text>
            <View style={styles.monthBar}><Bar share={month.minutes / mostMinutes} /></View>
            <Text style={styles.monthValue}>{month.minutes ? `${month.minutes} min` : ''}</Text>
          </View>
        ))}
      </Card>
    </ScrollView>
  );
}

function Figure({value, label}) {
  const styles = useStyles();
  return (
    <View style={styles.figure}>
      <Text style={styles.figureValue}>{value}</Text>
      <Muted style={styles.small}>{label}</Muted>
    </View>
  );
}

const useStyles = () => StyleSheet.create({
  content: {padding: 16, gap: 14, width: '100%', maxWidth: 860, alignSelf: 'center'},
  figures: {flexDirection: 'row', flexWrap: 'wrap', gap: 10},
  figure: {flexGrow: 1, flexBasis: 140, backgroundColor: useColor('surface-at-2'), borderRadius: 18, padding: 14, gap: 2},
  figureValue: {fontSize: 30, fontWeight: '700', color: useColor('on-surface')},
  small: {fontSize: 14, lineHeight: 20},
  calendar: {flexDirection: 'row', gap: 3},
  week: {gap: 3},
  square: {width: 12, height: 12, borderRadius: 3},
  empty: {backgroundColor: 'transparent'},
  today: {borderWidth: 2, borderColor: useColor('primary')},
  sectionTitle: {fontSize: 19, fontWeight: '700', color: useColor('on-surface')},
  monthRow: {flexDirection: 'row', alignItems: 'center', gap: 10},
  monthName: {width: 36, fontSize: 14, color: useColor('on-surface')},
  monthBar: {flex: 1},
  monthValue: {width: 70, fontSize: 14, textAlign: 'right', color: useColor('on-surface-variant')},
});
