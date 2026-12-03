import React, {useEffect, useState} from 'react';
import {ScrollView, StyleSheet, Text, View} from 'react-native';

import { ListItem } from './ListItem';
import {HiddenOrnament} from '../seasonal/Grinch';
import { RefreshControl } from 'react-native';
import {useApi} from '../useApi';
import {useAppContext} from '../../context/AppContext';
import {useBottomInset} from '../useCompactLayout';

export function EmailListing() {
  const { get, set } = useAppContext();
  const {data, refresh} = useApi(`/email/` + get('app.activeSidebarItem'));
  const emails = data?.emails || [];
  const styles = createStyles();
  const [emailRefreshing, setEmailRefreshing] = useState(false);
  const bottomInset = useBottomInset();

  function getEmails() {
    return refresh();
  }

  return (
    <View style={styles.content}>
      <ScrollView contentContainerStyle={{paddingBottom: bottomInset}} refreshControl={<RefreshControl refreshing={emailRefreshing} onRefresh={() => {setEmailRefreshing(true); getEmails().finally(() => setEmailRefreshing(false));}} />}>
        {emails.map((email, index) => (
          <React.Fragment key={email.id}>
            {emails[index - 1]?.date !== email.date && (
              <Text style={styles.title}>{email.date}</Text>
            )}

            <ListItem item={email} isSelected={get('email.selectedEmailId') == email.id} onPress={() => set('email.selectedEmailId', email.id)} />
          </React.Fragment>
        ))}
        <HiddenOrnament spot="email" style={{alignSelf: 'center', margin: 16}} />
      </ScrollView>
    </View>
  );
}

const createStyles = colors => StyleSheet.create({
  content: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: 'bold',
    marginTop: 32,
  },
});
