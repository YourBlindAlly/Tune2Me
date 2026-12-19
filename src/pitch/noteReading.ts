import { Tuning, midiToHz } from '../tunings/tunings';

export const IN_TUNE_CENTS = 5;

export type NoteReading = {
  /** "A", "F sharp", or "Low E" when the tuning has two strings of one name. */
  note: string;
  /** Negative is flat, positive is sharp. */
  cents: number;
};

const NAMES = ['C', 'C sharp', 'D', 'D sharp', 'E', 'F', 'F sharp', 'G', 'G sharp', 'A', 'A sharp', 'B'];

export function noteName(midi: number): string {
  return NAMES[((midi % 12) + 12) % 12];
}

export function stringName(midi: number, notes: number[]): string {
  const name = noteName(midi);
  const sameName = notes.filter((note) => noteName(note) === name);
  if (sameName.length < 2) return name;
  return midi === Math.min(...sameName) ? `Low ${name}` : `High ${name}`;
}

// With a tuning, a pitch farther than this from every string is not reported.
export const MAX_OFF_CENTS = 150;

/**
 * Cents from the note, also allowing for the octave above it: a plucked low
 * string is sometimes heard an octave up. Whichever is nearer counts.
 */
export function centsFromString(frequencyHz: number, midi: number): number {
  const direct = 1200 * Math.log2(frequencyHz / midiToHz(midi));
  const overtone = direct - 1200;
  return Math.abs(overtone) < Math.abs(direct) ? overtone : direct;
}

/**
 * Compares a pitch with the nearest string, or the nearest note if there is no
 * tuning. Null when it is too far from every string to say anything useful.
 */
export function readNote(frequencyHz: number, tuning: Tuning | null): NoteReading | null {
  if (!tuning) {
    const nearest = Math.round(69 + 12 * Math.log2(frequencyHz / midiToHz(69)));
    return { note: noteName(nearest), cents: Math.round(1200 * Math.log2(frequencyHz / midiToHz(nearest))) };
  }
  let target = tuning.notes[0];
  let off = centsFromString(frequencyHz, target);
  for (const note of tuning.notes.slice(1)) {
    const value = centsFromString(frequencyHz, note);
    if (Math.abs(value) < Math.abs(off)) {
      target = note;
      off = value;
    }
  }
  if (Math.abs(off) > MAX_OFF_CENTS) return null;
  return { note: stringName(target, tuning.notes), cents: Math.round(off) };
}

// VoiceOver says "cap A" for a lone capital letter, so a name that is just one
// letter is spelled as it sounds. Longer names ("Low E", "A sharp") are fine.
const LETTER_SOUNDS: Record<string, string> = { A: 'Ay', B: 'Bee', C: 'See', D: 'Dee', E: 'Ee', F: 'Eff', G: 'Jee' };

/** A note name as it should be spoken. */
export function spokenName(name: string): string {
  return LETTER_SOUNDS[name] ?? name;
}

export function isInTune(reading: NoteReading): boolean {
  return Math.abs(reading.cents) <= IN_TUNE_CENTS;
}

/** "A, 17 cents flat", or just "17 cents flat" when the note was already said. */
export function phrase(reading: NoteReading, includeNote = true): string {
  const lead = includeNote ? `${reading.note}, ` : '';
  if (isInTune(reading)) return `${lead}in tune`;
  const direction = reading.cents < 0 ? 'flat' : 'sharp';
  return `${lead}${Math.abs(reading.cents)} cents ${direction}`;
}
