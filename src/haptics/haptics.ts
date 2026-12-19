import * as Haptics from 'expo-haptics';

// Small and large taps on the phone, for when the screen can't be looked at.
// A failure (an iPad has no haptic motor) is never worth reporting.

/** Something was turned on or changed. */
export function smallBump(): void {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/** A string is in tune. */
export function bigBump(): void {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
}
