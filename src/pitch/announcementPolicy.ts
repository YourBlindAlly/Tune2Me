import { NoteReading, isInTune } from './noteReading';

// Decides which readings are worth saying, so speech doesn't pile up while a
// peg is being turned.

const MIN_INTERVAL_MS = 1000;
const REPEAT_INTERVAL_MS = 1500;
const CHANGE_CENTS = 4;
// After this long with no readings, the next pluck is spoken even if unchanged.
const SILENCE_MS = 4000;
// The note is only named when the string changes, or after this long without any reading.
const RESTATE_NOTE_MS = 15000;

export type Announcement = {
  /** False once the note has been named: only how far off it is is said. */
  includeNote: boolean;
};

export function createAnnouncementPolicy() {
  let spoken: { reading: NoteReading; at: number } | null = null;
  let lastReadingAt = 0;
  return {
    shouldSpeak(reading: NoteReading, now: number): Announcement | null {
      const sinceLastReading = now - lastReadingAt;
      const afterSilence = sinceLastReading > SILENCE_MS;
      lastReadingAt = now;
      if (spoken) {
        const elapsed = now - spoken.at;
        if (elapsed < MIN_INTERVAL_MS) return null;
        const newState =
          reading.note !== spoken.reading.note || isInTune(reading) !== isInTune(spoken.reading);
        const moved =
          !isInTune(reading) &&
          elapsed >= REPEAT_INTERVAL_MS &&
          Math.abs(reading.cents - spoken.reading.cents) >= CHANGE_CENTS;
        if (!afterSilence && !newState && !moved) return null;
      }
      const includeNote =
        !spoken || reading.note !== spoken.reading.note || sinceLastReading > RESTATE_NOTE_MS;
      spoken = { reading, at: now };
      return { includeNote };
    },
    reset(): void {
      spoken = null;
      lastReadingAt = 0;
    },
  };
}
