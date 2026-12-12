import React, {useState} from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';

import {ColorWheel} from './ColorWheel';
import {GradientSlider} from './GradientSlider';
import {Switch} from './Switch';
import {MAX_LEVEL, MAX_MIREDS, MIN_LEVEL, MIN_MIREDS, hsvToHex, levelToPercent, lightHex, miredsToHex, miredsToKelvin} from './color';
import {isLight} from './useLights';
import {useBottomInset} from '../useCompactLayout';
import {useColor} from '../theme';

const MAX_WHEEL = 300;
// Wider than this, the wheel sits beside the light rows instead of above them.
const SIDE_BY_SIDE = 700;

// One room: a colour wheel for its colour lights, a row per light, then sensors and plugs.
export function RoomView({room, lights, onBack}) {
  const styles = createStyles();
  const bottomInset = useBottomInset();
  const [width, setWidth] = useState(0);
  const [selectedSlug, setSelectedSlug] = useState(null);

  const roomLights = room.devices.filter(isLight);
  const colorLights = roomLights.filter(device => device.type === 'color_light');
  const sensors = room.devices.filter(device => device.type === 'contact_sensor');
  const plugs = room.devices.filter(device => device.type === 'plug');
  const unreachable = room.devices.filter(device => !device.reachable);
  const lit = roomLights.filter(device => device.state.on);

  const selected = roomLights.find(device => device.slug === selectedSlug) ?? colorLights[0] ?? roomLights[0];
  const sideBySide = width >= SIDE_BY_SIDE;
  const wheelSize = Math.min(sideBySide ? width * 0.42 : width - 32, MAX_WHEEL);
  const averagePercent = lit.length ? Math.round(lit.reduce((sum, device) => sum + levelToPercent(device.state.brightness), 0) / lit.length) : 0;

  const bySlug = slug => colorLights.find(device => device.slug === slug);
  const dragProps = {onDragStart: () => lights.setDragging(true), onDragEnd: () => lights.setDragging(false)};

  return (
    <ScrollView scrollEnabled={!lights.dragging} contentContainerStyle={[styles.content, {paddingBottom: bottomInset + 24}]}>
      <View style={styles.inner} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
        <Pressable onPress={onBack} accessibilityRole="button" hitSlop={8} style={({pressed}) => [styles.back, pressed && styles.pressed]}>
          <Text style={styles.backText}>‹ Rooms</Text>
        </Pressable>

        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.title}>{room.name}</Text>
            <Text style={styles.subtitle}>{lit.length ? `${lit.length} of ${roomLights.length} on · ${averagePercent}%` : 'All off'}</Text>
          </View>
          {roomLights.length > 0 ? (
            <Switch on={lit.length > 0} onToggle={() => lights.setRoom(room, lit.length === 0)} label={`${room.name} lights`} />
          ) : null}
        </View>

        {sensors.map(sensor => (
          <SensorBanner key={sensor.slug} sensor={sensor} />
        ))}

        {roomLights.length > 0 ? (
          <View style={[styles.card, sideBySide && styles.cardSideBySide]}>
            {colorLights.length > 0 && wheelSize > 0 ? (
              <View style={styles.wheelColumn}>
                <ColorWheel
                  size={wheelSize}
                  markers={colorLights.map(device => ({
                    id: device.slug,
                    label: device.name.charAt(0),
                    hue: device.state.hue,
                    saturation: device.state.saturation,
                    on: device.state.on,
                  }))}
                  selectedId={selected?.type === 'color_light' ? selected.slug : null}
                  onSelect={setSelectedSlug}
                  onChange={(slug, colour) => lights.changeLight(bySlug(slug), colour, {final: false})}
                  onChangeEnd={(slug, colour) => lights.changeLight(bySlug(slug), colour)}
                  {...dragProps}
                />
              </View>
            ) : null}

            <View style={[styles.rows, sideBySide && styles.rowsSideBySide]}>
              {roomLights.map(device => (
                <LightRow
                  key={device.slug}
                  device={device}
                  selected={device.slug === selected?.slug && colorLights.length > 0}
                  onSelect={() => setSelectedSlug(device.slug)}
                  onChange={(patch, options) => lights.changeLight(device, patch, options)}
                  dragProps={dragProps}
                />
              ))}
            </View>
          </View>
        ) : null}

        {plugs.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Plugs</Text>
            <View style={styles.plugs}>
              {plugs.map(plug => (
                <PlugTile key={plug.slug} plug={plug} onToggle={() => lights.changeLight(plug, {on: !plug.state.on})} />
              ))}
            </View>
          </View>
        ) : null}

        {unreachable.length > 0 ? (
          <Text style={styles.note}>
            Not reachable: {unreachable.map(device => device.name).join(', ')}. The bridge hasn't heard from {unreachable.length === 1 ? 'it' : 'them'} yet.
          </Text>
        ) : null}
      </View>
    </ScrollView>
  );
}

