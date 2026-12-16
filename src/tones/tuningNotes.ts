import { TUNINGS } from '../tunings/tunings';

// The notes groups tune to. Named by concert pitch (what is heard), with what
// each transposing instrument plays to get it.
export const TUNING_NOTES = [
  { midi: 69, name: 'Concert A', players: 'Trumpet, clarinet and tenor sax play B. Alto sax plays F sharp. French horn plays E.' },
  { midi: 70, name: 'Concert B flat', players: 'Trumpet, clarinet and tenor sax play C. Alto sax plays G. French horn plays F.' },
  { midi: 65, name: 'Concert F', players: 'Trumpet, clarinet and tenor sax play G. Alto sax plays D. French horn plays C.' },
  { midi: 60, name: 'Concert C', players: 'Trumpet, clarinet and tenor sax play D. Alto sax plays A. French horn plays G.' },
];

export type ToneSet = { index: number; notes: boolean };

/**
 * The Instrument control in Reference tones: every instrument, then "Tuning
 * notes". `index` is the instrument, kept for the other modes.
 */
export function stepToneSet(current: ToneSet, step: number): ToneSet {
  const count = TUNINGS.length + 1;
  const position = current.notes || current.index >= TUNINGS.length ? TUNINGS.length : current.index;
  const next = (position + step + count) % count;
  return next === TUNINGS.length ? { index: current.index, notes: true } : { index: next, notes: false };
}
