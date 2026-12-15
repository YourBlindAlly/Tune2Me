import { TUNINGS } from '../tunings/tunings';
import { phrase, readNote } from './noteReading';

const byId = (id: string) => TUNINGS.find((tuning) => tuning.id === id)!;
const guitar = byId('guitar-standard');

test('names the nearest string and how far off it is', () => {
  expect(phrase(readNote(110, guitar))).toBe('A, in tune');
  expect(phrase(readNote(108.9, guitar))).toBe('A, 17 cents flat');
  expect(phrase(readNote(148, guitar))).toBe('D, 14 cents sharp');
});

test('leaves the note out when it has already been said', () => {
  expect(phrase(readNote(108.9, guitar), false)).toBe('17 cents flat');
  expect(phrase(readNote(110, guitar), false)).toBe('in tune');
  expect(phrase(readNote(73.42, guitar), false)).toBe('2 semitones flat');
});

test('tells the two E strings apart', () => {
  expect(phrase(readNote(82.41, guitar))).toBe('Low E, in tune');
  expect(phrase(readNote(329.63, guitar))).toBe('High E, in tune');
});

test('says semitones when a string is a long way off', () => {
  expect(phrase(readNote(73.42, guitar))).toBe('Low E, 2 semitones flat');
});

test('one ukulele choice takes a low or a high G', () => {
  const ukulele = byId('ukulele-standard');
  expect(phrase(readNote(196, ukulele))).toBe('Low G, in tune');
  expect(phrase(readNote(392, ukulele))).toBe('High G, in tune');
});

test('uses the nearest note of any kind without a tuning', () => {
  expect(phrase(readNote(185, null))).toBe('F sharp, in tune');
});
