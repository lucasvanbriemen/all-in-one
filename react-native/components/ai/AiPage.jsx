import React, {useEffect, useRef} from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';

import {api} from '../api';
import {Message} from '../messages/Message';
import {MessageInput} from '../messages/MessageInput';
import {useAppContext} from '../../context/AppContext';
import {useBottomInset, useKeyboardHeight} from '../useCompactLayout';
import {useColor} from '../theme';

// What a tool call looks like in the chat, so you can see what Claude did.
const TOOL_LABELS = {
  get_home: 'Looked at the house',
  set_light: 'Changed a light',
  set_room: 'Changed a room',
  set_all_lights: 'Changed all lights',
  apply_scene: 'Applied a scene',
  set_heating: 'Changed the heating',
  get_weather: 'Checked the weather',
  list_emails: 'Looked at email',
  read_email: 'Read an email',
  list_chats: 'Looked at chats',
  read_chat: 'Read a chat',
};

const newConversation = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

// An AI message in the shape the messages' <Message> bubble expects.
const bubble = (text, fromMe, extra = {}) => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  body: text,
  from_me: fromMe,
  created_at: new Date().toISOString(),
  ...extra,
});

// A chat with Claude, which runs as Claude Code in the background (ai-connector) and can use the app's tools.
// The bubbles and the input are the messages page's own. The conversation lives in the app store,
// so it survives switching pages.
export function AiPage() {
  const styles = createStyles();
  const {get, set} = useAppContext();
  const bottomInset = useBottomInset();
  const keyboardHeight = useKeyboardHeight();
  const scrollRef = useRef(null);

  const conversation = get('ai.conversation');
  const messages = get('ai.messages') ?? [];
  const thinking = get('ai.thinking') ?? false;

  useEffect(() => {
    if (!conversation) set('ai.conversation', newConversation());
  }, [conversation, set]);

  const send = async message => {
    if (!message.trim() || thinking || !conversation) return;

    set('ai.messages', current => [...(current ?? []), bubble(message, true)]);
    set('ai.thinking', true);

    let reply;
    try {
      const response = await api.post('/ai/chat', {conversation, message});
      reply = response?.reply != null
        ? bubble(response.reply, false, {tools: response.tools ?? []})
        : bubble(response?.error ?? 'Something went wrong.', false, {failed: true});
    } catch {
      reply = bubble('Couldn’t reach the server.', false, {failed: true});
    }
    // Only add it if this is still the same conversation (not reset while waiting).
    if (get('ai.conversation') === conversation) set('ai.messages', current => [...(current ?? []), reply]);
    set('ai.thinking', false);
  };

  const reset = () => {
    if (conversation) api.post('/ai/reset', {conversation});
    set('ai.conversation', newConversation());
    set('ai.messages', []);
    set('ai.thinking', false);
  };

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.title}>Claude</Text>
        {messages.length > 0 ? (
          <Pressable onPress={reset} accessibilityRole="button" style={({pressed}) => [styles.pill, pressed && styles.pressed]}>
            <Text style={styles.pillText}>New chat</Text>
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({animated: true})}>
        {messages.length === 0 ? (
          <Text style={styles.empty}>
            Ask about the house, the weather, your email or your chats, or tell it what to do, like “dim the bedroom to 30%”.
          </Text>
        ) : null}

        {messages.map(message => (
          <View key={message.id} style={message.from_me && styles.mine}>
            {message.tools?.length ? (
              <Text style={styles.tools}>{[...new Set(message.tools)].map(tool => TOOL_LABELS[tool] ?? tool).join(' · ')}</Text>
            ) : null}
            <Message message={message} interactive={false} />
            {message.failed ? <Text style={styles.failed}>Didn’t work</Text> : null}
          </View>
        ))}

        {thinking ? <Text style={styles.thinking}>Thinking…</Text> : null}
      </ScrollView>

      <View style={[styles.input, {marginBottom: keyboardHeight > 0 ? keyboardHeight + 8 : bottomInset}]}>
        <MessageInput onSend={text => { send(text); }} disabled={thinking} placeholder="Message Claude" />
      </View>
    </View>
  );
}

const createStyles = () => StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },
  title: {
    color: useColor('on-surface'),
    fontSize: 28,
    fontWeight: '700',
  },
  pill: {
    paddingHorizontal: 14,
    height: 34,
    justifyContent: 'center',
    borderRadius: 17,
    backgroundColor: useColor('surface-at-2'),
  },
  pillText: {
    color: useColor('on-surface'),
    fontSize: 14,
    fontWeight: '600',
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 12,
    paddingBottom: 8,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
  },
  mine: {
    alignItems: 'flex-end',
  },
  empty: {
    color: useColor('on-surface-variant'),
    fontSize: 15,
    textAlign: 'center',
    marginTop: 40,
    paddingHorizontal: 24,
  },
  tools: {
    marginTop: 12,
    marginLeft: 4,
    marginBottom: -8,
    color: useColor('outline'),
    fontSize: 12,
    fontWeight: '600',
  },
  failed: {
    marginTop: 4,
    marginLeft: 4,
    color: useColor('error'),
    fontSize: 12,
    fontWeight: '600',
  },
  thinking: {
    marginTop: 12,
    marginLeft: 4,
    color: useColor('outline'),
    fontSize: 14,
    fontStyle: 'italic',
  },
  input: {
    paddingHorizontal: 12,
    paddingTop: 4,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
