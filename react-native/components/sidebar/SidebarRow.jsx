import {Pressable, StyleSheet, Text} from 'react-native';
import {useAppContext} from '../../context/AppContext';
import { useColor, colorWithTransparency } from "../theme";

import {Icon} from '../icons';

function isSelected(row, get, app) {
  return get("app.activeSidebarItem") === row.path && get("app.activeApp") === app;
}

function onPress(row, set, app) {
  set('app.activeSidebarItem', row.path);
  set('app.activeApp', app);
}

export function SidebarRow({row, app}) {
  const styles = createStyles();
  const {get, set} = useAppContext();

  return (
    <Pressable onPress={() => onPress(row, set, app)} style={[styles.row, isSelected(row, get, app) && styles.selectedRow]}>
      <Icon name={row.path} size={16} color={isSelected(row, get, app) ? useColor('on-primary-container') : useColor('on-surface')} />
      <Text numberOfLines={1} style={[styles.label, isSelected(row, get, app) && styles.labelSelected]}>
        {row.name}
      </Text>
    </Pressable>
  );
}

const createStyles = () => StyleSheet.create({
  row: {
    padding: 16,
    borderRadius: 100,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colorWithTransparency('outline-variant', 0.75),
    backgroundColor: colorWithTransparency('surface-at-1', 0.25),
  },
  selectedRow: {
    borderColor: colorWithTransparency('primary', 0.5),
    borderWidth: 2,
    padding: 15, // Adjusted for border width change
    backgroundColor: colorWithTransparency('primary-container', 0.75),
  },
  label: {
    fontSize: 14,
    color: useColor('on-surface'),
  },
  labelSelected: {
    color: useColor('on-primary-container'),
    fontWeight: 'bold',
  },
});
