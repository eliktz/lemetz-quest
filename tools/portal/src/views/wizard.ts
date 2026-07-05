/** New-room wizard: builds a NewRoomRequest and POSTs it to /api/rooms. */
import { getArtManifest, postRoom } from '../api';
import {
  checkboxInput,
  clear,
  field,
  h,
  numberInput,
  selectInput,
  textInput,
  comboInput,
  type SelectOption,
} from '../dom';
import { CanvasEditor, type EditorMarker, type EditorShape } from '../canvasEditor';
import { ScriptBuilder, type BuilderContext } from '../scriptBuilder';
import { renderWriteResult } from '../resultBox';
import {
  actorOptions,
  backgroundUrl,
  backgroundUrlForKey,
  builderContext,
  knownFlags,
  musicKeys,
  roomList,
  snapshot,
  usedBackgroundKeys,
} from '../store';
import { setStatus } from '../statusbar';
import type { AppContext } from '../app';
import type {
  NewExit,
  NewHotspot,
  NewRoomRequest,
  Polygon,
  ScriptStep,
  Vec2,
} from '../../shared/api';

interface WizHotspot {
  id: string;
  nameHe: string;
  polygon: Polygon;
  walkTo?: Vec2;
  faceDir?: 'left' | 'right';
  defaultVerb?: 'look' | 'use' | 'talk';
  look: ScriptStep[];
  use: ScriptStep[];
  talk: ScriptStep[];
  useItem: { item: string; script: ScriptStep[] }[];
}

interface WizExit {
  id: string;
  nameHe: string;
  polygon: Polygon;
  walkTo?: Vec2;
  gotoRoom: string;
  gotoX: number;
  gotoY: number;
  enabledIfFlag?: string;
  lockedScript: ScriptStep[];
}

interface WizActor {
  actorId: string;
  x: number;
  y: number;
  dir?: 'left' | 'right';
  hidden: boolean;
  talk: ScriptStep[];
}

interface WizLink {
  enabled: boolean;
  roomId: string;
  exit: WizExit;
}

interface WizardState {
  id: string;
  background: string;
  music: string;
  walkArea: Polygon;
  depthScale: { yTop: number; scaleTop: number; yBottom: number; scaleBottom: number };
  hotspots: WizHotspot[];
  exits: WizExit[];
  actors: WizActor[];
  onEnter: ScriptStep[];
  link: WizLink;
}

function freshState(): WizardState {
  return {
    id: '',
    background: '',
    music: '',
    walkArea: [],
    depthScale: { yTop: 520, scaleTop: 0.65, yBottom: 700, scaleBottom: 1.0 },
    hotspots: [],
    exits: [],
    actors: [],
    onEnter: [],
    link: { enabled: false, roomId: '', exit: freshExit() },
  };
}

function freshExit(): WizExit {
  return { id: '', nameHe: '', polygon: [], gotoRoom: '', gotoX: 640, gotoY: 620, lockedScript: [] };
}
function freshHotspot(n: number): WizHotspot {
  return { id: `hotspot_${n}`, nameHe: '', polygon: [], look: [], use: [], talk: [], useItem: [] };
}

// Module-level so the form survives tab switches.
let state: WizardState = freshState();
let bgKeysExtra: string[] = [];

export class WizardView {
  readonly element: HTMLElement;
  private editor: CanvasEditor;
  private form: HTMLElement;
  private resultBox: HTMLElement;
  private app: AppContext;

  constructor(app: AppContext) {
    this.app = app;
    this.editor = new CanvasEditor({
      width: 820,
      onShapeChange: (id, poly, walkTo) => this.onShapeChange(id, poly, walkTo),
      onMarkerChange: (id, pos) => this.onMarkerChange(id, pos),
    });
    this.form = h('div', { class: 'wizard-form' });
    this.resultBox = h('div', { class: 'result-box', hidden: true });
    this.element = h(
      'div',
      { class: 'view wizard' },
      h(
        'div',
        { class: 'wizard-grid' },
        h('div', { class: 'wizard-canvas-col' }, h('h3', null, 'תצוגה חיה'), this.editor.element, this.resultBox),
        this.form,
      ),
    );
  }

  onShow(): void {
    this.editor.redraw();
  }

