// Drops one-off readings (a noise burst, a knock) by only passing a reading
// on once several in a row agree.

const REQUIRED_READINGS = 3;
const MAX_SPREAD_CENTS = 50;
// Readings further apart in time than this don't count as "in a row".
const MAX_GAP_SECONDS = 0.5;

export type Reading = { frequencyHz: number; timestamp: number };

export function createPitchStabilizer<T extends Reading>() {
  let recent: T[] = [];
  return {
    /** Returns the median reading once the latest ones agree, otherwise null. */
    push(reading: T): T | null {
      const previous = recent[recent.length - 1];
      if (previous && reading.timestamp - previous.timestamp > MAX_GAP_SECONDS) recent = [];
      recent = [...recent, reading].slice(-REQUIRED_READINGS);
      if (recent.length < REQUIRED_READINGS) return null;

      const sorted = [...recent].sort((a, b) => a.frequencyHz - b.frequencyHz);
      const spreadCents = 1200 * Math.log2(sorted[sorted.length - 1].frequencyHz / sorted[0].frequencyHz);
      return spreadCents <= MAX_SPREAD_CENTS ? sorted[Math.floor(sorted.length / 2)] : null;
    },
    reset(): void {
      recent = [];
    },
  };
}
