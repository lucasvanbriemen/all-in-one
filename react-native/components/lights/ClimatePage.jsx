import React from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import Svg, {Circle} from 'react-native-svg';

import {useBottomInset} from '../useCompactLayout';
import {useColor} from '../theme';

const MIN_SETPOINT = 5;
const MAX_SETPOINT = 25;
const STEP = 0.5;
const FALLBACK_SETPOINT = 20;

const DIAL = 240;
const RADIUS = 100;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const ARC = CIRCUMFERENCE * 0.75; // the dial is a 270° arc, open at the bottom

const PRESET_NAMES = {home: 'Home', away: 'Away', night: 'Night'};

// The whole-house thermostat (the Tado). Automations in LightsConfig move it
// between the same presets as the buttons here.
export function ClimatePage({lights}) {
  const styles = createStyles();
  const bottomInset = useBottomInset();
  const {climate, atHome} = lights;
  const heatingColor = useColor('warning');
  const idleColor = useColor('tertiary');
  const trackColor = useColor('surface-at-4');

  if (!climate) {
    return (
      <View style={styles.empty}>
        <Text style={styles.title}>Climate</Text>
        <Text style={styles.emptyText}>
          {lights.loaded
            ? 'No thermostat yet. Pair the Tado with the bridge and add it to LightsConfig::DEVICES with the slug "thermostat".'
            : ' '}
        </Text>
      </View>
    );
  }

  const off = climate.mode === 'off';
  const setpoint = climate.setpoint ?? FALLBACK_SETPOINT;
  const heating = !off && climate.temperature != null && climate.temperature < setpoint;
  const fraction = off ? 0 : (setpoint - MIN_SETPOINT) / (MAX_SETPOINT - MIN_SETPOINT);
  const presets = Object.entries(climate.presets ?? {});
  const activePreset = !off && presets.find(([, temperature]) => temperature === setpoint)?.[0];

  const changeSetpoint = delta => {
    const next = Math.min(MAX_SETPOINT, Math.max(MIN_SETPOINT, setpoint + delta));
    lights.changeClimate(off ? {setpoint: next, mode: 'heat'} : {setpoint: next});
  };

  let status = 'Idle';
  if (heating) status = 'Heating';
  if (off) status = 'Off';

  return (
    <ScrollView contentContainerStyle={[styles.content, {paddingBottom: bottomInset + 24}]}>
      <View style={styles.inner}>
        <View>
          <Text style={styles.title}>Climate</Text>
          <Text style={styles.subtitle}>Whole house · {atHome ? 'you’re home' : 'you’re away'}</Text>
        </View>

        <View style={styles.card}>
          <View style={styles.dial}>
            <Svg width={DIAL} height={DIAL} style={StyleSheet.absoluteFill}>
              <Circle
                cx={DIAL / 2}
                cy={DIAL / 2}
                r={RADIUS}
                fill="none"
                stroke={trackColor}
                strokeWidth={14}
                strokeLinecap="round"
                strokeDasharray={`${ARC} ${CIRCUMFERENCE}`}
                transform={`rotate(135 ${DIAL / 2} ${DIAL / 2})`}
              />
              {fraction > 0 ? (
                <Circle
                  cx={DIAL / 2}
                  cy={DIAL / 2}
                  r={RADIUS}
                  fill="none"
                  stroke={heating ? heatingColor : idleColor}
                  strokeWidth={14}
                  strokeLinecap="round"
                  strokeDasharray={`${ARC * fraction} ${CIRCUMFERENCE}`}
                  transform={`rotate(135 ${DIAL / 2} ${DIAL / 2})`}
                />
              ) : null}
            </Svg>
            <Text style={[styles.status, heating && {color: heatingColor}]}>{status}</Text>
            <Text style={styles.temperature}>{climate.temperature != null ? `${climate.temperature.toFixed(1)}°` : '–'}</Text>
            <Text style={styles.target}>{off ? 'Heating is off' : `Set to ${setpoint.toFixed(1)}°`}</Text>
          </View>

          <View style={styles.buttons}>
            <RoundButton label="−" accessibilityLabel="Lower the temperature" onPress={() => changeSetpoint(-STEP)} />
            <RoundButton label="+" accessibilityLabel="Raise the temperature" onPress={() => changeSetpoint(STEP)} />
          </View>

          <View style={styles.segments}>
            {presets.map(([name, temperature]) => (
              <Segment
                key={name}
                label={PRESET_NAMES[name] ?? name}
                detail={`${temperature}°`}
                active={activePreset === name}
                onPress={() => lights.changeClimate({setpoint: temperature, mode: 'heat'})}
              />
            ))}
            <Segment label="Off" active={off} onPress={() => lights.changeClimate({mode: 'off'})} />
          </View>
        </View>

        <Text style={styles.note}>
          Leaving home sets Away, coming home sets Home, and plugging your phone in late at night sets Night.
        </Text>
      </View>
    </ScrollView>
  );
}

function RoundButton({label, accessibilityLabel, onPress}) {
  const styles = createStyles();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({pressed}) => [styles.round, pressed && styles.pressed]}>
      <Text style={styles.roundText}>{label}</Text>
    </Pressable>
  );
}

function Segment({label, detail, active, onPress}) {
  const styles = createStyles();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{selected: active}}
      style={({pressed}) => [styles.segment, active && styles.segmentActive, pressed && styles.pressed]}>
      <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{label}</Text>
      {detail ? <Text style={[styles.segmentDetail, active && styles.segmentTextActive]}>{detail}</Text> : null}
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
    maxWidth: 560,
    gap: 18,
  },
  empty: {
    flex: 1,
    padding: 24,
    gap: 8,
  },
  emptyText: {
    color: useColor('outline'),
    fontSize: 15,
    maxWidth: 480,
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
    alignItems: 'center',
    padding: 20,
    gap: 16,
    borderRadius: 24,
    backgroundColor: useColor('surface-at-2'),
  },
  dial: {
    width: DIAL,
    height: DIAL - 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 16,
  },
  status: {
    color: useColor('outline'),
    fontSize: 13,
    fontWeight: '600',
  },
  temperature: {
    color: useColor('on-surface'),
    fontSize: 54,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  target: {
    color: useColor('outline'),
    fontSize: 14,
  },
  buttons: {
    flexDirection: 'row',
    gap: 20,
    marginTop: -20,
  },
  round: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: useColor('surface-at-4'),
  },
  roundText: {
    color: useColor('on-surface'),
    fontSize: 24,
    fontWeight: '500',
  },
  segments: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    padding: 3,
    borderRadius: 22,
    backgroundColor: useColor('surface-at-3'),
  },
  segment: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 19,
  },
  segmentActive: {
    backgroundColor: useColor('on-surface'),
  },
  segmentText: {
    color: useColor('on-surface'),
    fontSize: 13,
    fontWeight: '600',
  },
  segmentDetail: {
    color: useColor('outline'),
    fontSize: 11,
  },
  segmentTextActive: {
    color: useColor('surface'),
  },
  note: {
    color: useColor('outline'),
    fontSize: 13,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
