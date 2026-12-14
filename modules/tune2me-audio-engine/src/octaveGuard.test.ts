import { correctOctaveDrop } from './octaveGuard';

const guitar = [82.41, 110, 146.83, 196, 246.94, 329.63];
const at = (frequencyHz: number, timestamp: number) => ({ frequencyHz, timestamp });

test('a high E heard an octave low is put back', () => {
  expect(correctOctaveDrop(at(164.8, 1), at(329.6, 0), guitar)).toBeCloseTo(329.6);
});

test('a real string an octave down is left alone', () => {
  const ukulele = [196, 392, 261.63, 329.63, 440];
  expect(correctOctaveDrop(at(196, 1), at(392, 0), ukulele)).toBe(196);
});

test('nothing is changed without a recent reading to go by', () => {
  expect(correctOctaveDrop(at(164.8, 1), null, guitar)).toBe(164.8);
  expect(correctOctaveDrop(at(164.8, 20), at(329.6, 0), guitar)).toBe(164.8);
});

test('chromatic readings are never changed', () => {
  expect(correctOctaveDrop(at(164.8, 1), at(329.6, 0), [])).toBe(164.8);
});
