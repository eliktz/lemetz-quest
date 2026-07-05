import type { Polygon } from '../../engine/types';

/** Axis-aligned rectangle as a polygon (x, y = top-left corner). */
export function rect(x: number, y: number, w: number, h: number): Polygon {
  return [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
}