  onData(): void {
    void this.loadManifestBackgrounds();
    this.render();
  }

  private async loadManifestBackgrounds(): Promise<void> {
    try {
      const manifest = await getArtManifest();
      const ids = (manifest.entries ?? [])
        .filter((e) => e.kind === 'background' && e.id.startsWith('bg_'))
        .map((e) => e.id);
      bgKeysExtra = ids;
      this.render();
    } catch {
      /* manifest optional */
    }
  }

  // ---------------------------------------------------------- context

  private ctx(): BuilderContext {
    const base = builderContext();
    base.hotspots = state.hotspots.map((hs) => hs.id).filter(Boolean);
    base.rooms = [...new Set([state.id, ...base.rooms].filter(Boolean))];
    base.flags = [...new Set([...knownFlags(), `${state.id || 'room'}_intro_done`])].sort();
    return base;
  }

  private backgroundOptions(): SelectOption[] {
    const keys = [...new Set([...usedBackgroundKeys(), ...bgKeysExtra])].sort();
    return keys.map((k) => ({ value: k, label: k }));
  }

  // ---------------------------------------------------------- canvas sync

  private refreshCanvas(): void {
    this.editor.setBackground(state.background ? backgroundUrlForKey(state.background) : null);
    this.editor.setShapes(this.buildShapes());
    this.editor.setMarkers(this.buildMarkers());
  }

  private buildShapes(): EditorShape[] {
    const shapes: EditorShape[] = [];
    if (state.walkArea.length) shapes.push({ id: '__walk__', kind: 'walk', label: 'הליכה', polygon: state.walkArea });
    state.hotspots.forEach((hs, i) => {
      if (hs.polygon.length) shapes.push({ id: `hs:${i}`, kind: 'hotspot', label: hs.nameHe || hs.id, polygon: hs.polygon, walkTo: hs.walkTo });
    });
    state.exits.forEach((ex, i) => {
      if (ex.polygon.length) shapes.push({ id: `ex:${i}`, kind: 'exit', label: ex.nameHe || ex.id, polygon: ex.polygon, walkTo: ex.walkTo });
    });
    return shapes;
  }

  private buildMarkers(): EditorMarker[] {
    return state.actors.map((a, i) => ({
      id: `actor:${i}`,
      label: actorName(a.actorId),
      pos: [a.x, a.y] as Vec2,
      color: '#8ab4ff',
    }));
  }

  private onShapeChange(id: string, poly: Polygon, walkTo?: Vec2): void {
    if (id === '__walk__') {
      state.walkArea = poly;
    } else if (id.startsWith('hs:')) {
      const hs = state.hotspots[Number(id.slice(3))];
      if (hs) {
        hs.polygon = poly;
        if (walkTo) hs.walkTo = walkTo;
      }
    } else if (id.startsWith('ex:')) {
      const ex = state.exits[Number(id.slice(3))];
      if (ex) {
        ex.polygon = poly;
        if (walkTo) ex.walkTo = walkTo;
      }
    }
    this.touch();
  }

  private onMarkerChange(id: string, pos: Vec2): void {
    if (id.startsWith('actor:')) {
      const a = state.actors[Number(id.slice(6))];
      if (a) {
        a.x = pos[0];
        a.y = pos[1];
      }
    }
    this.touch();
  }

  /** Light change hook — refresh canvas without a full re-render. */
  private touch(): void {
    this.refreshCanvas();
  }

  // --------------------------------------------------------------- render

  private render(): void {
    clear(this.form);
    this.form.append(
      this.basicsSection(),
      this.walkAreaSection(),
      this.hotspotsSection(),
      this.exitsSection(),
      this.actorsSection(),
      this.onEnterSection(),
      this.linkSection(),
      this.jsonSection(),
      this.createSection(),
    );
    this.refreshCanvas();
  }

  private section(title: string, ...body: (HTMLElement | null)[]): HTMLElement {
    return h('section', { class: 'panel wz-section' }, h('h2', null, title), ...body.filter(Boolean).map((b) => b as HTMLElement));
  }

