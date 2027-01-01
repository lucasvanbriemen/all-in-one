import {useApi} from '../useApi';
import {ScrollView, StyleSheet} from 'react-native';
import {useBottomInset} from '../useCompactLayout';

import {ChannelListItem} from './ChannelListItem';
import {useChannel} from '../cable';

export function ChannelListing({type}) {
  const bottomInset = useBottomInset();
  const styles = createStyles();
  const {data, refresh} = useApi(`/channels?type=${type}`);
  const channels = data || [];

  useChannel('MessagesChannel', event => {
    if (event.platform === type) refresh();
  });

  return (
    <ScrollView contentContainerStyle={[styles.channelListing, {paddingBottom: bottomInset}]}>
      {channels.map(channel => (
        <ChannelListItem key={channel.id} channel={channel} />
      ))}
    </ScrollView>
  );
}

const createStyles = () => StyleSheet.create({
  channelListing: {
    flexGrow: 1,
  },
});
