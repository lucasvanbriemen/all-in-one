import {StyleSheet, View} from 'react-native';

import {Song} from './Song';
import {Stat} from '../home/Stat';
import {useApi} from '../useApi';
import {player} from './player';
import {useAppContext} from '../../context/AppContext';
import {useCompactLayout} from '../useCompactLayout';
import {format} from '../money/format';

export function Statistics() {
  const styles = createStyles();
  const isCompact = useCompactLayout();

  const {get, set} = useAppContext();

  const statistics = useApi('/music/stats').data || [];

  return (
    <View style={styles.content}>
      <View style={[styles.details, isCompact && styles.detailsCompact]}>
        <Stat label="Total plays" value={format.number(statistics?.total_plays ?? 0)} />
        <Stat label="Unique songs played" value={format.number(statistics?.different_plays ?? 0)} />
        <Stat label="Time played" value={statistics?.time_played ?? 0} />
      </View>

      {statistics?.top_songs?.map((song, index) => (
        <Song key={song.id} song={song} isEven={index % 2 === 0} onClick={() => player.play(song, set, get)} rightLabel={`${song.times_played} plays`} />
      ))}
    </View>
  );
}

const createStyles = () => StyleSheet.create({
  details: {
    flexDirection: 'row',
    gap: 16,
    marginVertical: 16,
  },
  detailsCompact: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    gap: 8,
  },
});
