import {Image, StyleSheet, Text, View} from 'react-native';
import React, {useEffect, useState} from 'react';

import {EmailBody} from './EmailBody';
import {api} from '../api';
import {useAppContext} from '../../context/AppContext';
import {useColor} from '../theme';

export function EmailContent() {
  const styles = createStyles();
  const [detail, setDetail] = useState(null);
  const { get } = useAppContext();
  const emailId = get('email.selectedEmailId');

  useEffect(() => {
    if (!emailId) return;

    api.get('/emails/' + emailId).then(data => {
      setDetail(data);
    })

    api.post('/emails/' + emailId + '/mark_as_read');
  }, [emailId]);

  if (!get('email.selectedEmailId')) {
    return (
      <View style={styles.placeholder}>
        <Text style={styles.placeholderText}>No email selected</Text>
      </View>
    );
  }

  return (
    <View style={styles.content}>
      <View style={styles.header}>
        <Image source={{uri: detail?.sender_image_url}} style={styles.senderImage} />
        <View style={styles.headerInfo}>
          <Text style={styles.subject}>{detail?.subject}</Text>
          {detail && (
            <>
              <View style={styles.meta}>
                <Text style={styles.metaText}>{detail.sender_name}</Text>
                <Text style={styles.metaSeparator}>·</Text>
                <Text style={styles.metaText}>{detail.sender_email}</Text>
                <Text style={styles.metaSeparator}>·</Text>
                <Text style={styles.metaText}>{detail.time_ago}</Text>
              </View>
              <Text style={styles.to}>to: {detail.to}</Text>
            </>
          )}
        </View>
      </View>

      {detail && <EmailBody detail={detail} />}
    </View>
  );
}

const createStyles = () => StyleSheet.create({
  content: {
    flex: 1,
    marginTop: 16,
    marginBottom: 16,
    gap: 16,
  },
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderText: {
    fontSize: 32,
    fontWeight: '500',
    opacity: 0.5,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 16,
    borderRadius: 16,
    backgroundColor: useColor('surface-at-2'),
  },
  senderImage: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 12,
  },
  headerInfo: {
    flex: 1,
  },
  subject: {
    fontSize: 20,
    fontWeight: '600',
    color: useColor('on-surface'),
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  metaText: {
    fontSize: 13,
    color: useColor('on-surface-variant'),
  },
  metaSeparator: {
    fontSize: 13,
    marginHorizontal: 6,
    color: useColor('on-surface-variant'),
  },
  to: {
    fontSize: 13,
    marginTop: 2,
    color: useColor('on-surface-variant'),
  },
});
