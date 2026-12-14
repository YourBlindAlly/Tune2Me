import { NoteReading, isInTune } from './noteReading';

// Decides which readings are worth saying, so speech doesn't pile up while a
// peg is being turned.

const MIN_INTERVAL_MS = 1000;
const REPEAT_INTERVAL_MS = 1500;
const CHANGE_CENTS = 4;
// After this long with no readings, the next pluck is spoken even if unchanged.
const SILENCE_MS = 4000;

export function createAnnouncementPolicy() {
  let spoken: { reading: NoteReading; at: number } | null = null;
  let lastReadingAt = 0;
  return {
    shouldSpeak(reading: NoteReading, now: number): boolean {
      const afterSilence = now - lastReadingAt > SILENCE_MS;
      lastReadingAt = now;
      if (spoken) {
        const elapsed = now - spoken.at;
        if (elapsed < MIN_INTERVAL_MS) return false;
        const newState =
          reading.note !== spoken.reading.note || isInTune(reading) !== isInTune(spoken.reading);
        const moved =
          !isInTune(reading) &&
          elapsed >= REPEAT_INTERVAL_MS &&
          Math.abs(reading.cents - spoken.reading.cents) >= CHANGE_CENTS;
        if (!afterSilence && !newState && !moved) return false;
      }
      spoken = { reading, at: now };
      return true;
    },
    reset(): void {
      spoken = null;
      lastReadingAt = 0;
    },
  };
}
