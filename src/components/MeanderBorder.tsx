import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors } from '../theme/theme';
import { MEANDER_CELL_HEIGHT, MEANDER_CELL_WIDTH, meanderPath } from '../theme/shapes';

const UNIT = 3;
// Wider than any phone; the extra is clipped.
const CELLS = 30;

// A Greek key border. Pure decoration: hidden from VoiceOver and never touchable.
export default function MeanderBorder() {
  return (
    <View
      style={styles.clip}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={CELLS * MEANDER_CELL_WIDTH * UNIT} height={MEANDER_CELL_HEIGHT * UNIT + 2} viewBox={`-1 -1 ${CELLS * MEANDER_CELL_WIDTH * UNIT + 2} ${MEANDER_CELL_HEIGHT * UNIT + 2}`}>
        <Path d={meanderPath(CELLS, UNIT)} stroke={colors.tealLight} strokeWidth={1.5} fill="none" strokeLinecap="square" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { height: MEANDER_CELL_HEIGHT * UNIT + 2, overflow: 'hidden', alignSelf: 'stretch' },
});
