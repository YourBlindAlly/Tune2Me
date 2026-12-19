import { TUNINGS, setReferenceA } from '../tunings/tunings';
import { phrase as say, readNote, spokenName } from './noteReading';

const byId = (id: string) => TUNINGS.find((tuning) => tuning.id === id)!;
const guitar = byId('guitar-standard');
const phrase = (reading: ReturnType<typeof readNote>, includeNote?: boolean) =>
  reading ? say(reading, includeNote) : null;

test('names the nearest string and how far off it is', () => {
  expect(phrase(readNote(110, guitar))).toBe('A, in tune');
  expect(phrase(readNote(108.9, guitar))).toBe('A, 17 cents flat');
  expect(phrase(readNote(148, guitar))).toBe('D, 14 cents sharp');
});

test('leaves the note out when it has already been said', () => {
  expect(phrase(readNote(108.9, guitar), false)).toBe('17 cents flat');
  expect(phrase(readNote(110, guitar), false)).toBe('in tune');
});

test('tells the two E strings apart', () => {
  expect(phrase(readNote(82.41, guitar))).toBe('Low E, in tune');
  expect(phrase(readNote(329.63, guitar))).toBe('High E, in tune');
});

test('says nothing when a pitch is far from every string', () => {
  expect(readNote(73.42, guitar)).toBeNull();
  expect(readNote(440, guitar)).toBeNull();
});

test('a low string heard an octave up is still that string', () => {
  // Low E, A and D, which used to read as 2 semitones off another string.
  expect(phrase(readNote(164.81, guitar))).toBe('Low E, in tune');
  expect(phrase(readNote(220, guitar))).toBe('A, in tune');
  expect(phrase(readNote(293.66, guitar))).toBe('D, in tune');
});

test('one ukulele choice takes a low or a high G', () => {
  const ukulele = byId('ukulele-standard');
  expect(phrase(readNote(196, ukulele))).toBe('Low G, in tune');
  expect(phrase(readNote(392, ukulele))).toBe('High G, in tune');
});

test('uses the nearest note of any kind without a tuning', () => {
  expect(phrase(readNote(185, null))).toBe('F sharp, in tune');
});

test('readings follow the chosen reference A', () => {
  setReferenceA('442');
  expect(phrase(readNote(442, null))).toBe('A, in tune');
  expect(phrase(readNote(108, guitar))).toBe('A, 40 cents flat');
  setReferenceA('440');
});

test('vihuela strings, with its high A, D and G', () => {
  const vihuela = byId('vihuela-standard');
  expect([220, 293.66, 392, 246.94, 329.63].map((hz) => phrase(readNote(hz, vihuela)))).toEqual(
    ['A', 'D', 'G', 'B', 'E'].map((note) => `${note}, in tune`),
  );
});

describe('spokenName', () => {
  it('spells a lone letter as it sounds, so VoiceOver does not say cap', () => {
    expect(spokenName('A')).toBe('Ay');
    expect(spokenName('G')).toBe('Jee');
  });
  it('leaves longer names alone', () => {
    expect(spokenName('Low E')).toBe('Low E');
    expect(spokenName('A sharp')).toBe('A sharp');
  });
});
