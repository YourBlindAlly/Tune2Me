import { TUNINGS, midiToHz } from '../tunings/tunings';
import { cents, createHoldDetector, guideSteps } from './guidedSteps';

const byId = (id: string) => TUNINGS.find((tuning) => tuning.id === id)!;

test('a guitar is tuned string by string, low to high', () => {
  const steps = guideSteps(byId('guitar-standard'));
  expect(steps.map((s) => s.label)).toEqual(['Low E', 'A', 'D', 'G', 'B', 'High E']);
});

test('a ukulele has one G step that takes a low or a high G, then C, E and A', () => {
  const steps = guideSteps(byId('ukulele-standard'));
  expect(steps.map((s) => s.label)).toEqual(['G', 'C', 'E', 'A']);
  expect(Math.abs(cents(midiToHz(55), steps[0]))).toBeLessThan(0.01);
  expect(Math.abs(cents(midiToHz(67), steps[0]))).toBeLessThan(0.01);
  expect(cents(midiToHz(67) * 1.01, steps[0])).toBeGreaterThan(10);
});

test('counts as tuned only after staying in tune for the hold time', () => {
  const hold = createHoldDetector(700, 5);
  expect(hold.push(2, 1000)).toBe(false);
  expect(hold.push(-1, 1400)).toBe(false);
  expect(hold.push(1, 1750)).toBe(true);
});

test('an out of tune reading starts the count again', () => {
  const hold = createHoldDetector(700, 5);
  hold.push(2, 1000);
  expect(hold.push(12, 1400)).toBe(false);
  expect(hold.push(1, 1500)).toBe(false);
  expect(hold.push(1, 2300)).toBe(true);
});

test('a long gap between readings starts the count again', () => {
  const hold = createHoldDetector(700, 5);
  hold.push(1, 1000);
  expect(hold.push(1, 3000)).toBe(false);
});
