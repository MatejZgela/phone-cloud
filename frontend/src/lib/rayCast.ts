export interface Point {
  readonly x: number;
  readonly y: number;
}

// Concave construction site polygon (SVG viewBox 280x160)
export const SITE_POLYGON: readonly Point[] = [
  { x: 42, y: 26 },
  { x: 224, y: 22 },
  { x: 238, y: 126 },
  { x: 158, y: 128 },
  { x: 146, y: 74 }, // concave notch
  { x: 108, y: 78 },
  { x: 100, y: 132 },
  { x: 36, y: 120 },
];

export function evaluateRayCast(
  pt: Point,
  polygon: readonly Point[] = SITE_POLYGON,
): { inside: boolean; intersections: Point[] } {
  let inside = false;
  const intersections: Point[] = [];
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    const crossesY = a.y > pt.y !== b.y > pt.y;
    if (!crossesY) continue;
    const intersectX = ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x;
    if (pt.x < intersectX) {
      inside = !inside;
      intersections.push({ x: intersectX, y: pt.y });
    }
  }
  return { inside, intersections };
}