  // ------ basics
  private basicsSection(): HTMLElement {
    const idErr = h('span', { class: 'field-error', hidden: true });
    const idInput = textInput(state.id, (v) => {
      state.id = v;
      idErr.textContent = validId(v) ? '' : 'רק אותיות קטנות באנגלית, ספרות וקו תחתון (snake_case).';
      idErr.hidden = validId(v) || v === '';
    });
    const bg = selectInput([{ value: '', label: '— בחר רקע —' }, ...this.backgroundOptions()], state.background, (v) => {
      state.background = v;
      this.refreshCanvas();
    });
    const music = selectInput(
      [{ value: '', label: '— ללא —' }, ...musicKeys().map((m) => ({ value: m, label: m }))],
      state.music,
      (v) => (state.music = v),
    );
    return this.section(
      'בסיס',
      h('div', { class: 'grid-2' },
        field('מזהה חדר (snake_case)', idInput, 'שם הקובץ + המפתח. לדוגמה: attic'),
        idErr,
        field('רקע', bg),
        field('מוזיקה', music),
      ),
    );
  }

  // ------ walk area
  private walkAreaSection(): HTMLElement {
    const drawBtn = h('button', { class: 'btn', onclick: () => this.drawWalkArea() }, state.walkArea.length ? 'צייר מחדש אזור הליכה' : 'צייר אזור הליכה');
    const d = state.depthScale;
    const depth = h('div', { class: 'depth-row' },
      field('yTop', numberInput(d.yTop, (v) => (d.yTop = v), { step: '1' })),
      field('scaleTop', numberInput(d.scaleTop, (v) => (d.scaleTop = v), { step: '0.01' })),
      field('yBottom', numberInput(d.yBottom, (v) => (d.yBottom = v), { step: '1' })),
      field('scaleBottom', numberInput(d.scaleBottom, (v) => (d.scaleBottom = v), { step: '0.01' })),
    );
    return this.section('אזור הליכה ועומק', h('div', { class: 'row-actions' }, drawBtn), depth);
  }

  private drawWalkArea(): void {
    this.editor.startDraw((poly) => {
      state.walkArea = poly;
      this.render();
    });
  }

  // ------ hotspots
  private hotspotsSection(): HTMLElement {
    const host = h('div', { class: 'card-list' });
    state.hotspots.forEach((hs, i) => host.append(this.hotspotCard(hs, i)));
    const add = h('button', { class: 'btn ghost', onclick: () => {
      state.hotspots.push(freshHotspot(state.hotspots.length + 1));
      this.render();
    } }, '＋ הוסף אזור');
    return this.section('אזורים (Hotspots)', host, h('div', { class: 'row-actions' }, add));
  }

  private hotspotCard(hs: WizHotspot, i: number): HTMLElement {
    const head = cardHead(hs.nameHe || hs.id, () => {
      state.hotspots.splice(i, 1);
      this.render();
    });
    const idIn = textInput(hs.id, (v) => { hs.id = v; });
    const nameIn = textInput(hs.nameHe, (v) => { hs.nameHe = v; });
    const face = optSelect(['', 'left', 'right'], ['— ברירת מחדל —', 'שמאלה', 'ימינה'], hs.faceDir ?? '', (v) => {
      hs.faceDir = v ? (v as 'left' | 'right') : undefined;
    });
    const verb = optSelect(['', 'look', 'use', 'talk'], ['אוטומטי', 'הסתכל', 'השתמש', 'דבר'], hs.defaultVerb ?? '', (v) => {
      hs.defaultVerb = v ? (v as 'look' | 'use' | 'talk') : undefined;
    });
    const geom = h('div', { class: 'row-actions' },
      h('button', { class: 'btn small', onclick: () => this.editor.startDraw((p) => { hs.polygon = p; this.render(); }) }, hs.polygon.length ? 'צייר מצולע מחדש' : 'צייר מצולע'),
      h('button', { class: 'btn small', onclick: () => this.editor.startPick((p) => { hs.walkTo = p; this.render(); }) }, hs.walkTo ? `walkTo: ${hs.walkTo[0]},${hs.walkTo[1]}` : 'קבע walkTo'),
    );
    const scripts = h('div', { class: 'verb-scripts' },
      this.scriptBlock('הסתכל (look)', hs.look, (a) => (hs.look = a)),
      this.scriptBlock('השתמש (use)', hs.use, (a) => (hs.use = a)),
      this.scriptBlock('דבר (talk)', hs.talk, (a) => (hs.talk = a)),
      this.useItemBlock(hs),
    );
    return h('div', { class: 'edit-card' }, head,
      h('div', { class: 'grid-2' }, field('מזהה', idIn), field('שם עברי', nameIn), field('כיוון פנייה', face), field('פועל ברירת מחדל', verb)),
      geom, scripts,
    );
  }

