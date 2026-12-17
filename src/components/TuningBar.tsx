import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import { IN_TUNE_CENTS } from '../pitch/noteReading';
import { regularPentagon, toPoints } from '../theme/shapes';
import { MAX_FONT_SCALE, colors, fonts } from '../theme/theme';

// How far from the middle the ends of the bar stand for; further off sits at the end.
const RANGE_CENTS = 50;
const MARKER = 44;
const TRACK = 18;
const POINTS = toPoints(regularPentagon(4));

/**
 * Where the string is now: left of the middle is flat, right is sharp, and the
 * green middle is in tune. For people who can see it; VoiceOver skips it, as
 * the spoken reading already says the same.
 */
export default function TuningBar({ cents }: { cents: number | null }) {
  const [width, setWidth] = useState(0);
  const position = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (cents === null) return;
    const fraction = Math.max(-1, Math.min(1, cents / RANGE_CENTS));
    Animated.timing(position, { toValue: fraction, duration: 120, useNativeDriver: true }).start();
  }, [cents, position]);

  const half = Math.max(0, (width - MARKER) / 2);
  const translateX = position.interpolate({ inputRange: [-1, 1], outputRange: [-half, half] });
  const zone = `${(IN_TUNE_CENTS / RANGE_CENTS) * 100}%`;

  return (
    <View
      style={styles.box}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={styles.row}>
        <View style={styles.track}>
          <View style={[styles.zone, { width: zone }]} />
        </View>
        <Animated.View style={[styles.marker, { opacity: cents === null ? 0 : 1, transform: [{ translateX }] }]}>
          <Svg width={MARKER} height={MARKER} viewBox="0 0 100 100">
            <Polygon points={POINTS} fill={colors.burntOrange} stroke={colors.cream} strokeWidth={5} strokeLinejoin="round" />
          </Svg>
        </Animated.View>
      </View>
      <View style={styles.labels}>
        <Text style={styles.label} maxFontSizeMultiplier={MAX_FONT_SCALE}>Flat</Text>
        <Text style={styles.label} maxFontSizeMultiplier={MAX_FONT_SCALE}>Sharp</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: '100%', maxWidth: 520, alignSelf: 'center', gap: 4 },
  row: { height: MARKER, justifyContent: 'center', alignItems: 'center' },
  track: {
    width: '100%',
    height: TRACK,
    borderRadius: TRACK / 2,
    borderWidth: 3,
    borderColor: colors.cream,
    backgroundColor: 'rgba(0,0,0,0.3)',
    alignItems: 'center',
    overflow: 'hidden',
  },
  zone: { height: '100%', backgroundColor: colors.forest, borderLeftWidth: 2, borderRightWidth: 2, borderColor: colors.cream },
  marker: { position: 'absolute', alignSelf: 'center' },
  labels: { flexDirection: 'row', justifyContent: 'space-between' },
  label: { color: colors.cream, fontFamily: fonts.bodyBold, fontSize: 16 },
});
