import { arrowPentagon, regularPentagon, meanderPath } from './shapes';

test('the wide pentagon has five corners that stay inside its box', () => {
  const points = arrowPentagon(300, 60, 2);
  expect(points).toHaveLength(5);
  points.forEach((p) => {
    expect(p.x).toBeGreaterThanOrEqual(2);
    expect(p.x).toBeLessThanOrEqual(298);
    expect(p.y).toBeGreaterThanOrEqual(2);
    expect(p.y).toBeLessThanOrEqual(58);
  });
});

test('the regular pentagon has five corners that stay inside 100 by 100', () => {
  const points = regularPentagon(3);
  expect(points).toHaveLength(5);
  points.forEach((p) => {
    expect(p.x).toBeGreaterThan(0);
    expect(p.x).toBeLessThan(100);
    expect(p.y).toBeGreaterThan(0);
    expect(p.y).toBeLessThan(100);
  });
});

test('the border path has one hook for each repeat', () => {
  const hooks = meanderPath(4, 3).match(/V/g) ?? [];
  expect(hooks).toHaveLength(4 * 3);
});
