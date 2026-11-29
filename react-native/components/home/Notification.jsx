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

  const [expanded, setExpanded] = useState(false);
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
    <View style={[styles.notification, expanded && styles.notificationExpanded]}>
      <View style={styles.row}>
        <Pressable style={styles.text} onPress={openStack}>
          <View style={styles.titleRow}>
            <Text style={styles.title} numberOfLines={1}>{stack.title}</Text>
            {stack.count > 1 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{stack.count}</Text>
              </View>
            )}
          </View>
          {!expanded && stack.senders.length > 1 && (
            <Text style={styles.hint} numberOfLines={1}>{senderSummary(stack.senders)}</Text>
          )}
          <Preview preview={latest} stack={stack} expanded={expanded} styles={styles} />
        </Pressable>

        <Pressable onPress={dismiss} hitSlop={8}>
          <Icon name="cross" size={24} color={styles.accent.color} />
        </Pressable>
      </View>
    </View>
  );
}

// In a channel or group the card is titled with the chat, so each line names
// its sender; in a DM, or for an email, the title already says it.
function Preview({preview, stack, expanded, styles}) {
  const sender = preview.title && preview.title !== stack.title ? `${preview.title}: ` : '';
  return (
    <Text style={styles.body} numberOfLines={expanded ? undefined : 2}>
      {sender ? <Text style={styles.sender}>{sender}</Text> : null}
      {preview.body}
    </Text>
  );
}

function senderSummary(senders) {
  const shown = senders.slice(0, 2).join(', ');
  return senders.length > 2 ? `${shown} +${senders.length - 2}` : shown;
}

const createStyles = () => StyleSheet.create({
  notification: {
    padding: 16,
    borderRadius: 16,
    marginBottom: 8,
    backgroundColor: useColor("surface-at-2")
  },
  notificationExpanded: {
    borderWidth: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  text: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: 'bold',
  },
  badge: {
    minWidth: 22,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 11,
    alignItems: 'center',
  },
  badgeText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  sender: {
    fontWeight: '600',
  },
  body: {
    fontSize: 14,
  },
  accent: {
  },
  actions: {
    marginTop: 12,
    gap: 8,
  },
  hint: {
    fontSize: 13,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 8,
    padding: 8,
  },
});
