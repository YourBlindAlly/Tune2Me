import { Ref } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import PentagonFrame from './PentagonFrame';
import { MAX_FONT_SCALE, colors, fonts } from '../theme/theme';

type Props = {
  label: string;
  value: string;
  /** +1 for swipe up (next, higher or on), -1 for swipe down (previous, lower or off). */
  onStep: (step: number) => void;
  /** What a tap does, when it isn't simply the same as swiping up. */
  onTap?: () => void;
  hint?: string;
  /** Lets the screen move VoiceOver focus to this control. */
  focusRef?: Ref<View>;
};

// A setting changed by swiping up or down with VoiceOver, or by tapping. See AGENTS.md on why this is an "adjustable" control.
export default function CycleControl({ label, value, onStep, onTap, hint = 'Swipe up or down to change', focusRef }: Props) {
  return (
    <Pressable
      ref={focusRef}
      onPress={onTap ?? (() => onStep(1))}
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: value }}
      accessibilityHint={hint}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'increment') onStep(1);
        if (event.nativeEvent.actionName === 'decrement') onStep(-1);
      }}
      hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
    >
      <PentagonFrame fill={colors.teal} stroke={colors.cream}>
        <Text style={styles.label} maxFontSizeMultiplier={MAX_FONT_SCALE}>
          {label}
        </Text>
        <Text style={styles.value} maxFontSizeMultiplier={MAX_FONT_SCALE}>
          {value}
        </Text>
      </PentagonFrame>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.cream, fontFamily: fonts.body, fontSize: 14, letterSpacing: 1, textTransform: 'uppercase' },
  value: { color: colors.cream, fontFamily: fonts.bodyBold, fontSize: 22 },
});
