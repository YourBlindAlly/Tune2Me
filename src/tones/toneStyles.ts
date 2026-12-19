// The sounds a reference tone can have. The ids are what the native engine expects.
export const TONE_STYLES = [
  { id: 'warm', name: 'Warm' },
  { id: 'plucked', name: 'Plucked' },
  { id: 'pure', name: 'Pure' },
] as const;

export type ToneStyleId = (typeof TONE_STYLES)[number]['id'];
export const TONE_STYLE_IDS = TONE_STYLES.map((style) => style.id);

export function toneStyleName(id: ToneStyleId): string {
  return TONE_STYLES.find((style) => style.id === id)?.name ?? 'Warm';
}

/** How long a tapped string sounds before it stops by itself. */
export const TONE_SECONDS = 8;
/** "Until stopped": long enough that it is always stopped by hand first. */
export const HELD_SECONDS = 3600;

/** Shortest first, so swiping up gives a longer tone. */
export const TONE_LENGTHS = ['timed', 'long', 'held'] as const;
export type ToneLength = (typeof TONE_LENGTHS)[number];
export const TONE_LENGTH_NAMES: Record<ToneLength, string> = { timed: '8 seconds', long: '15 seconds', held: 'Until stopped' };
export const TONE_LENGTH_SECONDS: Record<ToneLength, number> = { timed: TONE_SECONDS, long: 15, held: HELD_SECONDS };
