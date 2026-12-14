import { createPitchStabilizer } from './pitchStabilizer';

const at = (frequencyHz: number, timestamp: number) => ({ frequencyHz, timestamp });

test('passes a reading only after three agree', () => {
  const stabilizer = createPitchStabilizer();
  expect(stabilizer.push(at(110, 0))).toBeNull();
  expect(stabilizer.push(at(110.2, 0.1))).toBeNull();
  expect(stabilizer.push(at(109.9, 0.2))?.frequencyHz).toBe(110);
});

test('holds back a stray reading', () => {
  const stabilizer = createPitchStabilizer();
  [at(110, 0), at(110, 0.1), at(110, 0.2)].forEach((r) => stabilizer.push(r));
  expect(stabilizer.push(at(247, 0.3))).toBeNull();
});

test('a gap starts the count again', () => {
  const stabilizer = createPitchStabilizer();
  stabilizer.push(at(110, 0));
  stabilizer.push(at(110, 0.1));
  expect(stabilizer.push(at(110, 2))).toBeNull();
});

test('reset forgets earlier readings', () => {
  const stabilizer = createPitchStabilizer();
  stabilizer.push(at(110, 0));
  stabilizer.push(at(110, 0.1));
  stabilizer.reset();
  expect(stabilizer.push(at(110, 0.2))).toBeNull();
});
