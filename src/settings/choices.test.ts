import { clampChoice, nextChoice, validChoice } from './choices';

const CHOICES = ['a', 'b', 'c'] as const;

test('stepping wraps round at both ends', () => {
  expect(nextChoice(CHOICES, 'c', 1)).toBe('a');
  expect(nextChoice(CHOICES, 'a', -1)).toBe('c');
  expect(nextChoice(CHOICES, 'a', 1)).toBe('b');
});

test('clamped stepping stops at both ends', () => {
  expect(clampChoice(CHOICES, 'c', 1)).toBe('c');
  expect(clampChoice(CHOICES, 'a', -1)).toBe('a');
  expect(clampChoice(CHOICES, 'b', 1)).toBe('c');
});

test('an unknown saved value gives the first choice', () => {
  expect(validChoice(CHOICES, 'b')).toBe('b');
  expect(validChoice(CHOICES, 'zzz')).toBe('a');
  expect(validChoice(CHOICES, null)).toBe('a');
});
