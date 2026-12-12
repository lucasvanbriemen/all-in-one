import React, {useEffect, useMemo, useState} from 'react';
import { StyleSheet, Text, View} from 'react-native';

import { useCompactLayout } from '../useCompactLayout';
import {describeWeather} from '../seasonal/data';
import { useApi } from "../useApi";
import {greeting} from './greeting_generator';
import {useColor} from '../theme';

export function Greeting() {
  const styles = createStyles();
  const currentWeather = useApi('/weather').data;
  const date = new Date();
  const greetingText = greeting.generateGreeting({weather: describeWeather(currentWeather).kind});

  const isCompact = useCompactLayout();

  if (isCompact) {
    return null;
  }

  return (
    <View style={styles.content}>
      <Text style={styles.date}>{date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })} · {currentWeather?.feels_like} {currentWeather?.condition}</Text>
      <Text style={styles.greeting}>{greetingText}</Text>
    </View>
  );
}

const createStyles = () => StyleSheet.create({
  content: {
    gap: 8,
  },
  greeting: {
    fontSize: 32,
    fontWeight: 'bold',
    color: useColor('on-surface'),
  },
  date: {
    fontSize: 14,
    color: useColor('outline'),
  },
});
