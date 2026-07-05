/**
 * Shared canvas geometry editor used by BOTH the room inspector and the
 * new-room wizard. Renders a 1280x720 game-space background with polygon
 * overlays (walk area / hotspots / exits) and marker points (actors, walkTo),
 * and supports: selecting a polygon, dragging its vertices, inserting a vertex
 * (double-click an edge), deleting a vertex (right-click, min 3 kept), dragging
 * walkTo/marker crosshairs, free-drawing a new polygon, and picking a point.
 *
 * All public coordinates are GAME coordinates (0..1280 x 0..720). The one and
 * only scale math lives in this file.
 */
import { h } from './dom';
import type { Polygon, Vec2 } from '../shared/api';

export const GAME_W = 1280;
export const GAME_H = 720;

export type ShapeKind = 'walk' | 'hotspot' | 'exit';

export interface EditorShape {
  id: string;
  kind: ShapeKind;
  label?: string;
  polygon: Polygon;
  walkTo?: Vec2;
  /** When false, vertices are drawn but not editable. Defaults true. */
  editable?: boolean;
}

export interface EditorMarker {
  id: string;
  label: string;
  pos: Vec2;
  color?: string;
  draggable?: boolean;
}

export interface CanvasEditorOptions {
  /** Display width in CSS px (height follows the 16:9 game aspect). */
  width?: number;
  onShapeChange?: (id: string, polygon: Polygon, walkTo?: Vec2) => void;
  onMarkerChange?: (id: string, pos: Vec2) => void;
  onSelect?: (id: string | null) => void;
  onCoord?: (p: Vec2 | null) => void;
}

const KIND_COLORS: Record<ShapeKind, { stroke: string; fill: string }> = {
  walk: { stroke: '#5fd08a', fill: 'rgba(95, 208, 138, 0.15)' },
  hotspot: { stroke: '#dfa848', fill: 'rgba(223, 168, 72, 0.12)' },
  exit: { stroke: '#e5675f', fill: 'rgba(229, 103, 95, 0.14)' },
};

type Mode =
  | { t: 'idle' }
  | { t: 'draw'; points: Vec2[]; done: (poly: Polygon) => void; cancel?: () => void }
  | { t: 'pick'; pick: (p: Vec2) => void; cancel?: () => void };

type Drag =
  | { t: 'vertex'; shapeId: string; index: number }
  | { t: 'walkTo'; shapeId: string }
  | { t: 'marker'; markerId: string }
  | null;

export class CanvasEditor {
  readonly element: HTMLElement;
  private canvas: HTMLCanvasElement;
  private banner: HTMLElement;
  private coordEl: HTMLElement;
  private ctx: CanvasRenderingContext2D;
  private displayW: number;
  private displayH: number;

  private bg: HTMLImageElement | null = null;
  private shapes: EditorShape[] = [];
  private markers: EditorMarker[] = [];
  private selectedId: string | null = null;
  private mode: Mode = { t: 'idle' };
  private drag: Drag = null;
  private opts: CanvasEditorOptions;
  private ac = new AbortController();

  constructor(opts: CanvasEditorOptions = {}) {
    this.opts = opts;
    this.displayW = opts.width ?? 900;
    this.displayH = Math.round((this.displayW * GAME_H) / GAME_W);
    this.canvas = h('canvas', { class: 'ce-canvas' });
    this.banner = h('div', { class: 'ce-banner', hidden: true });
    this.coordEl = h('div', { class: 'ce-coord' }, '—');
    this.element = h('div', { class: 'canvas-editor' }, this.banner, this.canvas, this.coordEl);

    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas לא נתמך בדפדפן הזה');
    this.ctx = ctx;
    this.resizeBackingStore();
    this.bindEvents();
    this.redraw();
  }

  // ------------------------------------------------------------ public API

  setBackground(url: string | null): void {
    if (!url) {
      this.bg = null;
      this.redraw();
      return;
    }
    const img = new Image();
    img.onload = () => {
      if (this.bg === img) this.redraw();
    };
    img.src = url;
    this.bg = img;
    if (img.complete) this.redraw();
  }

  setShapes(shapes: EditorShape[]): void {
    this.shapes = shapes;
    this.redraw();
  }

  setMarkers(markers: EditorMarker[]): void {
    this.markers = markers;
    this.redraw();
  }

  select(id: string | null): void {
    this.selectedId = id;
    this.redraw();
  }

  get selected(): string | null {
    return this.selectedId;
  }

