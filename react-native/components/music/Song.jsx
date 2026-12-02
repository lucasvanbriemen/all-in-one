import {Image, Pressable, StyleSheet, Text, View} from 'react-native';

import {Icon} from '../icons';
import {api} from '../api';
import {useCompactLayout} from '../useCompactLayout';
import {useState} from 'react';
import { useColor } from '../theme';

export function Song({song, isEven, onClick, rightLabel = null, compact}) {
  const styles = createStyles();
  const [isLiked, setIsLiked] = useState(song.is_liked);

  const isCompact = useCompactLayout() || compact;

  function toggleLike() {
    setIsLiked(liked => !liked);

    api.post(`/music/${song.id}/toggle-liked`);
  }

  return (
    <View style={[styles.container, isCompact && styles.compact, isEven && styles.evenBackground]}>
      <Pressable style={styles.pressable} onPress={() => onClick()}>
        <Image source={{uri: song.image_url}} style={styles.image} />

        <View style={styles.textContainer}> 
          <Text style={styles.title}>{song.title}</Text>
          <Text style={styles.artist}>{song.artist}</Text>
        </View>
      </Pressable>

      {!rightLabel && (
        <Pressable style={[styles.likeButton, isLiked && styles.isLiked]} onPress={toggleLike}>
          <Icon name={isLiked ? "heart" : "heart-outline"} size={16} color={isLiked ? useColor('on-secondary-container') : useColor('on-surface')} />
        </Pressable>
      )}
      {rightLabel && (
        <View style={styles.rightLabelContainer}>
          <Text style={styles.rightLabel}>{rightLabel}</Text>
        </View>
      )}
    </View>
  );
}

const createStyles = colors => StyleSheet.create({
  compact: {
    width: '100%', 
    marginLeft: 0,
  },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    padding: 16,
    borderRadius: 16,
    width: '50%',
    marginLeft: '25%',
  },
  title: {
    fontSize: 16,
    color: useColor('on-surface'),
  },
  artist: {
    fontSize: 14,
    color: useColor('secondary'),
  },
  image: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  evenBackground: {
    backgroundColor: useColor('surface-at-2'),
  },
  textContainer: {
    flex: 1,
  },
  likeButton: {
    padding: 8,
    backgroundColor: useColor('surface-at-2'),
    borderRadius: 8,
  },
  isLiked: {
    backgroundColor: useColor('secondary-container'),
  },
  pressable: {
    flex: 1,
    gap: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  rightLabel: {
    fontSize: 14,
    color: useColor('secondary'),
  },
});
