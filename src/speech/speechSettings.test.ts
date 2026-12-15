import { bestVoice } from './speechSettings';

const voices = [
  { identifier: 'a', quality: 'Default', language: 'en-US' },
  { identifier: 'b', quality: 'Enhanced', language: 'en-GB' },
  { identifier: 'c', quality: 'Enhanced', language: 'en-US' },
  { identifier: 'd', quality: 'Enhanced', language: 'fr-FR' },
];

test('prefers a downloaded voice from the same region', () => {
  expect(bestVoice(voices, 'en-US')).toBe('c');
  expect(bestVoice(voices, 'en_GB')).toBe('b');
});

test('uses another region of the same language if that is all there is', () => {
  expect(bestVoice(voices.filter((v) => v.identifier !== 'c'), 'en-US')).toBe('b');
});

test('leaves it to the system when no better voice is installed', () => {
  expect(bestVoice([voices[0]], 'en-US')).toBeNull();
  expect(bestVoice(voices, 'de-DE')).toBeNull();
});
