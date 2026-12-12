import {Pressable, StyleSheet, Text, View} from 'react-native';

import {Icon} from '../icons';
import {api} from '../api';
import {format} from "../money/format";
import { useColor } from '../theme';

export function Reminder({reminder, onComplete}) {
  const styles = createStyles();

  async function complete() {
    await api.post(`/reminders/${reminder.id}`);
    onComplete(reminder);
  }

  return (
    <View style={styles.reminder}>
      <View style={styles.text}>
        <Text style={styles.title}>{reminder.title}</Text>
        {reminder.description ? <Text style={styles.body}>{reminder.description}</Text> : null}
        <Text style={styles.date}>{format.date(reminder.remind_at)}</Text>
      </View>

      <Pressable onPress={complete} hitSlop={8}>
        <Icon name="cross" size={24} color={styles.complete.color} />
      </Pressable>
    </View>
  );
}

const createStyles = () => StyleSheet.create({
  reminder: {
    padding: 12,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    backgroundColor: useColor('surface-at-2'),
  },
  text: {flex: 1},
  title: {
    fontSize: 14,
    fontWeight: 'bold',
    color: useColor('on-surface'),
  },
  body: {
    fontSize: 14,
    color: useColor('on-surface-variant'),
  },
  date: {
    fontSize: 12,
    marginTop: 4,
    color: useColor('outline'),
  },
  complete: {
    color: useColor('primary'),
  },
});
