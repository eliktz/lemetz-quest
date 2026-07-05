/** Polygon helpers for walk areas and hotspots. */
import type { Polygon, Vec2 } from './types';

export function pointInPolygon(x: number, y: number, poly: Polygon): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const intersects = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function closestPointOnSegment(px: number, py: number, a: Vec2, b: Vec2): Vec2 {
  const [ax, ay] = a;
  const [bx, by] = b;
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return [ax, ay];
  let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return [ax + t * dx, ay + t * dy];
}

/** Nearest point inside (or on the edge of) the polygon. */
export function clampToPolygon(x: number, y: number, poly: Polygon): Vec2 {
  if (pointInPolygon(x, y, poly)) return [x, y];
  let best: Vec2 = poly[0];
  let bestDistSq = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const [cx, cy] = closestPointOnSegment(x, y, a, b);
    const dSq = (cx - x) ** 2 + (cy - y) ** 2;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = [cx, cy];
    }
  }
  // Nudge slightly toward polygon centroid so the point is strictly inside.
  const [cx, cy] = polygonCentroid(poly);
  const nx = best[0] + (cx - best[0]) * 0.02;
  const ny = best[1] + (cy - best[1]) * 0.02;
  return [nx, ny];
}

export function polygonCentroid(poly: Polygon): Vec2 {
  let sx = 0;
  let sy = 0;
  for (const [x, y] of poly) {
    sx += x;
    sy += y;
  }
  return [sx / poly.length, sy / poly.length];
}

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}
