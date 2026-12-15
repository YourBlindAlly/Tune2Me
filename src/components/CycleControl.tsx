import { Pressable, StyleSheet, Text } from 'react-native';

type Props = {
  label: string;
  value: string;
  /** +1 for the next choice, -1 for the previous one. */
  onStep: (step: number) => void;
};

// Steps through a list of choices: swipe up or down with VoiceOver, or tap for
// the next one. See AGENTS.md on why this is an "adjustable" control.
export default function CycleControl({ label, value, onStep }: Props) {
  return (
    <Pressable
      onPress={() => onStep(1)}
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: value }}
      accessibilityHint="Swipe up or down to change"
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'increment') onStep(1);
        if (event.nativeEvent.actionName === 'decrement') onStep(-1);
      }}
      style={styles.control}
      hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
    >
      <Text style={styles.text}>
        {label}: {value}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  control: {
    borderWidth: 2,
    borderColor: '#1a4fd6',
    borderRadius: 8,
    padding: 14,
    minHeight: 44,
    backgroundColor: '#fff',
  },
  text: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111',
  },
});
