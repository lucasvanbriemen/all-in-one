import { StyleSheet, Text, View } from 'react-native';

import React from 'react';
import { useCompactLayout } from '../useCompactLayout';
import { useColor } from '../theme';

export function Stat({value, label, attentionLevel = "low"}) {
  const compact = useCompactLayout();
  const styles = createStyles();

  const attentionStyle = {
    low: styles.lowContainer,
    medium: styles.mediumContainer,
    high: styles.highContainer
  };

  return (
    <View style={[styles.content, compact && styles.compact, attentionStyle[attentionLevel]]}>
      <Text style={[styles.value, attentionStyle[attentionLevel]?.text ]} numberOfLines={1}>{value}</Text>
      <Text style={[styles.label, attentionStyle[attentionLevel]?.text ]}>{label}</Text>
    </View>
  );
}

const createStyles = () => StyleSheet.create({
  compact: { 
    flexGrow: 1,
    flexBasis: '45%',
  },
  mediumContainer: {
    borderWidth: 2,
    borderColor: useColor('warning'),
    backgroundColor: useColor('warning-container'),
    borderWidth: 2,

    text: {
      color: useColor('on-warning-container'),
    }
  },
  highContainer: {
    borderWidth: 3,
    borderColor: useColor('error'),
    backgroundColor: useColor('error-container'),

    text: {
      color: useColor('on-error-container'),
    }
  },
  content: {
    padding: 16,
    borderRadius: 24,
    flex: 1,
    backgroundColor: useColor('surface-at-1'),
    borderWidth: 1,
    borderColor: useColor('outline-variant'),
  },
  value: {
    fontSize: 24,
    fontWeight: 'bold',
    color: useColor('on-surface'),
  },
  label: {
    fontSize: 16,
    color: useColor('on-surface-variant'),
  },
});
