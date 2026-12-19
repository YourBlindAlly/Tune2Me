import * as Haptics from 'expo-haptics';

// Small and large taps on the phone, for when the screen can't be looked at.
// A failure (an iPad has no haptic motor) is never worth reporting.

// Set from the Haptics setting.
let enabled = true;
export function setHapticsEnabled(on: boolean): void {
  enabled = on;
}

/** Something was turned on or changed. */
export function smallBump(): void {
  if (!enabled) return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/** A string is in tune. */
export function bigBump(): void {
  if (!enabled) return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
}