  private useItemBlock(hs: WizHotspot): HTMLElement {
    const host = h('div', { class: 'useitem-list' });
    const rebuild = (): void => {
      clear(host);
      hs.useItem.forEach((entry, idx) => {
        const itemSel = comboInput(entry.item, itemOptions(), (v) => { entry.item = v; });
        const del = h('button', { class: 'sb-icon', title: 'מחק', onclick: () => { hs.useItem.splice(idx, 1); rebuild(); } }, '🗑');
        const sb = new ScriptBuilder(entry.script, this.ctx(), () => this.touch());
        host.append(h('div', { class: 'useitem-row' }, h('div', { class: 'useitem-head' }, field('חפץ', itemSel), del), sb.element));
      });
      host.append(h('button', { class: 'btn ghost small', onclick: () => { hs.useItem.push({ item: '', script: [] }); rebuild(); } }, '＋ שימוש בחפץ'));
    };
    rebuild();
    return h('div', { class: 'verb-block' }, h('h4', null, 'שימוש בחפצים (useItem)'), host);
  }

  // ------ exits
  private exitsSection(): HTMLElement {
    const host = h('div', { class: 'card-list' });
    state.exits.forEach((ex, i) => host.append(this.exitCard(ex, i)));
    const add = h('button', { class: 'btn ghost', onclick: () => {
      const ex = freshExit();
      ex.id = `to_${state.exits.length + 1}`;
      state.exits.push(ex);
      this.render();
    } }, '＋ הוסף יציאה');
    return this.section('יציאות (Exits)', host, h('div', { class: 'row-actions' }, add));
  }

  private exitCard(ex: WizExit, i: number): HTMLElement {
    const head = cardHead(ex.nameHe || ex.id, () => { state.exits.splice(i, 1); this.render(); });
    const idIn = textInput(ex.id, (v) => { ex.id = v; });
    const nameIn = textInput(ex.nameHe, (v) => { ex.nameHe = v; });
    const target = selectInput([{ value: '', label: '— חדר יעד —' }, ...roomOptions()], ex.gotoRoom, (v) => { ex.gotoRoom = v; this.render(); });
    const geom = h('div', { class: 'row-actions' },
      h('button', { class: 'btn small', onclick: () => this.editor.startDraw((p) => { ex.polygon = p; this.render(); }) }, ex.polygon.length ? 'צייר מצולע מחדש' : 'צייר מצולע'),
      h('button', { class: 'btn small', onclick: () => this.editor.startPick((p) => { ex.walkTo = p; this.render(); }) }, ex.walkTo ? `walkTo: ${ex.walkTo[0]},${ex.walkTo[1]}` : 'קבע walkTo'),
    );
    const spawn = this.spawnPicker(ex);
    const flag = comboInput(ex.enabledIfFlag ?? '', flagOptions(), (v) => { ex.enabledIfFlag = v || undefined; }, { placeholder: 'ללא נעילה' });
    const locked = this.scriptBlock('סקריפט כשנעול (lockedScript)', ex.lockedScript, (a) => (ex.lockedScript = a));
    return h('div', { class: 'edit-card' }, head,
      h('div', { class: 'grid-2' }, field('מזהה', idIn), field('שם עברי', nameIn), field('חדר יעד', target), field('פעיל אם דגל', flag)),
      geom, spawn, locked,
    );
  }

