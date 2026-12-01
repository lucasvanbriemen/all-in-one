import {ScrollView, StyleSheet, View} from 'react-native';

import {NotificationStack} from './Notification';
import {NowPlayingCard} from '../music/NowPlayingCard';
import {OverviewCard} from '../money/OverviewCard';
import {Stat} from './Stat';
import {Greeting} from './Greeting';
import {ReminderCard} from './ReminderCard';
import { useApi } from "../useApi";
import {useCompactLayout} from '../useCompactLayout';
import { useColor } from '../theme';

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
  const styles = createStyles();
  const serverData = useApi('/server_data').data;
  const notificationStacks = useApi('/notifications/stacks').data;

  return (
    <View style={styles.content}>
      <Greeting />

      <View style={[styles.statsContainer, compact && styles.compact]}>
        {serverData && sortServerData(serverData).map((data, index) => (
          <Stat key={index} value={data.value} label={data.label} attentionLevel={data.importance_level}/>
        ))}
      </View>

      <View style={[styles.mainContent, compact && styles.compactMain]}>
        <ScrollView style={styles.notifications} contentContainerStyle={styles.notificationsContainer}>
          {Array.isArray(notificationStacks) && notificationStacks.map(stack => (
            <NotificationStack key={stack.source} stack={stack} />
          ))}
        </ScrollView>

        <ScrollView style={styles.itemRow} contentContainerStyle={styles.itemRowContainer}>
          <NowPlayingCard />
          <ReminderCard />
        </ScrollView>
      </View>
    </View>
  );
}

const createStyles = () => StyleSheet.create({
  notificationsContainer: {
    borderRadius: 16,
    padding: 16,
    backgroundColor: useColor("surface-at-1"),
    gap: 16
  },
  itemRow: {
    flex: 1,
  },
  itemRowContainer: {
    gap: 16,
  },
  content: {
    flex: 1,
    gap: 16,
  },
  statsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  greeting: {
    fontSize: 32,
    fontWeight: 'bold',
    marginTop: 16,
  },
  moneyColumn: {
    flex: 1,
    gap: 16,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  empty: {
    fontSize: 14,
  },
  mainContent: {
    flex: 1,
    flexDirection: 'row',
    gap: 16,
  },
  notifications: {
    flexGrow: 2,
    flexBasis: 0,
  },
});
