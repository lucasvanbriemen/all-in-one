import {BASE_URL, api} from '../api';
import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import React, {useEffect, useRef, useState} from 'react';
import {useBottomInset, useCompactLayout, useKeyboardHeight} from '../useCompactLayout';
import {Icon} from '../icons';
import {NavigationBlur} from '../sidebar/NavigationBlur';

import {Message} from './Message';
import {MessageInput} from './MessageInput';
import {Avatar} from './Avatar';
import {useAppContext} from '../../context/AppContext';
import {useChannel} from '../cable';
import {useColor} from '../theme';

// Newest page per channel/thread and channel details, kept across mounts so
// reopening a chat shows it immediately while the fresh copy loads.
const chatCache = new Map();
const channelCache = new Map();
const chatKey = (get, isThread, channel) => (isThread ? `${channel}/thread/${get("messages.activeThread")}` : channel);

const PAGE_SIZE = 50;
// Messages from the same sender this close together read as one burst.
const GROUP_WINDOW = 5 * 60 * 1000;

const senderOf = message => (message.from_me ? 'me' : message.contact?.id ?? message.contact?.display_name ?? null);
const dayOf = value => new Date(value).toDateString();

function dayLabel(value) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  const sameYear = date.getFullYear() === today.getFullYear();
  return date.toLocaleDateString(undefined, {weekday: 'long', day: 'numeric', month: 'long', ...(sameYear ? {} : {year: 'numeric'})});
}

