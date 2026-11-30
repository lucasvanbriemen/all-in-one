import {Image, Pressable, StyleSheet, Text, View} from 'react-native';

import {Icon} from '../icons';
import {player} from './player';
import {useAppContext} from '../../context/AppContext';
import { useColor, colorWithTransparency } from "../theme"

export function SidebarNowPlaying() {
  const styles = createStyles();
  const {get, set} = useAppContext();
  const iconColor = useColor('on-surface');

  const title = get('music.now-playing.title');
  if (!title) {
    return null;
  }

  const playing = get('music.now-playing.is-playing');
  const image = get('music.now-playing.image_url');

  return (
    <View style={styles.card}>
      <Image source={{uri: image}} style={styles.artwork} />
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={1}>{title}</Text>
        <Text style={styles.artist} numberOfLines={1}>{get('music.now-playing.artist') ?? 'Unknown artist'}</Text>
      </View>

      <Pressable
        onPress={() => (playing ? player.pause() : player.resume())}
        accessibilityLabel={playing ? 'Pause' : 'Play'}
        style={({pressed}) => [styles.control, pressed && styles.controlPressed]}>
        <Icon name={playing ? 'pause' : 'play'} size={18} color={iconColor} />
      </Pressable>

      <Pressable
        onPress={() => player.next(set, get)}
        accessibilityLabel="Next"
        style={({pressed}) => [styles.control, pressed && styles.controlPressed]}>
        <Icon name="next" size={18} color={iconColor} />
      </Pressable>
    </View>
  );
}

const createStyles = () => StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 8,
    marginBottom: 12,
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: colorWithTransparency('surface', 0.5)
  },
  info: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  artwork: {
    width: 36,
    height: 36,
    borderRadius: 6,
  },
  text: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 13,
    fontWeight: '600',
  },
  artist: {
    fontSize: 11,
  },
  control: {
    width: 30,
    height: 30,
    borderRadius: 100,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
