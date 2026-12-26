import React, {useId, useState} from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import Svg, {Defs, LinearGradient, RadialGradient, Rect, Stop} from 'react-native-svg';

import {ClimatePage} from './ClimatePage';
import {RoomView} from './RoomView';
import {Switch} from './Switch';
import {hexToHsv, lightHex, svgId} from './color';
import {isLight, useLights} from './useLights';
import {useAppContext} from '../../context/AppContext';
import {useBottomInset, useCompactLayout} from '../useCompactLayout';
import {useColor} from '../theme';

export function LightsPage() {
  const {get} = useAppContext();
  const lights = useLights();

  if (get('app.activeSidebarItem') === 'climate') return <ClimatePage lights={lights} />;
  return <LightsOverview lights={lights} />;
}

function LightsOverview({lights}) {
  const styles = createStyles();
  const {set} = useAppContext();
  const bottomInset = useBottomInset();
  const [openSlug, setOpenSlug] = useState(null);
  const {rooms, scenes, climate, atHome, guests, activeScene} = lights;

  const openRoom = rooms.find(room => room.slug === openSlug);
  if (openRoom) return <RoomView room={openRoom} lights={lights} onBack={() => setOpenSlug(null)} />;

  const onCount = lights.lights.filter(device => device.state.on).length;
  const anyOn = onCount > 0;

  return (
    <ScrollView contentContainerStyle={[styles.content, {paddingBottom: bottomInset + 24}]}>
      <View style={styles.inner}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.title}>Lights</Text>
            <Text style={styles.subtitle}>
              {lights.lights.length === 0 ? (lights.loaded ? 'No lights yet' : ' ') : anyOn ? `${onCount} of ${lights.lights.length} on` : 'All off'}
            </Text>
          </View>
          {lights.lights.length > 0 ? (
            <Pressable onPress={() => lights.setAll(!anyOn)} style={({pressed}) => [styles.pill, pressed && styles.pressed]}>
              <Text style={styles.pillText}>{anyOn ? 'All off' : 'All on'}</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.chips}>
          <View style={styles.chip}>
            <View style={[styles.chipDot, {backgroundColor: atHome ? styles.home.color : styles.away.color}]} />
            <Text style={styles.chipText}>{atHome ? 'Home' : 'Away'}</Text>
          </View>
          <Pressable
            onPress={() => lights.setGuests(!guests)}
            accessibilityRole="switch"
            accessibilityState={{checked: guests}}
            accessibilityLabel="Guests"
            style={({pressed}) => [styles.chip, guests && styles.chipActive, pressed && styles.pressed]}>
            <Text style={[styles.chipText, guests && styles.chipTextActive]}>{guests ? 'Guests over' : 'Guests'}</Text>
          </Pressable>
          {climate ? (
            <Pressable onPress={() => set('app.activeSidebarItem', 'climate')} style={({pressed}) => [styles.chip, pressed && styles.pressed]}>
              <Text style={styles.chipText}>{climateSummary(climate)}</Text>
            </Pressable>
          ) : null}
        </View>

        {scenes.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Scenes</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scenes}>
              {scenes.map(scene => (
                <SceneTile key={scene.name} scene={scene} rooms={rooms} active={activeScene === scene.name} onPress={() => lights.applyScene(scene)} />
              ))}
            </ScrollView>
          </View>
        ) : null}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Rooms</Text>
          <View style={styles.rooms}>
            {rooms.map(room => (
              <RoomTile key={room.slug} room={room} onOpen={() => setOpenSlug(room.slug)} onToggle={on => lights.setRoom(room, on)} />
            ))}
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

export function climateSummary(climate) {
  const temperature = climate.temperature != null ? `${climate.temperature.toFixed(1)}°` : '–';
  if (climate.mode === 'off') return `${temperature} · heating off`;
  if (climate.temperature != null && climate.temperature < climate.setpoint) return `${temperature} · heating to ${climate.setpoint.toFixed(1)}°`;
  return `${temperature} · ${climate.setpoint?.toFixed(1)}°`;
}

function RoomTile({room, onOpen, onToggle}) {
  const styles = createStyles();
  const compact = useCompactLayout();
  const [size, setSize] = useState({width: 0, height: 0});
  const roomLights = room.devices.filter(isLight);
  const lit = roomLights.filter(device => device.state.on);
  const doorOpen = room.devices.some(device => device.type === 'contact_sensor' && device.state.open);
  const colors = lit.map(device => ({hex: lightHex(device.type, device.state), brightness: device.state.brightness}));

  let subtitle = lit.length ? `${lit.length} of ${roomLights.length} on` : 'Off';
  if (roomLights.length === 0) subtitle = 'No lights';

  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`${room.name}, ${subtitle}`}
      onLayout={event => setSize(event.nativeEvent.layout)}
      style={({pressed}) => [styles.tile, compact && styles.tileCompact, pressed && styles.pressed]}>
      {size.width > 0 && colors.length ? <Glow colors={colors} width={size.width} height={size.height} /> : null}

      <View>
        <Text style={styles.tileName} numberOfLines={1}>{room.name}</Text>
        <Text style={styles.tileSubtitle}>{subtitle}</Text>
      </View>

      <View style={styles.tileFooter}>
        {doorOpen ? (
          <View style={styles.doorChip}>
            <Text style={styles.doorChipText}>Door open</Text>
          </View>
        ) : (
          <View style={styles.dots}>
            {colors.slice(0, 4).map((color, index) => (
              <View key={index} style={[styles.dot, {backgroundColor: color.hex}]} />
            ))}
          </View>
        )}
        {roomLights.length > 0 ? (
          <Switch on={lit.length > 0} color={colors[0]?.hex} onToggle={() => onToggle(lit.length === 0)} label={`${room.name} lights`} />
        ) : null}
      </View>
    </Pressable>
  );
}