  /** Enter free-draw mode; `done` gets the finished polygon (>= 3 points). */
  startDraw(done: (poly: Polygon) => void, cancel?: () => void): void {
    this.mode = { t: 'draw', points: [], done, cancel };
    this.showBanner('ציירו מצולע: קליק להוספת נקודה, דאבל-קליק לסיום, Esc לביטול');
    this.redraw();
  }

  /** Enter single-point pick mode; `pick` gets the clicked game coordinate. */
  startPick(pick: (p: Vec2) => void, cancel?: () => void): void {
    this.mode = { t: 'pick', pick, cancel };
    this.showBanner('לחצו על נקודה במפה');
    this.redraw();
  }

  cancelMode(): void {
    if (this.mode.t === 'draw' && this.mode.cancel) this.mode.cancel();
    if (this.mode.t === 'pick' && this.mode.cancel) this.mode.cancel();
    this.mode = { t: 'idle' };
    this.hideBanner();
    this.redraw();
  }

  get busy(): boolean {
    return this.mode.t !== 'idle';
  }

  destroy(): void {
    this.ac.abort();
    this.element.remove();
  }

  // ---------------------------------------------------------------- layout

  private resizeBackingStore(): void {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(this.displayW * dpr);
    this.canvas.height = Math.round(this.displayH * dpr);
    this.canvas.style.width = `${this.displayW}px`;
    this.canvas.style.aspectRatio = `${GAME_W} / ${GAME_H}`;
  }

  private get s(): number {
    // Backing pixels per game unit.
    return this.canvas.width / GAME_W;
  }

  private toGame(clientX: number, clientY: number): Vec2 {
    const r = this.canvas.getBoundingClientRect();
    const gx = ((clientX - r.left) / r.width) * GAME_W;
    const gy = ((clientY - r.top) / r.height) * GAME_H;
    return [clamp(gx, 0, GAME_W), clamp(gy, 0, GAME_H)];
  }

  // ------------------------------------------------------------ event wiring

