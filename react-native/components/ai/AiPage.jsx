import {ScrollView, StyleSheet, Text, View, useWindowDimensions} from 'react-native';

import { useColor } from '../theme';

export function AiPage() {
  const styles = createStyles();

  return (
    <Text style={styles.empty}>AI Page Content</Text>
  );
}

const createStyles = () => StyleSheet.create({
  empty: {
    fontSize: 14,
    fontStyle: 'italic',
    color: useColor('on-surface-variant'),
  },
});
