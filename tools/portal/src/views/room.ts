/** Room inspector: view + geometry editing + validate/save. */
import { putGeometry, postValidate } from '../api';
import { clear, field, h, numberInput, selectInput } from '../dom';
import { CanvasEditor, type EditorMarker, type EditorShape } from '../canvasEditor';
import { renderValidateResult, renderWriteResult } from '../resultBox';
import { firstSay, preview } from '../scriptSummary';
import { snapshot } from '../store';
import { setStatus } from '../statusbar';
import type { AppContext } from '../app';
import type { GeometryPatch, Polygon, RoomDef, ScriptStep, Vec2 } from '../../shared/api';

// HotspotDef/ExitDef are not re-exported by shared/api; derive from RoomDef.
type Hotspot = RoomDef['hotspots'][number];
type Exit = RoomDef['exits'][number];

interface DepthScale {
  yTop: number;
  scaleTop: number;
  yBottom: number;
  scaleBottom: number;
}

/** Editable working copy of a room's geometry. */
interface WorkingGeom {
  walkArea: Polygon;
  hotspots: { id: string; nameHe: string; polygon: Polygon; walkTo?: Vec2 }[];
  exits: { id: string; nameHe: string; polygon: Polygon; walkTo: Vec2 }[];
  depthScale: DepthScale;
}

const ACTOR_COLORS: Record<string, string> = {
  yonatan: '#ff9a52',
  panda: '#ffd76e',
  lemetz: '#c9a6ff',
};

export class RoomView {
  readonly element: HTMLElement;
  private editor: CanvasEditor;
  private select: HTMLElement;
  private shapeList: HTMLElement;
  private scriptList: HTMLElement;
  private depthPanel: HTMLElement;
  private resultBox: HTMLElement;
  private app: AppContext;

  private roomId: string | null = null;
  private original: string = '';
  private working: WorkingGeom | null = null;

  constructor(app: AppContext) {
    this.app = app;
    this.editor = new CanvasEditor({
      width: 900,
      onShapeChange: (id, poly, walkTo) => this.onShapeChange(id, poly, walkTo),
      onSelect: (id) => this.highlightShape(id),
    });
    this.select = h('span', { class: 'room-select-host' });
    this.shapeList = h('div', { class: 'shape-list' });
    this.scriptList = h('div', { class: 'script-summary' });
    this.depthPanel = h('div', { class: 'depth-panel' });
    this.resultBox = h('div', { class: 'result-box', hidden: true });

    const toolbar = h(
      'div',
      { class: 'room-toolbar' },
      field('חדר', this.select),
      h('span', { class: 'grow' }),
      h('button', { class: 'btn ghost', onclick: () => this.validate() }, 'בדיקת טיפוסים'),
      h('button', { class: 'btn primary', onclick: () => this.save() }, 'שמור גיאומטריה'),
    );

    this.element = h(
      'div',
      { class: 'view room' },
      toolbar,
      h(
        'div',
        { class: 'room-grid' },
        h('div', { class: 'room-canvas-col' }, this.editor.element, this.depthPanel, this.resultBox),
        h(
          'aside',
          { class: 'room-side' },
          h('h3', null, 'מצולעים (לחצו לעריכה)'),
          h('p', { class: 'muted small' }, 'גרירת נקודה · דאבל-קליק על קו = הוספה · קליק ימני = מחיקה'),
          this.shapeList,
          h('h3', null, 'סקריפטים באזורים'),
          this.scriptList,
        ),
      ),
    );
  }

  onShow(): void {
    this.editor.redraw();
  }

  onData(): void {
    const snap = snapshot();
    if (!snap) return;
    const rooms = Object.values(snap.content.rooms);
    const options = rooms.map((r) => ({ value: r.id, label: `${r.nameHe} (${r.id})` }));
    const current = this.roomId && snap.content.rooms[this.roomId] ? this.roomId : rooms[0]?.id ?? null;
    clear(this.select);
    this.select.append(selectInput(options, current ?? '', (v) => this.loadRoom(v)));
    if (current) this.loadRoom(current);
  }

  /** Public: focus a specific room (used by the flow-map card click). */
  focusRoom(roomId: string): void {
    const snap = snapshot();
    if (!snap || !snap.content.rooms[roomId]) return;
    this.roomId = roomId;
    this.onData();
  }

  // ------------------------------------------------------------- load room

  private loadRoom(roomId: string): void {
    const snap = snapshot();
    const room = snap?.content.rooms[roomId];
    if (!room) return;
    this.roomId = roomId;
    this.working = cloneGeom(room);
    this.original = JSON.stringify(geomSnapshot(this.working));
    this.hideResult();

    this.editor.setBackground(snap ? snap.backgroundUrls[roomId] ?? null : null);
    this.editor.setShapes(this.buildShapes());
    this.editor.setMarkers(this.buildMarkers(room));
    this.editor.select(null);
    this.renderShapeList();
    this.renderDepthPanel();
    this.renderScriptSummary(room);
  }

