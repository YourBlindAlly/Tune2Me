import { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import { colors } from '../theme/theme';
import { regularPentagon, toPoints } from '../theme/shapes';

const STROKE = 3;
const POINTS = toPoints(regularPentagon(STROKE));

// A large pentagon, point up, with its content centred a little below the middle.
export default function RegularPentagon({ children }: { children: ReactNode }) {
  return (
    <View style={styles.box}>
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 100 100"
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Polygon points={POINTS} fill="rgba(0,0,0,0.3)" stroke={colors.cream} strokeWidth={STROKE / 2} strokeLinejoin="round" />
      </Svg>
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: '100%', maxWidth: 380, aspectRatio: 1, alignSelf: 'center' },
  content: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center', paddingTop: '14%' },
});
