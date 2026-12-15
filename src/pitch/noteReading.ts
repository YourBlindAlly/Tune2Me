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

/** Compares a pitch with the nearest string, or the nearest note if there is no tuning. */
export function readNote(frequencyHz: number, tuning: Tuning | null): NoteReading {
  const played = 69 + 12 * Math.log2(frequencyHz / 440);
  const target = tuning
    ? tuning.notes.reduce((best, note) => (Math.abs(note - played) < Math.abs(best - played) ? note : best))
    : Math.round(played);
  return {
    note: tuning ? stringName(target, tuning.notes) : noteName(target),
    cents: Math.round(1200 * Math.log2(frequencyHz / midiToHz(target))),
  };
}

export function isInTune(reading: NoteReading): boolean {
  return Math.abs(reading.cents) <= IN_TUNE_CENTS;
}

/** "A, 17 cents flat", or just "17 cents flat" when the note was already said. */
export function phrase(reading: NoteReading, includeNote = true): string {
  const lead = includeNote ? `${reading.note}, ` : '';
  if (isInTune(reading)) return `${lead}in tune`;
  const direction = reading.cents < 0 ? 'flat' : 'sharp';
  const size = Math.abs(reading.cents);
  if (size < 100) return `${lead}${size} cents ${direction}`;
  const semitones = Math.round(size / 100);
  return `${lead}${semitones} ${semitones === 1 ? 'semitone' : 'semitones'} ${direction}`;
}
