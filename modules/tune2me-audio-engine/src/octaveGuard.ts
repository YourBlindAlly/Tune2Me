// The detector sometimes reports a note an octave low for a moment (seen on a
// guitar's high E, which then read as "D, 2 semitones sharp"). If a reading
// fits no string, and is an octave below what was just being heard, it is that
// same note.

const MATCH_CENTS = 50;
const MEMORY_SECONDS = 6;

const centsBetween = (a: number, b: number) => Math.abs(1200 * Math.log2(a / b));

export function correctOctaveDrop(
  reading: { frequencyHz: number; timestamp: number },
  previous: { frequencyHz: number; timestamp: number } | null,
  stringFrequencies: number[],
): number {
  const { frequencyHz, timestamp } = reading;
  // No strings means chromatic: any octave may well be what is being played.
  if (!previous || stringFrequencies.length === 0) return frequencyHz;
  if (timestamp - previous.timestamp > MEMORY_SECONDS) return frequencyHz;
  if (stringFrequencies.some((string) => centsBetween(frequencyHz, string) <= MATCH_CENTS)) return frequencyHz;
  return centsBetween(frequencyHz * 2, previous.frequencyHz) <= MATCH_CENTS ? frequencyHz * 2 : frequencyHz;
}