  private buildShapes(): EditorShape[] {
    const w = this.working;
    if (!w) return [];
    const shapes: EditorShape[] = [{ id: '__walk__', kind: 'walk', label: 'אזור הליכה', polygon: w.walkArea }];
    for (const hs of w.hotspots) {
      shapes.push({ id: `hs:${hs.id}`, kind: 'hotspot', label: hs.nameHe, polygon: hs.polygon, walkTo: hs.walkTo });
    }
    for (const ex of w.exits) {
      shapes.push({ id: `ex:${ex.id}`, kind: 'exit', label: ex.nameHe, polygon: ex.polygon, walkTo: ex.walkTo });
    }
    return shapes;
  }

  private buildMarkers(room: RoomDef): EditorMarker[] {
    return room.actors.map((a, i) => ({
      id: `actor:${a.actorId}:${i}`,
      label: actorName(a.actorId),
      pos: [a.x, a.y] as Vec2,
      color: ACTOR_COLORS[a.actorId] ?? '#8ab4ff',
      draggable: false,
    }));
  }

  // ---------------------------------------------------------- editor sync

  private onShapeChange(id: string, poly: Polygon, walkTo?: Vec2): void {
    const w = this.working;
    if (!w) return;
    if (id === '__walk__') {
      w.walkArea = poly;
    } else if (id.startsWith('hs:')) {
      const hs = w.hotspots.find((x) => x.id === id.slice(3));
      if (hs) {
        hs.polygon = poly;
        if (walkTo) hs.walkTo = walkTo;
      }
    } else if (id.startsWith('ex:')) {
      const ex = w.exits.find((x) => x.id === id.slice(3));
      if (ex) {
        ex.polygon = poly;
        if (walkTo) ex.walkTo = walkTo;
      }
    }
    this.markDirty();
  }

  private markDirty(): void {
    if (!this.working) return;
    const dirty = JSON.stringify(geomSnapshot(this.working)) !== this.original;
    setStatus(dirty ? 'יש שינויים שלא נשמרו.' : 'אין שינויים.', dirty ? 'info' : 'ok');
  }

  // ---------------------------------------------------------- side lists

  private renderShapeList(): void {
    clear(this.shapeList);
    const w = this.working;
    if (!w) return;
    const rows: { id: string; label: string; cls: string }[] = [
      { id: '__walk__', label: 'אזור הליכה', cls: 'walk' },
      ...w.hotspots.map((hs) => ({ id: `hs:${hs.id}`, label: hs.nameHe, cls: 'hotspot' })),
      ...w.exits.map((ex) => ({ id: `ex:${ex.id}`, label: ex.nameHe, cls: 'exit' })),
    ];
    for (const row of rows) {
      const btn = h(
        'button',
        {
          class: `shape-item ${row.cls}`,
          'data-id': row.id,
          onclick: () => {
            this.editor.select(row.id);
            this.highlightShape(row.id);
          },
        },
        h('span', { class: `shape-dot ${row.cls}` }),
        row.label,
      );
      this.shapeList.append(btn);
    }
  }

  private highlightShape(id: string | null): void {
    this.shapeList.querySelectorAll('.shape-item').forEach((el) => {
      el.classList.toggle('active', el.getAttribute('data-id') === id);
    });
  }

  private renderDepthPanel(): void {
    clear(this.depthPanel);
    const w = this.working;
    if (!w) return;
    const d = w.depthScale;
    const mk = (label: string, get: () => number, set: (v: number) => void): HTMLElement =>
      field(
        label,
        numberInput(get(), (v) => {
          set(v);
          this.markDirty();
        }, { step: '0.01' }),
      );
    this.depthPanel.append(
      h('h4', null, 'עומק (depthScale)'),
      h(
        'div',
        { class: 'depth-row' },
        mk('yTop', () => d.yTop, (v) => (d.yTop = v)),
        mk('scaleTop', () => d.scaleTop, (v) => (d.scaleTop = v)),
        mk('yBottom', () => d.yBottom, (v) => (d.yBottom = v)),
        mk('scaleBottom', () => d.scaleBottom, (v) => (d.scaleBottom = v)),
      ),
    );
  }

  private renderScriptSummary(room: RoomDef): void {
    clear(this.scriptList);
    if (room.hotspots.length === 0) {
      this.scriptList.append(h('p', { class: 'muted' }, 'אין אזורים.'));
      return;
    }
    for (const hs of room.hotspots) {
      this.scriptList.append(h('div', { class: 'summary-card' }, h('div', { class: 'summary-name' }, hs.nameHe), ...verbRows(hs)));
    }
  }

  // ---------------------------------------------------------------- save