// Each light that's on spills its colour into the tile from the top.
// Sized to the measured tile: macOS ignores percentage sizes on <Svg>.
export function Glow({colors, width, height}) {
  const baseId = svgId(useId());

  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height} pointerEvents="none">
      <Defs>
        {colors.map((color, index) => {
          const intensity = 0.4 + 0.6 * (color.brightness / 254);
          const x = `${((index + 0.5) / colors.length) * 100}%`;
          return (
            <RadialGradient key={index} id={`${baseId}${index}`} cx={x} cy="0%" rx={`${90 / Math.sqrt(colors.length)}%`} ry="80%" fx={x} fy="0%">
              <Stop offset="0" stopColor={color.hex} stopOpacity={0.4 * intensity} />
              <Stop offset="0.55" stopColor={color.hex} stopOpacity={0.12 * intensity} />
              <Stop offset="1" stopColor={color.hex} stopOpacity={0} />
            </RadialGradient>
          );
        })}
      </Defs>
      {colors.map((color, index) => (
        <Rect key={index} x={0} y={0} width={width} height={height} fill={`url(#${baseId}${index})`} />
      ))}
    </Svg>
  );
}

// A tile filled with the scene's colours, so you can see what you'll get.
function SceneTile({scene, rooms, active, onPress}) {
  const styles = createStyles();
  const gradientId = svgId(useId());
  const shadeId = svgId(useId());
  const [size, setSize] = useState({width: 0, height: 0});
  const hexes = Object.values(scene.devices ?? {}).map(settings => settings.hex ?? '#ffd9a8');
  const stops = hexes.length > 1 ? hexes : [hexes[0] ?? '#888888', hexes[0] ?? '#888888'];
  const room = rooms.find(r => r.slug === scene.room);
  const darkText = hexes.every(hex => (hexToHsv(hex)?.saturation ?? 0) < 0.3);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{selected: active}}
      onLayout={event => setSize(event.nativeEvent.layout)}
      style={({pressed}) => [styles.scene, active && styles.sceneActive, pressed && styles.pressed]}>
      {size.width > 0 ? (
        <Svg style={StyleSheet.absoluteFill} width={size.width} height={size.height} pointerEvents="none">
          <Defs>
            <LinearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
              {stops.map((hex, index) => (
                <Stop key={index} offset={index / (stops.length - 1)} stopColor={hex} />
              ))}
            </LinearGradient>
            {/* Darkens the bottom so the name stays readable on bright colours. */}
            <LinearGradient id={shadeId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0.35" stopColor="#000000" stopOpacity={0} />
              <Stop offset="1" stopColor="#000000" stopOpacity={darkText ? 0 : 0.4} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={size.width} height={size.height} fill={`url(#${gradientId})`} />
          <Rect x={0} y={0} width={size.width} height={size.height} fill={`url(#${shadeId})`} />
        </Svg>
      ) : null}
      <Text style={[styles.sceneName, darkText && styles.sceneDark]} numberOfLines={1}>{scene.name}</Text>
      <Text style={[styles.sceneScope, darkText && styles.sceneDark]} numberOfLines={1}>{room ? room.name : 'Whole house'}</Text>
    </Pressable>
  );
}

const createStyles = () => StyleSheet.create({
  content: {
    paddingTop: 20,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  inner: {
    width: '100%',
    maxWidth: 920,
    gap: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: useColor('on-surface'),
    fontSize: 28,
    fontWeight: '700',
  },
  subtitle: {
    color: useColor('outline'),
    fontSize: 14,
  },
  pill: {
    paddingHorizontal: 16,
    height: 36,
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: useColor('surface-at-2'),
  },
  pillText: {
    color: useColor('on-surface'),
    fontSize: 14,
    fontWeight: '600',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: -8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 15,
    backgroundColor: useColor('surface-at-2'),
  },
  chipActive: {
    backgroundColor: useColor('on-surface'),
  },
  chipTextActive: {
    color: useColor('surface'),
  },
  chipDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  home: {color: useColor('success')},
  away: {color: useColor('outline')},
  chipText: {
    color: useColor('on-surface'),
    fontSize: 13,
    fontWeight: '600',
  },
  section: {
    gap: 10,
  },
  sectionTitle: {
    color: useColor('outline'),
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  scenes: {
    gap: 10,
  },
  scene: {
    width: 140,
    height: 84,
    borderRadius: 18,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    padding: 12,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: useColor('surface-at-3'),
  },
  sceneActive: {
    borderColor: useColor('on-surface'),
  },
  sceneName: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  sceneScope: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 12,
    fontWeight: '500',
  },
  sceneDark: {
    color: '#1a1a1a',
  },
  rooms: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  tile: {
    flexGrow: 1,
    flexBasis: 220,
    height: 120,
    padding: 14,
    borderRadius: 20,
    overflow: 'hidden',
    justifyContent: 'space-between',
    backgroundColor: useColor('surface-at-2'),
  },
  // Two per row on a phone.
  tileCompact: {
    flexBasis: '40%',
  },
  tileName: {
    color: useColor('on-surface'),
    fontSize: 16,
    fontWeight: '600',
  },
  tileSubtitle: {
    color: useColor('outline'),
    fontSize: 13,
  },
  tileFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dots: {
    flexDirection: 'row',
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    marginRight: -4,
    borderWidth: 2,
    borderColor: useColor('surface-at-2'),
  },
  doorChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: useColor('warning-container'),
  },
  doorChipText: {
    color: useColor('on-warning-container'),
    fontSize: 11,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.75,
  },
});
