import { noteName, stringName } from '../pitch/noteReading';
import { IN_TUNE_CENTS } from '../pitch/noteReading';
import { Tuning, midiToHz } from '../tunings/tunings';

// Tune to Me works through the strings one at a time.

export type GuideStep = {
  /** What is said, such as "Low E". */
  label: string;
  /** Notes that count as this string; the first is the one played. */
  midis: number[];
};

export function guideSteps(tuning: Tuning): GuideStep[] {
  const groups = tuning.guide ?? tuning.notes.map((note) => [note]);
  return groups.map((midis) => ({
    label: midis.length > 1 ? noteName(midis[0]) : stringName(midis[0], tuning.notes),
    midis,
  }));
}

export function centsFrom(frequencyHz: number, midi: number): number {
  return 1200 * Math.log2(frequencyHz / midiToHz(midi));
}

/** How far a pitch is from the nearest note that counts for this step. */
export function cents(frequencyHz: number, step: GuideStep): number {
  return step.midis
    .map((midi) => centsFrom(frequencyHz, midi))
    .reduce((best, value) => (Math.abs(value) < Math.abs(best) ? value : best));
}

// How long a string has to stay in tune before it counts as tuned.
export const HOLD_MS = 700;
// A silence this long starts the count again.
const MAX_GAP_MS = 1500;

export function createHoldDetector(holdMs = HOLD_MS, toleranceCents = IN_TUNE_CENTS) {
  let since: number | null = null;
  let last = 0;
  return {
    /** True once readings have stayed within tolerance for the whole hold time. */
    push(centsOff: number, now: number): boolean {
      if (since !== null && now - last > MAX_GAP_MS) since = null;
      last = now;
      if (Math.abs(centsOff) > toleranceCents) {
        since = null;
        return false;
      }
      if (since === null) since = now;
      return now - since >= holdMs;
    },
    reset(): void {
      since = null;
    },
  };
}
