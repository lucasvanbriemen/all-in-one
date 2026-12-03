import {StyleSheet, View, useWindowDimensions} from 'react-native';

import {ActiveChannel} from './ActiveChannel';
import {ChannelListing} from './ChannelListing';
import {useCompactLayout} from '../useCompactLayout';
import {useAppContext} from '../../context/AppContext';
import {useColor} from '../theme';

export function MessagesPage() {
  const {get} = useAppContext();
  const sidebarItem = get("app.activeSidebarItem") ?? "whatsapp";
  const styles = createStyles();
  const compact = useCompactLayout();
  const {width} = useWindowDimensions();
  const thread = get("messages.activeThread");
  const activeChannel = get("messages.activeChannel");

  // A small screen has room for one pane: the list, the chat, or an open thread.
  if (compact) {
    if (!activeChannel) {
      return (
        <View style={styles.content}>
          <ChannelListing type={sidebarItem} />
        </View>
      );
    }

    return (
      <View style={styles.content}>
        <ActiveChannel key={thread ? 'thread' : 'chat'} isThread={!!thread} />
      </View>
    );
  }

  return (
    <View style={styles.content}>
      <View style={[styles.channelListing, width < 1200 && styles.channelListingNarrow]}>
        <ChannelListing type={sidebarItem} />
      </View>

      <View style={styles.divider} />

      <View style={styles.activeChannel}>
        <ActiveChannel />
      </View>

      {thread && activeChannel && (
        <>
          <View style={styles.divider} />
          <View style={[styles.activeChannel, styles.activeChannelThread]}>
            <ActiveChannel isThread={true} />
          </View>
        </>
      )}
    </View>
  );
}

const createStyles = () => StyleSheet.create({
  content: {
    flex: 1,
    flexDirection: 'row',
    gap: 16,
  },
  channelListing: {
    width: 340,
  },
  channelListingNarrow: {
    width: 280,
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    backgroundColor: useColor('surface-at-4'),
  },
  activeChannel: {
    flex: 1,
    minWidth: 0,
  },
  activeChannelThread: {
    maxWidth: 460,
  },
});
