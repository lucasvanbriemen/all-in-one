import {StyleSheet, Text, View} from 'react-native';
import {SidebarRow} from './SidebarRow';
import { useColor, colorWithTransparency } from "../theme";

export function SidebarApplication({item, app}) {
  const styles = createStyles();

  return (
    <View style={styles.appWrapper}>
      <Text style={styles.title} numberOfLines={1}>{getAppTitle(app)}</Text>
      {item.map(row => (
        <SidebarRow key={row.path} row={row} app={app} />
      ))}
    </View>
  );
}

function getAppTitle(app) {
  return app.charAt(0).toUpperCase() + app.slice(1);
}

const createStyles = () => StyleSheet.create({
  title: {
    fontSize: 16,
    fontWeight: 'bold',
    color: useColor('on-surface'),
  },
  appWrapper: {
    borderWidth: 1,
    borderColor: colorWithTransparency('surface-at-1', 0.25),
    padding: 16,
    borderRadius: 16,
    gap: 8,
    backgroundColor: colorWithTransparency('surface-at-1', 0.25)
  },
});