  /** Mini canvas to click a spawn point inside the TARGET room. */
  private spawnPicker(ex: WizExit): HTMLElement {
    const host = h('div', { class: 'mini-picker' });
    let prev: CanvasEditor | null = null;
    const rebuild = (): void => {
      prev?.destroy();
      clear(host);
      host.append(h('div', { class: 'field-label' }, `נקודת כניסה ביעד: x ${ex.gotoX}, y ${ex.gotoY}`));
      if (!ex.gotoRoom) {
        host.append(h('p', { class: 'muted small' }, 'בחרו חדר יעד כדי לסמן נקודת כניסה.'));
        return;
      }
      const mini = new CanvasEditor({ width: 380, onShapeChange: () => {}, onMarkerChange: () => {} });
      prev = mini;
      mini.setBackground(backgroundUrl(ex.gotoRoom) ?? backgroundUrlForKey(bgKeyOfRoom(ex.gotoRoom)));
      mini.setMarkers([{ id: 'spawn', label: 'כניסה', pos: [ex.gotoX, ex.gotoY], color: '#5fd08a', draggable: true }]);
      mini.startPick((p) => {
        ex.gotoX = p[0];
        ex.gotoY = p[1];
        rebuild();
      });
      host.append(mini.element, h('p', { class: 'muted small' }, 'לחצו על הרקע כדי לקבוע נקודת כניסה.'));
    };
    rebuild();
    return host;
  }

  // ------ actors
  private actorsSection(): HTMLElement {
    const host = h('div', { class: 'card-list' });
    state.actors.forEach((a, i) => host.append(this.actorCard(a, i)));
    const add = h('button', { class: 'btn ghost', onclick: () => {
      state.actors.push({ actorId: actorOptions()[0]?.value ?? 'panda', x: 640, y: 620, hidden: false, talk: [] });
      this.render();
    } }, '＋ הוסף דמות');
    return this.section('דמויות בחדר', host, h('div', { class: 'row-actions' }, add));
  }

  private actorCard(a: WizActor, i: number): HTMLElement {
    const head = cardHead(actorName(a.actorId), () => { state.actors.splice(i, 1); this.render(); });
    const sel = selectInput(actorOptions(), a.actorId, (v) => { a.actorId = v; this.render(); });
    const dir = optSelect(['', 'left', 'right'], ['— ברירת מחדל —', 'שמאלה', 'ימינה'], a.dir ?? '', (v) => { a.dir = v ? (v as 'left' | 'right') : undefined; });
    const pos = h('button', { class: 'btn small', onclick: () => this.editor.startPick((p) => { a.x = p[0]; a.y = p[1]; this.render(); }) }, `מיקום: ${a.x},${a.y}`);
    const hidden = checkboxInput('מוסתר בהתחלה', a.hidden, (v) => { a.hidden = v; });
    const talk = this.scriptBlock('שיחה (talk)', a.talk, (arr) => (a.talk = arr));
    return h('div', { class: 'edit-card' }, head,
      h('div', { class: 'grid-2' }, field('דמות', sel), field('כיוון', dir), field('מיקום', pos), field('', hidden)),
      talk,
    );
  }

  // ------ onEnter
  private onEnterSection(): HTMLElement {
    const host = h('div', null);
    const rebuild = (): void => {
      clear(host);
      const sb = new ScriptBuilder(state.onEnter, this.ctx(), () => this.touch());
      host.append(sb.element);
    };
    rebuild();
    const tmpl = h('button', { class: 'btn ghost small', onclick: () => {
      const flag = `${state.id || 'room'}_intro_done`;
      state.onEnter = [{ ifFlag: flag, then: [], else: [...state.onEnter, { setFlag: [flag, true] }] }];
      rebuild();
      this.touch();
    } }, '＋ תבנית קטע פתיחה חד-פעמי');
    return this.section('סקריפט כניסה (onEnter)',
      h('p', { class: 'muted small' }, 'onEnter רץ בכל כניסה — עטפו קטעי פתיחה ב-ifFlag כדי שירוצו פעם אחת.'),
      h('div', { class: 'row-actions' }, tmpl), host);
  }