export function ActiveChannel({isThread = false}) {
  const styles = createStyles();
  const iconColor = useColor('on-surface');
  const mutedIconColor = useColor('outline');
  const {set, get} = useAppContext();
  const [messages, setMessages] = useState(() => chatCache.get(chatKey(get, isThread, get("messages.activeChannel") ?? "")) ?? []);
  const [channel, setChannel] = useState(() => channelCache.get(get("messages.activeChannel") ?? "") ?? {});
  const isCompact = useCompactLayout();
  const bottomInset = useBottomInset();
  const [hasMore, setHasMore] = useState(true);
  const keyboardHeight = useKeyboardHeight();
  const inputOffset = keyboardHeight > 0 ? keyboardHeight + 8 : bottomInset;

  // Keep the chat pinned to the newest message while the user is at the bottom
  // (opening a channel, new messages, images loading). Scrolling up releases it.
  const scrollRef = useRef(null);
  const stickToBottom = useRef(true);

  function handleScroll({nativeEvent}) {
    const {contentOffset, contentSize, layoutMeasurement} = nativeEvent;
    stickToBottom.current = contentOffset.y + layoutMeasurement.height >= contentSize.height - 40;
  }

  function handleContentSizeChange() {
    if (stickToBottom.current) scrollRef.current?.scrollToEnd({animated: false});
  }

  const storedChannel = get("messages.activeChannel") ?? "";
  const [activeChannel, setActiveChannel] = useState(storedChannel);

  // Only follow the store when the channel itself changes, not on every
  // unrelated update to the app state.
  useEffect(() => {
    setActiveChannel(storedChannel);
  }, [storedChannel]);

  const cacheKey = chatKey(get, isThread, activeChannel);

  function loadChats(messagePage = 1) {
    if (!activeChannel) return;
    if (messagePage === 1) {
      stickToBottom.current = true;
      // Show what we had last time straight away; the fetch below replaces it.
      setMessages(chatCache.get(cacheKey) ?? []);
      setChannel(channelCache.get(activeChannel) ?? {});
    }

    const messageRoute = isThread ? `/channels/${activeChannel}/messages/${get("messages.activeThread")}/replies` : `/channels/${activeChannel}/messages?page=${messagePage}`;

    api.get(messageRoute).then(response => {
      // Threads come back whole; channels page by PAGE_SIZE.
      setHasMore(!isThread && response.length >= PAGE_SIZE);

      if (messagePage === 1) {
        chatCache.set(cacheKey, response);
        setMessages(response);
        return;
      }

      // Older page goes on top; skip any that shifted into this page since the last load
      setMessages(current => {
        const loadedIds = new Set(current.map(message => message.id));
        return [...response.filter(message => !loadedIds.has(message.id)), ...current];
      });
    });

    if (messagePage === 1) {
      api.get(`/channels/${activeChannel}`).then(response => {
        channelCache.set(activeChannel, response);
        setChannel(response);
      });
    }
  }

  function restoreChannel() {
    api.post(`/channels/${encodeURIComponent(activeChannel)}/dismiss`, {dismissed: false})
      .then(() => setChannel(current => ({...current, dismissed: false})))
      .catch(error => console.warn(`restoring ${activeChannel} failed`, error));
  }

  function closeChannel() {
    setActiveChannel("");
    set("messages.activeChannel", "");
  }

  useEffect(() => loadChats(), [activeChannel]);

  // Something in the open chat changed: refetch the newest page (or the whole thread)
  // and swap it in, keeping any older pages already loaded above it.
  function refreshChat() {
    const messageRoute = isThread ? `/channels/${activeChannel}/messages/${get("messages.activeThread")}/replies` : `/channels/${activeChannel}/messages`;

    api.get(messageRoute).then(response => {
      setMessages(current => {
        if (isThread || response.length === 0) {
          chatCache.set(cacheKey, response);
          return response;
        }

        const oldest = Date.parse(response[0].created_at);
        return [...current.filter(message => Date.parse(message.created_at) < oldest), ...response];
      });
    });
  }

  useChannel('MessagesChannel', event => {
    if (activeChannel && event.channel_id === activeChannel) refreshChat();
  });

  if (!activeChannel) {
    return (
      <View style={styles.emptyState}>
        <Icon name={get("app.activeSidebarItem") === "slack" ? "slack" : "whatsapp"} size={40} color={mutedIconColor} />
        <Text style={styles.emptyTitle}>No conversation selected</Text>
        <Text style={styles.emptyText}>Pick a chat from the list to start reading.</Text>
      </View>
    );
  }

  const title = isThread ? `Thread in ${channel?.display_name ?? ''}` : channel?.display_name;

  return (
    <View style={styles.content}>
      {!isCompact && (
        <View style={styles.header}>
          <Avatar uri={channel?.avatar_url} name={channel?.display_name} size={36} />
          <Text style={styles.headerTitle} numberOfLines={1}>{title ?? ''}</Text>
          {isThread && (
            <Pressable onPress={() => set("messages.activeThread", null)} accessibilityLabel="Close thread" hitSlop={8}
              style={({hovered}) => [styles.headerButton, hovered && styles.headerButtonHover]}>
              <Icon name="cross" size={18} color={iconColor} />
            </Pressable>
          )}
        </View>
      )}

      {isCompact && (
        <View style={styles.channelDetails}>
          <Pressable onPress={() => (isThread ? set("messages.activeThread", null) : closeChannel())} style={styles.backButton}>
            {NavigationBlur != null && <NavigationBlur pointerEvents="none" style={StyleSheet.absoluteFill} />}
            <Icon name={"chevron-left"} size={16} color={iconColor} />
          </Pressable>

          <View style={styles.channelInfo}>
            {NavigationBlur != null && <NavigationBlur pointerEvents="none" style={StyleSheet.absoluteFill} />}
            <Avatar uri={channel?.avatar_url} name={channel?.display_name} size={45} style={styles.avatar} />
            <Text style={styles.channelInfo.name} numberOfLines={1}>{title}</Text>
          </View>
        </View>
      )}

      <ScrollView
        ref={scrollRef}
        style={styles.chatListing}
        contentContainerStyle={[styles.chatListingContent, isCompact && styles.chatListingContentCompact]}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        onContentSizeChange={handleContentSizeChange}
      >
        {hasMore && messages.length >= PAGE_SIZE && (
          <Pressable onPress={() => loadChats(Math.floor(messages.length / PAGE_SIZE) + 1)}
            style={({hovered, pressed}) => [styles.loadMore, (hovered || pressed) && styles.loadMoreHover]}>
            <Text style={styles.loadMoreText}>Load older messages</Text>
          </Pressable>
        )}

        {messages.map((message, index) => {
          const previous = messages[index - 1];
          const newDay = !previous || dayOf(previous.created_at) !== dayOf(message.created_at);
          const grouped = !newDay && !message.quoted_message
            && senderOf(previous) === senderOf(message) && senderOf(message) != null
            && Date.parse(message.created_at) - Date.parse(previous.created_at) < GROUP_WINDOW;

          return (
            <React.Fragment key={message.id}>
              {newDay && (
                <View style={styles.daySeparator}>
                  <Text style={styles.daySeparatorText}>{dayLabel(message.created_at)}</Text>
                </View>
              )}
              <Message message={message} showSender={!channel?.is_dm} grouped={grouped} />
            </React.Fragment>
          );
        })}
      </ScrollView>

      <View style={[styles.additionalContent, { marginBottom: inputOffset }]}>
        {channel?.dismissed && !isThread && (
          <View style={styles.dismissedBar}>
            <Text style={styles.dismissedText}>Hidden from your chat list</Text>
            <Pressable onPress={restoreChannel} hitSlop={8}>
              <Text style={styles.dismissedAction}>Show in list</Text>
            </Pressable>
          </View>
        )}
        <MessageInput threadId={isThread ? get("messages.activeThread") : null}
          platform={channel.channel_type ?? null} />
      </View>
    </View>
  );
}

