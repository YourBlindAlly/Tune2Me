/** The choice `step` places along `choices`, wrapping round at either end. */
export function nextChoice<T>(choices: readonly T[], current: T, step: number): T {
  const index = Math.max(0, choices.indexOf(current));
  return choices[(index + step + choices.length) % choices.length];
}

/** Like nextChoice, but stops at the ends: for things with a lowest and highest. */
export function clampChoice<T>(choices: readonly T[], current: T, step: number): T {
  const index = Math.max(0, choices.indexOf(current));
  return choices[Math.min(choices.length - 1, Math.max(0, index + step))];
}

/** The saved value if it is one of the choices, otherwise the first. */
export function validChoice<T extends string>(choices: readonly T[], saved: string | null): T {
  return choices.find((choice) => choice === saved) ?? choices[0];
}