  // ------ link from existing room
  private linkSection(): HTMLElement {
    const link = state.link;
    const enable = checkboxInput('הוסף יציאה מחדר קיים אל החדר החדש (כדי שאפשר יהיה להגיע אליו)', link.enabled, (v) => { link.enabled = v; this.render(); });
    const body = h('div', { class: 'link-body' });
    if (link.enabled) {
      const src = selectInput([{ value: '', label: '— חדר מקור —' }, ...roomOptions()], link.roomId, (v) => { link.roomId = v; this.render(); });
      const idIn = textInput(link.exit.id || `to_${state.id}`, (v) => { link.exit.id = v; });
      const nameIn = textInput(link.exit.nameHe, (v) => { link.exit.nameHe = v; });
      body.append(h('div', { class: 'grid-2' }, field('חדר מקור', src), field('מזהה יציאה', idIn), field('שם עברי', nameIn)));
      if (link.roomId) body.append(this.linkExitPicker(link));
    }
    return this.section('קישור מחדר קיים', enable, body);
  }

  /** Mini canvas to draw the linking exit polygon on the SOURCE room bg. */
  private linkExitPicker(link: WizLink): HTMLElement {
    const host = h('div', { class: 'mini-picker' });
    let prev: CanvasEditor | null = null;
    const rebuild = (): void => {
      prev?.destroy();
      clear(host);
      const mini = new CanvasEditor({ width: 420, onShapeChange: (id, poly) => { if (id === 'link') link.exit.polygon = poly; } });
      prev = mini;
      mini.setBackground(backgroundUrl(link.roomId) ?? backgroundUrlForKey(bgKeyOfRoom(link.roomId)));
      const shapes: EditorShape[] = [];
      if (link.exit.polygon.length) shapes.push({ id: 'link', kind: 'exit', label: link.exit.nameHe || 'יציאה', polygon: link.exit.polygon, walkTo: link.exit.walkTo });
      mini.setShapes(shapes);
      if (link.exit.polygon.length) mini.select('link');
      const draw = h('button', { class: 'btn small', onclick: () => mini.startDraw((p) => { link.exit.polygon = p; rebuild(); }) }, link.exit.polygon.length ? 'צייר מחדש' : 'צייר מצולע יציאה');
      const walk = h('button', { class: 'btn small', onclick: () => mini.startPick((p) => { link.exit.walkTo = p; rebuild(); }) }, link.exit.walkTo ? `walkTo: ${link.exit.walkTo[0]},${link.exit.walkTo[1]}` : 'קבע walkTo');
      host.append(mini.element, h('div', { class: 'row-actions' }, draw, walk));
    };
    rebuild();
    return host;
  }

  // ------ export / import
  private jsonSection(): HTMLElement {
    const area = h('textarea', { class: 'json-area', rows: 6, spellcheck: 'false' });
    const out = h('button', { class: 'btn ghost small', onclick: () => { area.value = JSON.stringify(this.buildRequest(), null, 2); } }, 'ייצוא JSON');
    const inn = h('button', { class: 'btn ghost small', onclick: () => this.importJson(area.value) }, 'ייבוא JSON');
    return this.section('גיבוי (JSON)', h('div', { class: 'row-actions' }, out, inn), area);
  }

  private importJson(text: string): void {
    try {
      const req = JSON.parse(text) as NewRoomRequest;
      state = requestToState(req);
      this.render();
      setStatus('יובא JSON בהצלחה.', 'ok');
    } catch (err) {
      setStatus(`ייבוא נכשל: ${errText(err)}`, 'err');
    }
  }

  // ------ create
  private createSection(): HTMLElement {
    const create = h('button', { class: 'btn primary big', onclick: () => this.create() }, 'צור חדר! 🏗️');
    const reset = h('button', { class: 'btn ghost', onclick: () => { if (confirm('לאפס את כל הטופס?')) { state = freshState(); this.render(); } } }, 'איפוס');
    return this.section('סיום', h('div', { class: 'row-actions' }, create, reset));
  }

  private async create(): Promise<void> {
    const problem = validate(state);
    if (problem) {
      setStatus(problem, 'err');
      return;
    }
    setStatus('יוצר חדר…', 'info');
    try {
      const result = await postRoom(this.buildRequest());
      renderWriteResult(this.resultBox, result);
      this.resultBox.hidden = false;
      if (result.ok) {
        this.resultBox.append(this.nextSteps());
        setStatus(`נוצר החדר ${state.id}!`, 'ok');
        await this.app.refresh();
      } else {
        setStatus('יצירת החדר נכשלה — ראו שגיאות.', 'err');
      }
    } catch (err) {
      setStatus(errText(err), 'err');
    }
  }

