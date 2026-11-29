import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';

import {Song} from './Song';
import { useApi } from '../useApi';
import {player} from './player';
import {useAppContext} from '../../context/AppContext';
import { useColor } from '../theme';
import {useBottomInset, useCompactLayout} from '../useCompactLayout';

export function LikedSongs({compact, limit}) {
  const styles = createStyles();
  const isCompact = useCompactLayout() || compact;
  const bottomInset = useBottomInset();

  const {set, get} = useAppContext();

  const likedSongs = useApi('/music').data || []

  return (
    <ScrollView style={styles.content} contentContainerStyle={{paddingBottom: bottomInset}}>
      <View style={[styles.details, isCompact && styles.detailsCompact]}>
        <Text style={styles.title}>Liked Songs</Text>
        <Text style={styles.subtitle}>{likedSongs.length} songs, {(likedSongs.reduce((total, song) => total + song.duration, 0) / 60).toFixed(0)} minutes</Text>
        <Pressable onPress={() => player.playPlaylist(likedSongs, set, null, get)} style={styles.playAllButton}>
          <Text style={styles.playAllButtonText}>Play All</Text>
        </Pressable>
      </View>

      {likedSongs.slice(0, limit).map((song, index) => (
        <Song key={song.id} song={song} isEven={index % 2 === 0} onClick={() => player.playPlaylist(likedSongs, set, index, get)} compact={isCompact} />
      ))}
    </ScrollView>
  );
}

const createStyles = colors => StyleSheet.create({
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: useColor('on-surface'),
  },
  subtitle: {
    fontSize: 16,
    marginVertical: 8,
    color: useColor('secondary'),
  },
  playAllButton: {
    padding: 12,
    borderRadius: 100,
    alignItems: 'center',
    marginTop: 16,
    backgroundColor: useColor('primary-container'),
 },
  playAllButtonText: {
    fontWeight: 'bold',
    color: useColor('on-primary-container'),
  },
  details: {
    marginVertical: 24,
    width: '50%',
    marginLeft: '25%',
  },
  detailsCompact: {
    width: '100%',
    marginLeft: '0%',
  }
});