const createStyles = () => StyleSheet.create({
  backButton: {
    padding: 8,
    overflow: 'hidden',
    borderRadius: 100,
    height: 53,
    width: 53,
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
  },
  channelInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 8,
    borderRadius: 100,
    overflow: 'hidden',
    flex: 1,

    name: {
      fontSize: 16,
      fontWeight: '600',
      color: useColor('on-surface'),
    }
  },
  chatListing: {
    flex: 1,
  },
  additionalContent: {
    marginBottom: 16,
  },
  dismissedBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
    backgroundColor: useColor('surface-at-1'),
  },
  dismissedText: {
    color: useColor('on-surface-variant'),
  },
  dismissedAction: {
    fontWeight: '600',
    color: useColor('primary'),
  },
  channelDetails: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    zIndex: 1,
  },
  avatar: {
    marginRight: 8,
  },
  content: {
    flexDirection: 'column',
    gap: 12,
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: useColor('surface-at-4'),
  },
  headerTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: '700',
    color: useColor('on-surface'),
  },
  headerButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerButtonHover: {
    backgroundColor: useColor('surface-at-3'),
  },
  chatListingContent: {
    paddingBottom: 8,
    paddingHorizontal: 4,
  },
  // Clears the floating back button/title on small screens.
  chatListingContentCompact: {
    paddingTop: 61,
  },
  daySeparator: {
    alignSelf: 'center',
    marginTop: 20,
    marginBottom: 4,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: useColor('surface-at-2'),
  },
  daySeparatorText: {
    fontSize: 12,
    fontWeight: '600',
    color: useColor('on-surface-variant'),
  },
  loadMore: {
    alignSelf: 'center',
    marginTop: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: useColor('surface-at-4'),
  },
  loadMoreHover: {
    backgroundColor: useColor('surface-at-2'),
  },
  loadMoreText: {
    fontSize: 13,
    fontWeight: '600',
    color: useColor('on-surface-variant'),
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 24,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: useColor('on-surface'),
  },
  emptyText: {
    fontSize: 14,
    color: useColor('on-surface-variant'),
    textAlign: 'center',
  },
});