function LightRow({device, selected, onSelect, onChange, dragProps}) {
  const styles = createStyles();
  const {state, type} = device;
  const color = lightHex(type, state);
  const dim = type === 'color_light' ? hsvToHex(state.hue, state.saturation, 0.2) : '#3a3229';

  let subtitle = state.on ? `${levelToPercent(state.brightness)}%` : 'Off';
  if (state.on && type === 'white_light') subtitle += ` · ${miredsToKelvin(state.mireds)} K`;
  const tag = {color_light: 'colour', white_light: 'white', dimmable_light: 'dim'}[type];

  // The slider runs warm (left) to cool (right), the reverse of mireds.
  const flip = mireds => MAX_MIREDS + MIN_MIREDS - mireds;

  return (
    <View style={[styles.row, selected && styles.rowSelected]}>
      <View style={styles.rowHeader}>
        <Pressable
          onPress={onSelect}
          accessibilityRole="button"
          accessibilityLabel={`Select ${device.name}`}
          hitSlop={8}
          style={[styles.lightDot, {backgroundColor: color, opacity: state.on ? 1 : 0.45}]}
        />
        <Pressable onPress={onSelect} style={styles.rowText}>
          <View style={styles.nameLine}>
            <Text style={styles.name} numberOfLines={1}>{device.name}</Text>
            {tag ? <Text style={styles.tag}>{tag}</Text> : null}
          </View>
          <Text style={styles.rowSubtitle}>{subtitle}</Text>
        </Pressable>
        <Switch on={state.on} color={color} onToggle={() => onChange({on: !state.on})} label={device.name} />
      </View>

      <View style={[styles.sliders, !state.on && styles.dimmed]}>
        <GradientSlider
          label={`${device.name} brightness`}
          value={state.brightness}
          min={MIN_LEVEL}
          max={MAX_LEVEL}
          stops={[dim, color]}
          thumbColor={color}
          onChange={brightness => onChange({brightness}, {final: false})}
          onChangeEnd={brightness => onChange({brightness})}
          {...dragProps}
        />
        {type === 'white_light' ? (
          <GradientSlider
            label={`${device.name} warm to cool`}
            value={flip(state.mireds)}
            min={MIN_MIREDS}
            max={MAX_MIREDS}
            stops={[miredsToHex(MAX_MIREDS), miredsToHex(300), miredsToHex(MIN_MIREDS)]}
            thumbColor={color}
            filled={false}
            onChange={value => onChange({mireds: flip(value)}, {final: false})}
            onChangeEnd={value => onChange({mireds: flip(value)})}
            {...dragProps}
          />
        ) : null}
      </View>
    </View>
  );
}

function SensorBanner({sensor}) {
  const styles = createStyles();
  const open = !!sensor.state.open;

  return (
    <View style={[styles.sensor, open && styles.sensorOpen]}>
      <Text style={[styles.sensorTitle, open && styles.sensorOpenText]}>{sensor.name} {open ? 'open' : 'closed'}</Text>
    </View>
  );
}

function PlugTile({plug, onToggle}) {
  const styles = createStyles();
  const on = plug.state.on;

  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="switch"
      accessibilityState={{checked: on}}
      style={({pressed}) => [styles.plug, pressed && styles.pressed]}>
      <View style={[styles.plugIcon, on && styles.plugIconOn]}>
        <Text style={[styles.plugIconText, on && styles.plugIconTextOn]}>⏻</Text>
      </View>
      <Text style={styles.name} numberOfLines={1}>{plug.name}</Text>
      <Text style={styles.rowSubtitle}>{on ? 'On' : 'Off'}</Text>
    </Pressable>
  );
}

const createStyles = () => StyleSheet.create({
  content: {
    paddingTop: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  inner: {
    width: '100%',
    maxWidth: 920,
    gap: 16,
  },
  back: {
    alignSelf: 'flex-start',
    paddingVertical: 8,
  },
  backText: {
    color: useColor('outline'),
    fontSize: 15,
    fontWeight: '600',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: -8,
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
  card: {
    padding: 16,
    gap: 16,
    borderRadius: 22,
    backgroundColor: useColor('surface-at-2'),
  },
  cardSideBySide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 28,
  },
  wheelColumn: {
    alignItems: 'center',
  },
  rows: {
    gap: 6,
  },
  rowsSideBySide: {
    flex: 1,
  },
  row: {
    padding: 10,
    gap: 10,
    borderRadius: 16,
  },
  rowSelected: {
    backgroundColor: useColor('surface-at-3'),
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  lightDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  rowText: {
    flex: 1,
    gap: 1,
  },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  name: {
    color: useColor('on-surface'),
    fontSize: 15,
    fontWeight: '600',
    flexShrink: 1,
  },
  tag: {
    color: useColor('outline'),
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    borderWidth: 1,
    borderColor: useColor('surface-at-5'),
    borderRadius: 4,
    paddingHorizontal: 4,
  },
  rowSubtitle: {
    color: useColor('outline'),
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  sliders: {
    gap: 8,
  },
  dimmed: {
    opacity: 0.45,
  },
  sensor: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: useColor('surface-at-2'),
  },
  sensorOpen: {
    backgroundColor: useColor('warning-container'),
  },
  sensorTitle: {
    color: useColor('outline'),
    fontSize: 15,
    fontWeight: '600',
  },
  sensorOpenText: {
    color: useColor('on-warning-container'),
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
  plugs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  plug: {
    flexGrow: 1,
    flexBasis: 150,
    padding: 12,
    gap: 6,
    borderRadius: 18,
    backgroundColor: useColor('surface-at-2'),
  },
  plugIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: useColor('surface-at-4'),
  },
  plugIconOn: {
    backgroundColor: useColor('warning'),
  },
  plugIconText: {
    color: useColor('outline'),
    fontSize: 15,
  },
  plugIconTextOn: {
    color: useColor('on-warning'),
  },
  note: {
    color: useColor('outline'),
    fontSize: 13,
  },
  pressed: {
    opacity: 0.75,
  },
});
