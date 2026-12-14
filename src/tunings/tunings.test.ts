import { ANY_PITCH_RANGE, TUNINGS, detectionRange, midiToHz } from './tunings';

const byId = (id: string) => TUNINGS.find((tuning) => tuning.id === id)!;

test('every string of every tuning is inside its own range and the any-pitch range', () => {
  for (const tuning of TUNINGS) {
    const range = detectionRange(tuning);
    for (const note of tuning.notes) {
      expect(midiToHz(note)).toBeGreaterThan(range.minHz);
      expect(midiToHz(note)).toBeLessThan(range.maxHz);
      expect(midiToHz(note)).toBeGreaterThan(ANY_PITCH_RANGE.minHz);
      expect(midiToHz(note)).toBeLessThan(ANY_PITCH_RANGE.maxHz);
    }
  }
});

test('drop D lowers the guitar range enough to hear the low D', () => {
  expect(detectionRange(byId('guitar-drop-d')).minHz).toBeLessThan(detectionRange(byId('guitar-standard')).minHz);
  expect(detectionRange(byId('guitar-standard')).minHz).toBeCloseTo(65.4, 1);
});

test('bass range reaches below low E', () => {
  expect(detectionRange(byId('bass-standard')).minHz).toBeLessThan(41.2);
});

test('no tuning means any pitch', () => {
  expect(detectionRange(null)).toBe(ANY_PITCH_RANGE);
});
