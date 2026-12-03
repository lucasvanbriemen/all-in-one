import {Platform, Pressable, StyleSheet, Text, View} from 'react-native';
import React, {useState} from 'react';
import { ListItem } from '../email/ListItem';

import {useAppContext} from '../../context/AppContext';
import {api} from '../api';

export const ChannelListItem = React.memo(function ChannelListItem({channel}) {
  const {get, set} = useAppContext();

  function openChannel(channel) {
    set('messages.activeChannel', channel.id);
    set("messages.activeThread", null)
    channel.unread_count = 0;
  }

  function isSelected() {
    return get('messages.activeChannel') === channel.id;
  }

  return (
    <ListItem title={channel.display_name} subtitle={channel.last_message_preview} image_url={channel.avatar_url} onPress={() => openChannel(channel)} isSelected={isSelected()}
      badge={isSelected() ? 0 : channel.unread_count} />
  )
});