  private buildPatch(): GeometryPatch {
    const w = this.working;
    const snap = snapshot();
    const room = snap && this.roomId ? snap.content.rooms[this.roomId] : undefined;
    const patch: GeometryPatch = {};
    if (!w || !room) return patch;

    if (JSON.stringify(w.walkArea) !== JSON.stringify(room.walkArea)) patch.walkArea = w.walkArea;

    const hotspots: NonNullable<GeometryPatch['hotspots']> = {};
    for (const hs of w.hotspots) {
      const orig = room.hotspots.find((o) => o.id === hs.id);
      const part: { polygon?: Polygon; walkTo?: Vec2 } = {};
      if (!orig || JSON.stringify(hs.polygon) !== JSON.stringify(orig.polygon)) part.polygon = hs.polygon;
      if (hs.walkTo && JSON.stringify(hs.walkTo) !== JSON.stringify(orig?.walkTo)) part.walkTo = hs.walkTo;
      if (part.polygon || part.walkTo) hotspots[hs.id] = part;
    }
    if (Object.keys(hotspots).length) patch.hotspots = hotspots;

    const exits: NonNullable<GeometryPatch['exits']> = {};
    for (const ex of w.exits) {
      const orig = room.exits.find((o) => o.id === ex.id);
      const part: { polygon?: Polygon; walkTo?: Vec2 } = {};
      if (!orig || JSON.stringify(ex.polygon) !== JSON.stringify(orig.polygon)) part.polygon = ex.polygon;
      if (JSON.stringify(ex.walkTo) !== JSON.stringify(orig?.walkTo)) part.walkTo = ex.walkTo;
      if (part.polygon || part.walkTo) exits[ex.id] = part;
    }
    if (Object.keys(exits).length) patch.exits = exits;

    if (JSON.stringify(w.depthScale) !== JSON.stringify(depthOf(room))) patch.depthScale = w.depthScale;
    return patch;
  }

  private async save(): Promise<void> {
    if (!this.roomId || !this.working) return;
    const patch = this.buildPatch();
    if (Object.keys(patch).length === 0) {
      setStatus('אין שינויים לשמירה.', 'info');
      return;
    }
    setStatus('שומר גיאומטריה…', 'info');
    try {
      const result = await putGeometry(this.roomId, patch);
      renderWriteResult(this.resultBox, result);
      this.resultBox.hidden = false;
      if (result.ok) {
        setStatus(`נשמר: ${result.files.join(', ')}`, 'ok');
        await this.app.refresh();
      } else {
        setStatus('שמירה נכשלה — ראו שגיאות.', 'err');
      }
    } catch (err) {
      setStatus(errText(err), 'err');
    }
  }

  private async validate(): Promise<void> {
    setStatus('בודק טיפוסים…', 'info');
    try {
      const result = await postValidate();
      renderValidateResult(this.resultBox, result);
      this.resultBox.hidden = false;
      setStatus(result.ok ? 'הטיפוסים תקינים.' : 'נמצאו שגיאות טיפוסים.', result.ok ? 'ok' : 'err');
    } catch (err) {
      setStatus(errText(err), 'err');
    }
  }

  private hideResult(): void {
    this.resultBox.hidden = true;
    clear(this.resultBox);
  }
}

// ------------------------------------------------------------------ helpers

function verbRows(hs: Hotspot): HTMLElement[] {
  const rows: HTMLElement[] = [];
  const add = (verb: string, steps: ScriptStep[] | undefined): void => {
    if (!steps) return;
    rows.push(h('div', { class: 'summary-verb' }, h('span', { class: 'verb-tag' }, verb), preview(firstSay(steps))));
  };
  add('הסתכל', hs.look);
  add('השתמש', hs.use);
  add('דבר', hs.talk);
  if (hs.useItem) {
    for (const [item, steps] of Object.entries(hs.useItem)) add(`חפץ:${item}`, steps);
  }
  if (rows.length === 0) rows.push(h('div', { class: 'summary-verb muted' }, 'אין סקריפט'));
  return rows;
}

function actorName(actorId: string): string {
  const snap = snapshot();
  return snap?.content.actors[actorId]?.nameHe ?? actorId;
}

function depthOf(room: RoomDef): DepthScale {
  return {
    yTop: room.depthScale.yTop,
    scaleTop: room.depthScale.scaleTop,
    yBottom: room.depthScale.yBottom,
    scaleBottom: room.depthScale.scaleBottom,
  };
}

function cloneGeom(room: RoomDef): WorkingGeom {
  return {
    walkArea: clonePoly(room.walkArea),
    hotspots: room.hotspots.map((hs: Hotspot) => ({
      id: hs.id,
      nameHe: hs.nameHe,
      polygon: clonePoly(hs.polygon),
      walkTo: hs.walkTo ? ([hs.walkTo[0], hs.walkTo[1]] as Vec2) : undefined,
    })),
    exits: room.exits.map((ex: Exit) => ({
      id: ex.id,
      nameHe: ex.nameHe,
      polygon: clonePoly(ex.polygon),
      walkTo: [ex.walkTo[0], ex.walkTo[1]] as Vec2,
    })),
    depthScale: depthOf(room),
  };
}

function clonePoly(poly: Polygon): Polygon {
  return poly.map((p) => [p[0], p[1]] as Vec2);
}

/** Comparable snapshot of geometry for dirty-checking. */
function geomSnapshot(w: WorkingGeom): unknown {
  return {
    walkArea: w.walkArea,
    hotspots: w.hotspots.map((hs) => ({ id: hs.id, polygon: hs.polygon, walkTo: hs.walkTo })),
    exits: w.exits.map((ex) => ({ id: ex.id, polygon: ex.polygon, walkTo: ex.walkTo })),
    depthScale: w.depthScale,
  };
}

function errText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