  private bindEvents(): void {
    const on = { signal: this.ac.signal };
    this.canvas.addEventListener('pointerdown', (e) => this.onPointerDown(e), on);
    this.canvas.addEventListener('pointermove', (e) => this.onPointerMove(e), on);
    // Pointer capture (set on drag start) routes pointerup to the canvas even
    // when released outside it, so we avoid a per-editor window listener.
    this.canvas.addEventListener('pointerup', (e) => this.onPointerUp(e), on);
    this.canvas.addEventListener('dblclick', (e) => this.onDblClick(e), on);
    this.canvas.addEventListener('contextmenu', (e) => this.onContextMenu(e), on);
    this.canvas.addEventListener(
      'pointerleave',
      () => {
        this.coordEl.textContent = '—';
        this.opts.onCoord?.(null);
      },
      on,
    );
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape' && this.mode.t !== 'idle') this.cancelMode();
      },
      on,
    );
  }

  private onPointerDown(e: PointerEvent): void {
    if (e.button === 2) return; // right-click handled by contextmenu
    const p = this.toGame(e.clientX, e.clientY);

    if (this.mode.t === 'draw') {
      this.mode.points.push(p);
      this.redraw();
      return;
    }
    if (this.mode.t === 'pick') {
      const pick = this.mode.pick;
      this.mode = { t: 'idle' };
      this.hideBanner();
      pick(p);
      this.redraw();
      return;
    }

    const tol = this.hitTol();
    const shape = this.selectedShape();
    if (shape && shape.editable !== false) {
      const vi = nearestVertex(shape.polygon, p, tol);
      if (vi >= 0) {
        this.drag = { t: 'vertex', shapeId: shape.id, index: vi };
        this.canvas.setPointerCapture(e.pointerId);
        return;
      }
      if (shape.walkTo && dist(shape.walkTo, p) <= tol) {
        this.drag = { t: 'walkTo', shapeId: shape.id };
        this.canvas.setPointerCapture(e.pointerId);
        return;
      }
    }

    const marker = this.markerAt(p, tol);
    if (marker && marker.draggable !== false) {
      this.drag = { t: 'marker', markerId: marker.id };
      this.canvas.setPointerCapture(e.pointerId);
      return;
    }

    // Otherwise: select the topmost shape under the cursor.
    const hit = this.shapeAt(p);
    this.selectedId = hit ? hit.id : null;
    this.opts.onSelect?.(this.selectedId);
    this.redraw();
  }

  private onPointerMove(e: PointerEvent): void {
    const p = this.toGame(e.clientX, e.clientY);
    this.coordEl.textContent = `x: ${Math.round(p[0])}  y: ${Math.round(p[1])}`;
    this.opts.onCoord?.(p);

    if (this.mode.t === 'draw') {
      this.redraw(p);
      return;
    }
    if (!this.drag) return;

    if (this.drag.t === 'vertex') {
      const shape = this.shapeById(this.drag.shapeId);
      if (shape) shape.polygon[this.drag.index] = [Math.round(p[0]), Math.round(p[1])];
    } else if (this.drag.t === 'walkTo') {
      const shape = this.shapeById(this.drag.shapeId);
      if (shape) shape.walkTo = [Math.round(p[0]), Math.round(p[1])];
    } else if (this.drag.t === 'marker') {
      const m = this.markerById(this.drag.markerId);
      if (m) m.pos = [Math.round(p[0]), Math.round(p[1])];
    }
    this.redraw();
  }

  private onPointerUp(e: PointerEvent): void {
    if (!this.drag) return;
    try {
      this.canvas.releasePointerCapture(e.pointerId);
    } catch {
      /* pointer may not be captured */
    }
    if (this.drag.t === 'vertex' || this.drag.t === 'walkTo') {
      const shape = this.shapeById(this.drag.shapeId);
      if (shape) this.opts.onShapeChange?.(shape.id, shape.polygon, shape.walkTo);
    } else if (this.drag.t === 'marker') {
      const m = this.markerById(this.drag.markerId);
      if (m) this.opts.onMarkerChange?.(m.id, m.pos);
    }
    this.drag = null;
  }

  private onDblClick(e: MouseEvent): void {
    e.preventDefault();
    if (this.mode.t === 'draw') {
      // Two pointerdowns already fired for this dbl; drop the extra point.
      const pts = this.mode.points.slice(0, -1);
      const done = this.mode.done;
      if (pts.length >= 3) {
        this.mode = { t: 'idle' };
        this.hideBanner();
        done(pts);
      }
      this.redraw();
      return;
    }
    // Insert a vertex on the nearest edge of the selected polygon.
    const shape = this.selectedShape();
    if (!shape || shape.editable === false) return;
    const p = this.toGame(e.clientX, e.clientY);
    const ins = nearestEdgeInsertion(shape.polygon, p, this.hitTol() * 2);
    if (ins) {
      shape.polygon.splice(ins.index, 0, [Math.round(p[0]), Math.round(p[1])]);
      this.opts.onShapeChange?.(shape.id, shape.polygon, shape.walkTo);
      this.redraw();
    }
  }

  private onContextMenu(e: MouseEvent): void {
    const shape = this.selectedShape();
    if (!shape || shape.editable === false) return;
    const p = this.toGame(e.clientX, e.clientY);
    const vi = nearestVertex(shape.polygon, p, this.hitTol());
    if (vi >= 0 && shape.polygon.length > 3) {
      e.preventDefault();
      shape.polygon.splice(vi, 1);
      this.opts.onShapeChange?.(shape.id, shape.polygon, shape.walkTo);
      this.redraw();
    }
  }

  private hitTol(): number {
    return (12 * GAME_W) / this.displayW; // ~12 screen px in game units
  }

  // ---------------------------------------------------------------- queries

  private selectedShape(): EditorShape | undefined {
    return this.selectedId ? this.shapeById(this.selectedId) : undefined;
  }
  private shapeById(id: string): EditorShape | undefined {
    return this.shapes.find((s) => s.id === id);
  }
  private markerById(id: string): EditorMarker | undefined {
    return this.markers.find((m) => m.id === id);
  }
  private shapeAt(p: Vec2): EditorShape | undefined {
    // Topmost = last drawn = search reversed, prefer non-walk shapes.
    for (let i = this.shapes.length - 1; i >= 0; i--) {
      const s = this.shapes[i];
      if (s.kind !== 'walk' && pointInPolygon(p, s.polygon)) return s;
    }
    for (let i = this.shapes.length - 1; i >= 0; i--) {
      const s = this.shapes[i];
      if (s.kind === 'walk' && pointInPolygon(p, s.polygon)) return s;
    }
    return undefined;
  }
  private markerAt(p: Vec2, tol: number): EditorMarker | undefined {
    let best: EditorMarker | undefined;
    let bestD = tol;
    for (const m of this.markers) {
      const d = dist(m.pos, p);
      if (d <= bestD) {
        best = m;
        bestD = d;
      }
    }
    return best;
  }

  // --------------------------------------------------------------- drawing

  redraw(preview?: Vec2): void {
    const ctx = this.ctx;
    const s = this.s;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.clearRect(0, 0, GAME_W, GAME_H);

    if (this.bg && this.bg.complete && this.bg.naturalWidth > 0) {
      ctx.drawImage(this.bg, 0, 0, GAME_W, GAME_H);
    } else {
      ctx.fillStyle = '#241505';
      ctx.fillRect(0, 0, GAME_W, GAME_H);
    }

    for (const shape of this.shapes) this.drawShape(shape);
    for (const m of this.markers) this.drawMarker(m);
    if (this.mode.t === 'draw') this.drawDraft(this.mode.points, preview);
  }

  private drawShape(shape: EditorShape): void {
    const ctx = this.ctx;
    const { stroke, fill } = KIND_COLORS[shape.kind];
    const selected = shape.id === this.selectedId;
    const poly = shape.polygon;
    if (poly.length < 2) return;

    ctx.beginPath();
    ctx.moveTo(poly[0][0], poly[0][1]);
    for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = this.px(selected ? 3 : 2);
    ctx.strokeStyle = stroke;
    ctx.stroke();

    if (shape.label) {
      const c = centroid(poly);
      this.label(shape.label, c[0], c[1], stroke);
    }
    if (selected) {
      for (const v of poly) this.handle(v[0], v[1], stroke);
    }
    if (shape.walkTo) this.crosshair(shape.walkTo[0], shape.walkTo[1], stroke);
  }

  private drawMarker(m: EditorMarker): void {
    const ctx = this.ctx;
    const color = m.color ?? '#8ab4ff';
    ctx.beginPath();
    ctx.arc(m.pos[0], m.pos[1], this.px(9), 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.85;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = this.px(2);
    ctx.strokeStyle = '#140a04';
    ctx.stroke();
    this.label(m.label, m.pos[0], m.pos[1] - this.px(16), color);
  }

  private drawDraft(points: Vec2[], preview?: Vec2): void {
    const ctx = this.ctx;
    const pts = preview ? [...points, preview] : points;
    if (pts.length === 0) return;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.lineWidth = this.px(2);
    ctx.strokeStyle = '#ffe9b3';
    ctx.setLineDash([this.px(8), this.px(6)]);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const v of points) this.handle(v[0], v[1], '#ffe9b3');
  }

  private handle(x: number, y: number, color: string): void {
    const ctx = this.ctx;
    const r = this.px(6);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#140a04';
    ctx.fill();
    ctx.lineWidth = this.px(2.5);
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  private crosshair(x: number, y: number, color: string): void {
    const ctx = this.ctx;
    const r = this.px(8);
    ctx.strokeStyle = color;
    ctx.lineWidth = this.px(2);
    ctx.beginPath();
    ctx.moveTo(x - r, y);
    ctx.lineTo(x + r, y);
    ctx.moveTo(x, y - r);
    ctx.lineTo(x, y + r);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.6, 0, Math.PI * 2);
    ctx.stroke();
  }

  private label(text: string, x: number, y: number, color: string): void {
    const ctx = this.ctx;
    ctx.font = `${this.px(15)}px 'Varela Round', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + this.px(10);
    ctx.fillStyle = 'rgba(20, 10, 4, 0.72)';
    roundRect(ctx, x - w / 2, y - this.px(11), w, this.px(22), this.px(5));
    ctx.fill();
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  /** Convert a screen-px size to game units so strokes look constant. */
  private px(screenPx: number): number {
    return (screenPx * GAME_W) / this.displayW;
  }

  private showBanner(text: string): void {
    this.banner.textContent = text;
    this.banner.hidden = false;
  }
  private hideBanner(): void {
    this.banner.hidden = true;
  }
}

// -------------------------------------------------------------- geometry utils

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function nearestVertex(poly: Polygon, p: Vec2, tol: number): number {
  let best = -1;
  let bestD = tol;
  for (let i = 0; i < poly.length; i++) {
    const d = dist(poly[i], p);
    if (d <= bestD) {
      best = i;
      bestD = d;
    }
  }
  return best;
}

function nearestEdgeInsertion(
  poly: Polygon,
  p: Vec2,
  tol: number,
): { index: number } | null {
  let best: { index: number } | null = null;
  let bestD = tol;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const d = pointSegmentDist(p, a, b);
    if (d <= bestD) {
      bestD = d;
      best = { index: i + 1 };
    }
  }
  return best;
}

function pointSegmentDist(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return dist(p, a);
  let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2;
  t = clamp(t, 0, 1);
  return dist(p, [a[0] + t * dx, a[1] + t * dy]);
}

export function pointInPolygon(p: Vec2, poly: Polygon): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect =
      yi > p[1] !== yj > p[1] &&
      p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function centroid(poly: Polygon): Vec2 {
  let x = 0;
  let y = 0;
  for (const v of poly) {
    x += v[0];
    y += v[1];
  }
  return [x / poly.length, y / poly.length];
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