  private nextSteps(): HTMLElement {
    return h('div', { class: 'next-steps' },
      h('h4', null, 'מה עכשיו?'),
      h('ol', null,
        h('li', null, h('a', { href: 'http://localhost:5199/?debug=1', target: '_blank', rel: 'noreferrer' }, 'פתחו את המשחק עם ‎?debug=1'), ' כדי לכייל את המצולעים על הרקע האמיתי.'),
        h('li', null, 'צריך רקע חדש? הריצו ', h('code', null, `python3 tools/generate_art.py --only ${state.background || 'bg_<id>'}`), '.'),
        h('li', null, 'הוסיפו ענף רמז לפנדה בתפריט השיחה של החדר (פנדה = מערכת הרמזים).'),
      ),
    );
  }

  // ---------------------------------------------------------- builders

  private scriptBlock(title: string, steps: ScriptStep[], _set: (a: ScriptStep[]) => void): HTMLElement {
    const sb = new ScriptBuilder(steps, this.ctx(), () => this.touch());
    return h('details', { class: 'verb-block' }, h('summary', null, `${title} · ${steps.length}`), sb.element);
  }

  private buildRequest(): NewRoomRequest {
    return stateToRequest(state);
  }
}

// ------------------------------------------------------------------ helpers

function itemOptions(): SelectOption[] {
  const snap = snapshot();
  if (!snap) return [];
  return Object.values(snap.content.items).map((i) => ({ value: i.id, label: i.nameHe }));
}
function roomOptions(): SelectOption[] {
  return roomList().map((r) => ({ value: r.id, label: `${r.nameHe} (${r.id})` }));
}
function flagOptions(): SelectOption[] {
  return knownFlags().map((f) => ({ value: f, label: f }));
}
function actorName(actorId: string): string {
  const snap = snapshot();
  return snap?.content.actors[actorId]?.nameHe ?? (actorId || 'דמות');
}
function bgKeyOfRoom(roomId: string): string {
  const snap = snapshot();
  return snap?.content.rooms[roomId]?.background ?? '';
}

function validId(v: string): boolean {
  return /^[a-z][a-z0-9_]*$/.test(v);
}

function validate(s: WizardState): string | null {
  if (!validId(s.id)) return 'מזהה חדר לא תקין (snake_case).';
  if (!s.background) return 'צריך לבחור רקע.';
  if (s.walkArea.length < 3) return 'צריך לצייר אזור הליכה (לפחות 3 נקודות).';
  for (const ex of s.exits) {
    if (!validId(ex.id)) return `מזהה יציאה לא תקין: "${ex.id}".`;
    if (!ex.gotoRoom) return `ליציאה "${ex.id}" חסר חדר יעד.`;
    if (ex.polygon.length < 3) return `ליציאה "${ex.id}" חסר מצולע.`;
  }
  for (const hs of s.hotspots) {
    if (!validId(hs.id)) return `מזהה אזור לא תקין: "${hs.id}".`;
    if (hs.polygon.length < 3) return `לאזור "${hs.id}" חסר מצולע.`;
  }
  if (s.link.enabled) {
    if (!s.link.roomId) return 'לקישור חסר חדר מקור.';
    if (s.link.exit.polygon.length < 3) return 'לקישור חסר מצולע יציאה.';
  }
  return null;
}

function centroid(poly: Polygon): Vec2 {
  const x = poly.reduce((s, p) => s + p[0], 0) / poly.length;
  const y = poly.reduce((s, p) => s + p[1], 0) / poly.length;
  return [Math.round(x), Math.round(y)];
}

function toNewExit(ex: WizExit): NewExit {
  const out: NewExit = {
    id: ex.id,
    nameHe: ex.nameHe,
    polygon: ex.polygon,
    walkTo: ex.walkTo ?? centroid(ex.polygon),
    goto: [ex.gotoRoom, ex.gotoX, ex.gotoY],
  };
  if (ex.enabledIfFlag) out.enabledIfFlag = ex.enabledIfFlag;
  if (ex.lockedScript.length) out.lockedScript = ex.lockedScript;
  return out;
}

