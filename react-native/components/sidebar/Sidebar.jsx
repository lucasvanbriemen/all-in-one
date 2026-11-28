import {StyleSheet, View, Text, ScrollView} from 'react-native';

import {Icon} from '../icons';
import {Platform} from 'react-native';
import {SidebarApplication} from './SidebarApplication';
import {SidebarNowPlaying} from '../music/SidebarNowPlaying';
import {useApi} from '../useApi';
import { useColor } from "../theme";

function shouldBeVisible(allowedPlatforms) {
  const currentPlatform = Platform.OS.toLowerCase();

  const platforms = (allowedPlatforms || []).map(p => p.toLowerCase());
  return platforms.includes(currentPlatform);
}

export function Sidebar() {
  const {config = {}, allowed_platforms = {}} = useApi('/meta_data').data || {};
  const items = Object.entries(config).filter(([app]) =>
    shouldBeVisible(allowed_platforms[app])
  );

  const styles = createStyles();

  return (
    <View style={styles.sidebar}>
      <ScrollView contentContainerStyle={styles.sidebarApps}>
        <View style={styles.row}>
          <Icon name="logo" size={24} color={useColor("primary")} />
          <Text style={styles.name}>All in One</Text>
        </View>

        {items.map(([key, item]) => (
          <SidebarApplication key={key + item.app} item={item} app={key} />
        ))}
      </ScrollView>

      <SidebarNowPlaying />
    </View>
  );
}

const createStyles = () => StyleSheet.create({
  sidebarApps: {
    gap: 12,
    paddingBottom: 16,
  },
  sidebar: {
    flexDirection: 'column',
    gap: 8,
    width: 240,
    borderRadius: 16,
    overflow: 'hidden',
  },
  row: {
    paddingVertical: 8,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  name: {
    fontSize: 15,
    fontWeight: 600,
    color: useColor('on-surface'),
  },
  scrollView: {
    gap: 12,
    paddingBottom: 16,
  },
});
