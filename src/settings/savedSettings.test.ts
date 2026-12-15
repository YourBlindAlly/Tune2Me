import { TUNING_CHOICES, tuningIdAt, tuningIndexFor } from './savedSettings';

jest.mock('@react-native-async-storage/async-storage', () => ({}));

test('every choice, including chromatic, is restored from its saved id', () => {
  TUNING_CHOICES.forEach((_, index) => {
    expect(tuningIndexFor(tuningIdAt(index))).toBe(index);
  });
});

test('nothing or something unknown saved opens on the first instrument', () => {
  expect(tuningIndexFor(null)).toBe(0);
  expect(tuningIndexFor('theremin')).toBe(0);
});
