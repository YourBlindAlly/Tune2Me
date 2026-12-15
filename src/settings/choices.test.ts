import { nextChoice, validChoice } from './choices';

const CHOICES = ['a', 'b', 'c'] as const;

test('stepping wraps round at both ends', () => {
  expect(nextChoice(CHOICES, 'c', 1)).toBe('a');
  expect(nextChoice(CHOICES, 'a', -1)).toBe('c');
  expect(nextChoice(CHOICES, 'a', 1)).toBe('b');
});

test('an unknown saved value gives the first choice', () => {
  expect(validChoice(CHOICES, 'b')).toBe('b');
  expect(validChoice(CHOICES, 'zzz')).toBe('a');
  expect(validChoice(CHOICES, null)).toBe('a');
});
