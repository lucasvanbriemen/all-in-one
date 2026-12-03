import {ScrollView, StyleSheet, Text, View, useWindowDimensions} from 'react-native';

import {NotificationStack} from './Notification';
import {NowPlayingCard} from '../music/NowPlayingCard';
import {Stat} from './Stat';
import {Greeting} from './Greeting';
import {ReminderCard} from './ReminderCard';
import { useApi } from "../useApi";
import {useBottomInset, useCompactLayout} from '../useCompactLayout';
import { useColor } from '../theme';

// Below this width (but above the compact breakpoint) the side column gets a
// fixed width instead of a third of the page, so cards don't get squeezed.
const MEDIUM_WIDTH = 1200;

function sortServerData(data) {
  const IMPORTANCE_LEVELS = {
    high: 3,
    medium: 2,
    low: 1
  };

  const show_limit = 4

  let sortedData = data.slice().sort(
    (a, b) => (IMPORTANCE_LEVELS[b.importance_level] ?? 0) - (IMPORTANCE_LEVELS[a.importance_level] ?? 0)
  )

  return sortedData.slice(0, show_limit);
}

export function HomePage() {
  const compact = useCompactLayout();
  const {width} = useWindowDimensions();
  const medium = !compact && width < MEDIUM_WIDTH;
  const bottomInset = useBottomInset();
  const styles = createStyles();
  const serverData = useApi('/server_data').data;
  const notificationStacks = useApi('/notifications/stacks').data;

  const stats = Array.isArray(serverData) && serverData.length > 0 && (
    <View style={styles.statsContainer}>
      {sortServerData(serverData).map((data, index) => (
        <Stat key={index} value={data.value} label={data.label} attentionLevel={data.importance_level}/>
      ))}
    </View>
  );

  const notifications = Array.isArray(notificationStacks) && notificationStacks.length > 0
    ? notificationStacks.map(stack => <NotificationStack key={stack.source} stack={stack} />)
    : <Text style={styles.empty}>You're all caught up.</Text>;

  // Small screens: one scrolling column, so nothing ends up in a cramped nested scroll.
  if (compact) {
    return (
      <ScrollView style={styles.content} contentContainerStyle={[styles.compactContainer, {paddingBottom: bottomInset + 16}]}>
        {stats}
        <View style={styles.notificationsContainer}>
          <Text style={styles.sectionTitle}>Notifications</Text>
          {notifications}
        </View>
        <NowPlayingCard />
        <ReminderCard />
      </ScrollView>
    );
  }

  return (
    <View style={styles.content}>
      <Greeting />
      {stats}

      <View style={styles.mainContent}>
        <ScrollView style={styles.notifications} contentContainerStyle={styles.notificationsContainer}>
          <Text style={styles.sectionTitle}>Notifications</Text>
          {notifications}
        </ScrollView>

        <ScrollView style={[styles.sideColumn, medium && styles.sideColumnMedium]} contentContainerStyle={styles.sideColumnContainer}>
          <NowPlayingCard />
          <ReminderCard />
        </ScrollView>
      </View>
    </View>
  );
}

const createStyles = () => StyleSheet.create({
  content: {
    flex: 1,
    gap: 16,
  },
  compactContainer: {
    gap: 16,
    paddingTop: 12,
  },
  statsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  mainContent: {
    flex: 1,
    flexDirection: 'row',
    gap: 16,
  },
  notifications: {
    flex: 2,
    minWidth: 0,
  },
  notificationsContainer: {
    borderRadius: 16,
    padding: 16,
    backgroundColor: useColor("surface-at-1"),
    gap: 12,
  },
  sideColumn: {
    flex: 1,
    minWidth: 300,
    maxWidth: 440,
  },
  sideColumnMedium: {
    flex: 0,
    width: 320,
  },
  sideColumnContainer: {
    gap: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: useColor('on-surface'),
  },
  empty: {
    fontSize: 14,
    fontStyle: 'italic',
    color: useColor('on-surface-variant'),
  },
});