function toNewHotspot(hs: WizHotspot): NewHotspot {
  const out: NewHotspot = { id: hs.id, nameHe: hs.nameHe, polygon: hs.polygon };
  if (hs.walkTo) out.walkTo = hs.walkTo;
  if (hs.faceDir) out.faceDir = hs.faceDir;
  if (hs.defaultVerb) out.defaultVerb = hs.defaultVerb;
  if (hs.look.length) out.look = hs.look;
  if (hs.use.length) out.use = hs.use;
  if (hs.talk.length) out.talk = hs.talk;
  const useItem: Record<string, ScriptStep[]> = {};
  for (const e of hs.useItem) if (e.item && e.script.length) useItem[e.item] = e.script;
  if (Object.keys(useItem).length) out.useItem = useItem;
  return out;
}

function stateToRequest(s: WizardState): NewRoomRequest {
  const req: NewRoomRequest = {
    id: s.id,
    background: s.background,
    walkArea: s.walkArea,
    depthScale: s.depthScale,
    hotspots: s.hotspots.map(toNewHotspot),
    exits: s.exits.map(toNewExit),
    actors: s.actors.map((a) => {
      const out: NewRoomRequest['actors'][number] = { actorId: a.actorId, x: a.x, y: a.y };
      if (a.dir) out.dir = a.dir;
      if (a.hidden) out.hidden = true;
      if (a.talk.length) out.talk = a.talk;
      return out;
    }),
  };
  if (s.onEnter.length) req.onEnter = s.onEnter;
  if (s.music) req.music = s.music;
  if (s.link.enabled && s.link.roomId) req.linkFromRoom = { roomId: s.link.roomId, exit: toNewExit(s.link.exit) };
  return req;
}

function requestToState(req: NewRoomRequest): WizardState {
  const s = freshState();
  s.id = req.id ?? '';
  s.background = req.background ?? '';
  s.music = req.music ?? '';
  s.walkArea = req.walkArea ?? [];
  s.depthScale = req.depthScale ?? s.depthScale;
  s.hotspots = (req.hotspots ?? []).map((hs) => ({
    id: hs.id,
    nameHe: hs.nameHe,
    polygon: hs.polygon,
    walkTo: hs.walkTo,
    faceDir: hs.faceDir,
    defaultVerb: hs.defaultVerb,
    look: hs.look ?? [],
    use: hs.use ?? [],
    talk: hs.talk ?? [],
    useItem: Object.entries(hs.useItem ?? {}).map(([item, script]) => ({ item, script })),
  }));
  s.exits = (req.exits ?? []).map((ex) => ({
    id: ex.id,
    nameHe: ex.nameHe,
    polygon: ex.polygon,
    walkTo: ex.walkTo,
    gotoRoom: ex.goto[0],
    gotoX: ex.goto[1],
    gotoY: ex.goto[2],
    enabledIfFlag: ex.enabledIfFlag,
    lockedScript: ex.lockedScript ?? [],
  }));
  s.actors = (req.actors ?? []).map((a) => ({
    actorId: a.actorId,
    x: a.x,
    y: a.y,
    dir: a.dir,
    hidden: a.hidden ?? false,
    talk: a.talk ?? [],
  }));
  s.onEnter = req.onEnter ?? [];
  if (req.linkFromRoom) {
    const ex = req.linkFromRoom.exit;
    s.link = {
      enabled: true,
      roomId: req.linkFromRoom.roomId,
      exit: {
        id: ex.id,
        nameHe: ex.nameHe,
        polygon: ex.polygon,
        walkTo: ex.walkTo,
        gotoRoom: ex.goto[0],
        gotoX: ex.goto[1],
        gotoY: ex.goto[2],
        enabledIfFlag: ex.enabledIfFlag,
        lockedScript: ex.lockedScript ?? [],
      },
    };
  }
  return s;
}

function cardHead(title: string, onDelete: () => void): HTMLElement {
  return h('div', { class: 'card-head' }, h('strong', null, title || '—'), h('span', { class: 'grow' }), h('button', { class: 'sb-icon', title: 'מחק', onclick: onDelete }, '🗑'));
}

function optSelect(values: string[], labels: string[], current: string, set: (v: string) => void): HTMLElement {
  const options = values.map((v, i) => ({ value: v, label: labels[i] }));
  return selectInput(options, current, set);
}

function errText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
