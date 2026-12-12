import {ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View} from 'react-native';
import React, {useEffect, useState} from 'react';

import {Icon} from '../icons';
import {api} from '../api';
import {openSource, push} from '../push';
import {useAppContext} from '../../context/AppContext';
import { useColor } from '../theme';

export function NotificationStack({stack}) {
  const styles = createStyles();
  const {set} = useAppContext();

  const [latest, ...earlier] = stack.previews;

  // Clears the stack without a read receipt; "Mark as read" sends one.
  async function dismiss() {
    await api.post('/notifications/mark_as_read', {source: stack.source});
    push.syncDelivered();
  }

  function openStack() {
    dismiss();
    openSource(set, stack.source);
  }

  return (
    <View style={styles.notification}>
      <Pressable style={styles.text} onPress={openStack}>
        <View style={styles.titleRow}>
          <Text style={styles.titleRow.title} numberOfLines={1}>{stack.title}</Text>
          {stack.count > 1 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{stack.count}</Text>
            </View>
          )}
        </View>

        <Description preview={latest} stack={stack} styles={styles} />
      </Pressable>

      <Pressable onPress={dismiss} hitSlop={8}>
        <Icon name="cross" size={24} color={useColor("on-surface-variant")} />
      </Pressable>
    </View>
  );
}

function Description({preview, stack, styles}) {
  const sender = preview.title && preview.title !== stack.title ? `${preview.title}: ` : '';
  return (
    <Text style={styles.body} numberOfLines={1}>
      {sender ? <Text style={styles.sender}>{sender}</Text> : null}
      {preview.body}
    </Text>
  );
}

const createStyles = () => StyleSheet.create({
  notification: {
    backgroundColor: useColor("surface-at-2"),
    padding: 16,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,

    title: {
      flexShrink: 1,
      color: useColor("on-surface"),
      fontSize: 16,
      fontWeight: "bold"
    }
  },
  text: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  badge: {
    backgroundColor: useColor("primary-container"),
    borderRadius: 8,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  badgeText: {
    color: useColor("on-primary-container"),
    fontSize: 12,
  },
  body: {
    color: useColor("on-surface-variant"),
    fontSize: 14,
  },
  sender: {
    fontWeight: "bold",
  },
});
