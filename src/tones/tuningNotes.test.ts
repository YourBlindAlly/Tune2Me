import { TUNINGS } from '../tunings/tunings';
import { stepToneSet } from './tuningNotes';

const last = TUNINGS.length - 1;

test('tuning notes come after the last instrument, in both directions', () => {
  expect(stepToneSet({ index: last, notes: false }, 1)).toEqual({ index: last, notes: true });
  expect(stepToneSet({ index: 0, notes: false }, -1)).toEqual({ index: 0, notes: true });
});

test('leaving tuning notes goes to the first or last instrument', () => {
  expect(stepToneSet({ index: 3, notes: true }, 1)).toEqual({ index: 0, notes: false });
  expect(stepToneSet({ index: 3, notes: true }, -1)).toEqual({ index: last, notes: false });
});
