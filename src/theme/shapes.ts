// Corner points for the pentagon shapes.

export type Point = { x: number; y: number };

export function toPoints(points: Point[]): string {
  return points.map((p) => `${p.x},${p.y}`).join(' ');
}

/**
 * A wide pentagon: a rectangle whose right end comes to a point. `inset` keeps
 * the outline's own thickness inside the box.
 */
export function arrowPentagon(width: number, height: number, inset: number): Point[] {
  const tip = Math.min(height * 0.4, width / 3);
  return [
    { x: inset, y: inset },
    { x: width - inset - tip, y: inset },
    { x: width - inset, y: height / 2 },
    { x: width - inset - tip, y: height - inset },
    { x: inset, y: height - inset },
  ];
}

/** A regular pentagon, point up, in a 100 by 100 box. */
export function regularPentagon(inset: number): Point[] {
  const cx = 50;
  const cy = 54;
  const radius = 50 - inset;
  return [0, 1, 2, 3, 4].map((i) => {
    const angle = (-90 + i * 72) * (Math.PI / 180);
    return { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) };
  });
}

/**
 * One repeat of a Greek key border, drawn between a top and bottom rule.
 * Units are the line spacing; the cell is 6 wide and 5 tall.
 */
export const MEANDER_CELL_WIDTH = 6;
export const MEANDER_CELL_HEIGHT = 5;

export function meanderPath(cells: number, unit: number): string {
  const u = (value: number) => value * unit;
  let path = `M0,${u(0)} H${u(cells * MEANDER_CELL_WIDTH)} M0,${u(5)} H${u(cells * MEANDER_CELL_WIDTH)}`;
  for (let i = 0; i < cells; i++) {
    const x = i * MEANDER_CELL_WIDTH;
    path += ` M${u(x)},${u(5)} V${u(1)} H${u(x + 5)} V${u(4)} H${u(x + 2)} V${u(2)} H${u(x + 3)}`;
  }
  return path;
}
