/**
 * Recursive Hebrew script-step builder. Produces a `ScriptStep[]` that matches
 * the engine's ScriptStep union exactly. Nested steps (ifFlag / ifItem / choice)
 * embed child ScriptBuilder instances. Text inputs mutate the model in place so
 * typing never loses focus; structural changes (add / remove / reorder / change
 * type) re-render the affected list.
 */
import type { ScriptStep } from '../shared/api';

// DialogChoice is not re-exported by shared/api; derive it from ScriptStep.
type DialogChoice = Extract<ScriptStep, { choice: unknown }>['choice'][number];
import {
  checkboxInput,
  clear,
  comboInput,
  field,
  h,
  numberInput,
  type SelectOption,
} from './dom';

export interface BuilderContext {
  actors: SelectOption[]; // {value:id, label:nameHe}
  items: SelectOption[];
  rooms: string[];
  flags: string[];
  sfx: string[];
  music: string[];
  hotspots: string[];
  actorIds: string[];
}

export function emptyContext(): BuilderContext {
  return { actors: [], items: [], rooms: [], flags: [], sfx: [], music: [], hotspots: [], actorIds: [] };
}

type StepType =
  | 'say'
  | 'walk'
  | 'face'
  | 'give'
  | 'remove'
  | 'setFlag'
  | 'ifFlag'
  | 'ifItem'
  | 'choice'
  | 'playSfx'
  | 'playMusic'
  | 'wait'
  | 'goto'
  | 'hideHotspot'
  | 'showHotspot'
  | 'hideActor'
  | 'showActor'
  | 'moveActor'
  | 'shake'
  | 'win';

interface StepMeta {
  type: StepType;
  label: string;
  group: string;
  make(ctx: BuilderContext): ScriptStep;
}

const STEP_MENU: StepMeta[] = [
  { type: 'say', label: 'דיבור', group: 'שיחה', make: (c) => ({ say: [firstActor(c), ''] }) },
  { type: 'choice', label: 'תפריט בחירה', group: 'שיחה', make: () => ({ choice: [] }) },
  { type: 'give', label: 'תן חפץ', group: 'חפצים', make: (c) => ({ give: firstItem(c) }) },
  { type: 'remove', label: 'הסר חפץ', group: 'חפצים', make: (c) => ({ remove: firstItem(c) }) },
  { type: 'setFlag', label: 'קבע דגל', group: 'מצב', make: () => ({ setFlag: ['', true] }) },
  { type: 'ifFlag', label: 'אם דגל…', group: 'מצב', make: () => ({ ifFlag: '', then: [] }) },
  { type: 'ifItem', label: 'אם יש חפץ…', group: 'מצב', make: () => ({ ifItem: '', then: [] }) },
  { type: 'walk', label: 'הליכה', group: 'תנועה', make: (c) => ({ walk: [firstActor(c), 640, 620] }) },
  { type: 'face', label: 'פנה לכיוון', group: 'תנועה', make: (c) => ({ face: [firstActor(c), 'left'] }) },
  { type: 'moveActor', label: 'הזז דמות', group: 'תנועה', make: (c) => ({ moveActor: [firstActor(c), 640, 620] }) },
  { type: 'goto', label: 'מעבר חדר (אחרון!)', group: 'תנועה', make: (c) => ({ goto: [c.rooms[0] ?? '', 640, 620] }) },
  { type: 'hideActor', label: 'הסתר דמות', group: 'הצגה', make: (c) => ({ hideActor: c.actorIds[0] ?? '' }) },
  { type: 'showActor', label: 'הצג דמות', group: 'הצגה', make: (c) => ({ showActor: c.actorIds[0] ?? '' }) },
  { type: 'hideHotspot', label: 'הסתר אזור', group: 'הצגה', make: (c) => ({ hideHotspot: c.hotspots[0] ?? '' }) },
  { type: 'showHotspot', label: 'הצג אזור', group: 'הצגה', make: (c) => ({ showHotspot: c.hotspots[0] ?? '' }) },
  { type: 'playSfx', label: 'צליל', group: 'סאונד', make: (c) => ({ playSfx: c.sfx[0] ?? '' }) },
  { type: 'playMusic', label: 'מוזיקה', group: 'סאונד', make: (c) => ({ playMusic: c.music[0] ?? '' }) },
  { type: 'wait', label: 'המתנה', group: 'אפקטים', make: () => ({ wait: 500 }) },
  { type: 'shake', label: 'רעידת מסך', group: 'אפקטים', make: () => ({ shake: [400, 6] }) },
  { type: 'win', label: 'ניצחון! 🏆', group: 'אפקטים', make: () => ({ win: true }) },
];

const TYPE_LABEL: Record<StepType, string> = Object.fromEntries(
  STEP_MENU.map((m) => [m.type, m.label]),
) as Record<StepType, string>;

export class ScriptBuilder {
  readonly element: HTMLElement;
  private steps: ScriptStep[];
  private ctx: BuilderContext;
  private onChange: () => void;
  private list: HTMLElement;

  constructor(steps: ScriptStep[], ctx: BuilderContext, onChange: () => void) {
    this.steps = steps;
    this.ctx = ctx;
    this.onChange = onChange;
    this.list = h('div', { class: 'sb-list' });
    this.element = h('div', { class: 'script-builder' }, this.list, this.addMenu());
    this.render();
  }

  getSteps(): ScriptStep[] {
    return this.steps;
  }

  private emit(): void {
    this.onChange();
  }

  private addMenu(): HTMLElement {
    const groups = new Map<string, StepMeta[]>();
    for (const m of STEP_MENU) {
      const arr = groups.get(m.group) ?? [];
      arr.push(m);
      groups.set(m.group, arr);
    }
    const select = h(
      'select',
      { class: 'sb-add' },
      h('option', { value: '' }, '＋ הוסף שורה…'),
      ...[...groups.entries()].map(([g, metas]) =>
        h('optgroup', { label: g }, ...metas.map((m) => h('option', { value: m.type }, m.label))),
      ),
    );
    select.addEventListener('change', () => {
      const meta = STEP_MENU.find((m) => m.type === select.value);
      if (meta) {
        this.steps.push(meta.make(this.ctx));
        this.render();
        this.emit();
      }
      select.value = '';
    });
    return select;
  }

  private render(): void {
    clear(this.list);
    if (this.steps.length === 0) {
      this.list.append(h('div', { class: 'sb-empty' }, 'אין שורות עדיין.'));
    }
    this.steps.forEach((step) => this.list.append(this.renderRow(step)));
  }

  private renderRow(step: ScriptStep): HTMLElement {
    const type = stepType(step);
    const body = h('div', { class: 'sb-body' });
    this.renderStepBody(step, body);
    const header = h(
      'div',
      { class: 'sb-head' },
      h('span', { class: `sb-badge sb-${type}` }, TYPE_LABEL[type]),
      h('span', { class: 'sb-spacer' }),
      iconBtn('▲', 'הזז מעלה', () => this.move(step, -1)),
      iconBtn('▼', 'הזז מטה', () => this.move(step, 1)),
      iconBtn('🗑', 'מחק', () => this.remove(step)),
    );
    return h('div', { class: 'sb-row' }, header, body);
  }

  private move(step: ScriptStep, delta: number): void {
    const i = this.steps.indexOf(step);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= this.steps.length) return;
    [this.steps[i], this.steps[j]] = [this.steps[j], this.steps[i]];
    this.render();
    this.emit();
  }

  private remove(step: ScriptStep): void {
    const i = this.steps.indexOf(step);
    if (i >= 0) this.steps.splice(i, 1);
    this.render();
    this.emit();
  }

  // ------------------------------------------------------- per-type bodies

  private renderStepBody(step: ScriptStep, body: HTMLElement): void {
    if ('say' in step) return this.saySteps(step, body);
    if ('walk' in step) return this.actorXY(step.walk, body);
    if ('moveActor' in step) return this.actorXY(step.moveActor, body);
    if ('face' in step) return this.faceStep(step, body);
    if ('give' in step) return this.itemStep(step, 'give', body);
    if ('remove' in step) return this.itemStep(step, 'remove', body);
    if ('setFlag' in step) return this.setFlagStep(step, body);
    if ('ifFlag' in step) return this.ifStep(step, 'ifFlag', body);
    if ('ifItem' in step) return this.ifStep(step, 'ifItem', body);
    if ('choice' in step) return this.choiceStep(step, body);
    if ('playSfx' in step) return this.keyStep(step, 'playSfx', this.ctx.sfx, body);
    if ('playMusic' in step) return this.keyStep(step, 'playMusic', this.ctx.music, body);
    if ('wait' in step) return this.waitStep(step, body);
    if ('goto' in step) return this.gotoStep(step, body);
    if ('hideHotspot' in step) return this.idStep(step, 'hideHotspot', this.ctx.hotspots, body);
    if ('showHotspot' in step) return this.idStep(step, 'showHotspot', this.ctx.hotspots, body);
    if ('hideActor' in step) return this.idStep(step, 'hideActor', this.ctx.actorIds, body);
    if ('showActor' in step) return this.idStep(step, 'showActor', this.ctx.actorIds, body);
    if ('shake' in step) return this.shakeStep(step, body);
    // win
    body.append(h('span', { class: 'sb-note' }, 'מסך הניצחון יופיע. (חייב להיות אחרון בשרשרת)'));
  }

  private saySteps(step: { say: [string, string] }, body: HTMLElement): void {
    const actor = this.actorSelect(step.say[0], (v) => {
      step.say[0] = v;
      this.emit();
    });
    const text = h('textarea', { class: 'sb-say', rows: 2, placeholder: 'טקסט בעברית…' });
    text.value = step.say[1];
    text.addEventListener('input', () => {
      step.say[1] = text.value;
      this.emit();
    });
    body.append(field('דמות', actor), field('טקסט (Enter = שורה חדשה)', text));
  }

  private actorXY(tuple: [string, number, number], body: HTMLElement): void {
    body.append(
      field(
        'דמות',
        this.actorSelect(tuple[0], (v) => {
          tuple[0] = v;
          this.emit();
        }),
      ),
      field(
        'X',
        numberInput(tuple[1], (v) => {
          tuple[1] = v;
          this.emit();
        }),
      ),
      field(
        'Y',
        numberInput(tuple[2], (v) => {
          tuple[2] = v;
          this.emit();
        }),
      ),
    );
  }

  private faceStep(step: { face: [string, 'left' | 'right'] }, body: HTMLElement): void {
    const dir = h(
      'select',
      null,
      h('option', { value: 'left' }, 'שמאלה'),
      h('option', { value: 'right' }, 'ימינה'),
    );
    dir.value = step.face[1];
    dir.addEventListener('change', () => {
      step.face[1] = dir.value === 'right' ? 'right' : 'left';
      this.emit();
    });
    body.append(
      field(
        'דמות',
        this.actorSelect(step.face[0], (v) => {
          step.face[0] = v;
          this.emit();
        }),
      ),
      field('כיוון', dir),
    );
  }

  private itemStep(step: { give: string } | { remove: string }, key: 'give' | 'remove', body: HTMLElement): void {
    const cur = key === 'give' ? (step as { give: string }).give : (step as { remove: string }).remove;
    body.append(
      field(
        'חפץ',
        comboInput(cur, this.ctx.items, (v) => {
          if (key === 'give') (step as { give: string }).give = v;
          else (step as { remove: string }).remove = v;
          this.emit();
        }),
      ),
    );
  }

  private setFlagStep(step: { setFlag: [string, boolean] }, body: HTMLElement): void {
    const value = h(
      'select',
      null,
      h('option', { value: 'true' }, 'אמת (true)'),
      h('option', { value: 'false' }, 'שקר (false)'),
    );
    value.value = String(step.setFlag[1]);
    value.addEventListener('change', () => {
      step.setFlag[1] = value.value === 'true';
      this.emit();
    });
    body.append(
      field(
        'שם דגל',
        this.flagCombo(step.setFlag[0], (v) => {
          step.setFlag[0] = v;
          this.emit();
        }),
      ),
      field('ערך', value),
    );
  }

  private ifStep(
    step: { ifFlag: string; then: ScriptStep[]; else?: ScriptStep[] } | { ifItem: string; then: ScriptStep[]; else?: ScriptStep[] },
    key: 'ifFlag' | 'ifItem',
    body: HTMLElement,
  ): void {
    const cond =
      key === 'ifFlag'
        ? this.flagCombo((step as { ifFlag: string }).ifFlag, (v) => {
            (step as { ifFlag: string }).ifFlag = v;
            this.emit();
          })
        : comboInput((step as { ifItem: string }).ifItem, this.ctx.items, (v) => {
            (step as { ifItem: string }).ifItem = v;
            this.emit();
          });
    body.append(field(key === 'ifFlag' ? 'דגל' : 'חפץ', cond));

    const thenBuilder = new ScriptBuilder(step.then, this.ctx, () => this.emit());
    body.append(this.branch('אם כן (then)', thenBuilder.element));

    const elseHost = h('div', { class: 'sb-branch-host' });
    const renderElse = (): void => {
      clear(elseHost);
      if (step.else) {
        const elseBuilder = new ScriptBuilder(step.else, this.ctx, () => this.emit());
        elseHost.append(
          this.branch(
            'אם לא (else)',
            elseBuilder.element,
            iconBtn('✕', 'הסר ענף else', () => {
              delete step.else;
              renderElse();
              this.emit();
            }),
          ),
        );
      } else {
        elseHost.append(
          h(
            'button',
            {
              class: 'btn ghost small',
              onclick: () => {
                step.else = [];
                renderElse();
                this.emit();
              },
            },
            '＋ הוסף ענף else',
          ),
        );
      }
    };
    renderElse();
    body.append(elseHost);
  }

  private choiceStep(step: { choice: DialogChoice[] }, body: HTMLElement): void {
    const host = h('div', { class: 'sb-choices' });
    const rebuild = (): void => {
      clear(host);
      step.choice.forEach((choice) => host.append(this.choiceRow(step, choice, rebuild)));
      host.append(
        h(
          'button',
          {
            class: 'btn ghost small',
            onclick: () => {
              step.choice.push({ textHe: '', script: [] });
              rebuild();
              this.emit();
            },
          },
          '＋ הוסף בחירה',
        ),
      );
    };
    rebuild();
    body.append(host);
  }

  private choiceRow(step: { choice: DialogChoice[] }, choice: DialogChoice, rebuild: () => void): HTMLElement {
    const scriptBuilder = new ScriptBuilder(choice.script, this.ctx, () => this.emit());
    const head = h(
      'div',
      { class: 'sb-choice-head' },
      h('span', { class: 'sb-badge sb-choice' }, 'בחירה'),
      h('span', { class: 'sb-spacer' }),
      iconBtn('🗑', 'מחק בחירה', () => {
        const i = step.choice.indexOf(choice);
        if (i >= 0) step.choice.splice(i, 1);
        rebuild();
        this.emit();
      }),
    );
    const textInput = h('input', { type: 'text', placeholder: 'טקסט הבחירה…' });
    textInput.value = choice.textHe;
    textInput.addEventListener('input', () => {
      choice.textHe = textInput.value;
      this.emit();
    });
    return h(
      'div',
      { class: 'sb-choice' },
      head,
      field('טקסט', textInput),
      field(
        'דגל חד-פעמי (onceFlag)',
        this.flagCombo(choice.onceFlag ?? '', (v) => {
          if (v) choice.onceFlag = v;
          else delete choice.onceFlag;
          this.emit();
        }),
      ),
      field(
        'מוצג אם דגל (visibleIfFlag)',
        this.flagCombo(choice.visibleIfFlag ?? '', (v) => {
          if (v) choice.visibleIfFlag = v;
          else delete choice.visibleIfFlag;
          this.emit();
        }),
      ),
      checkboxInput('סוגר את התפריט (endsDialog)', choice.endsDialog !== false, (v) => {
        choice.endsDialog = v;
        this.emit();
      }),
      this.branch('סקריפט הבחירה', scriptBuilder.element),
    );
  }

  private keyStep(
    step: { playSfx: string } | { playMusic: string },
    key: 'playSfx' | 'playMusic',
    options: string[],
    body: HTMLElement,
  ): void {
    const cur = key === 'playSfx' ? (step as { playSfx: string }).playSfx : (step as { playMusic: string }).playMusic;
    body.append(
      field(
        key === 'playSfx' ? 'צליל' : 'מוזיקה',
        comboInput(cur, options.map((o) => ({ value: o, label: o })), (v) => {
          if (key === 'playSfx') (step as { playSfx: string }).playSfx = v;
          else (step as { playMusic: string }).playMusic = v;
          this.emit();
        }),
      ),
    );
  }

  private idStep(
    step: ScriptStep,
    key: 'hideHotspot' | 'showHotspot' | 'hideActor' | 'showActor',
    options: string[],
    body: HTMLElement,
  ): void {
    const rec = step as Record<string, string>;
    const labels: Record<string, string> = {
      hideHotspot: 'אזור',
      showHotspot: 'אזור',
      hideActor: 'דמות',
      showActor: 'דמות',
    };
    body.append(
      field(
        labels[key],
        comboInput(rec[key], options.map((o) => ({ value: o, label: o })), (v) => {
          rec[key] = v;
          this.emit();
        }),
      ),
    );
  }

  private waitStep(step: { wait: number }, body: HTMLElement): void {
    body.append(
      field(
        'מ״ש (ms)',
        numberInput(step.wait, (v) => {
          step.wait = v;
          this.emit();
        }),
      ),
    );
  }

  private shakeStep(step: { shake: [number, number] }, body: HTMLElement): void {
    body.append(
      field(
        'משך (ms)',
        numberInput(step.shake[0], (v) => {
          step.shake[0] = v;
          this.emit();
        }),
      ),
      field(
        'עוצמה',
        numberInput(step.shake[1], (v) => {
          step.shake[1] = v;
          this.emit();
        }),
      ),
    );
  }

  private gotoStep(step: { goto: [string, number, number] }, body: HTMLElement): void {
    const room = this.roomSelect(step.goto[0], (v) => {
      step.goto[0] = v;
      this.emit();
    });
    body.append(
      field('חדר יעד', room),
      field(
        'X',
        numberInput(step.goto[1], (v) => {
          step.goto[1] = v;
          this.emit();
        }),
      ),
      field(
        'Y',
        numberInput(step.goto[2], (v) => {
          step.goto[2] = v;
          this.emit();
        }),
      ),
      h('span', { class: 'sb-note' }, '⚠ goto חייב להיות השורה האחרונה בשרשרת.'),
    );
  }

  // -------------------------------------------------------------- controls

  private branch(title: string, content: HTMLElement, extra?: HTMLElement): HTMLElement {
    const head = h('div', { class: 'sb-branch-title' }, title, extra ?? '');
    return h('div', { class: 'sb-branch' }, head, content);
  }

  private actorSelect(value: string, set: (v: string) => void): HTMLElement {
    const options = this.ctx.actors.length ? this.ctx.actors : [{ value, label: value }];
    const sel = h('select', null, ...options.map((o) => h('option', { value: o.value }, o.label)));
    if (value && !options.some((o) => o.value === value)) sel.append(h('option', { value }, value));
    sel.value = value;
    sel.addEventListener('change', () => set(sel.value));
    return sel;
  }

  private roomSelect(value: string, set: (v: string) => void): HTMLElement {
    const options = this.ctx.rooms.map((r) => ({ value: r, label: r }));
    return comboInput(value, options, set);
  }

  private flagCombo(value: string, set: (v: string) => void): HTMLElement {
    return comboInput(value, this.ctx.flags.map((f) => ({ value: f, label: f })), set, {
      placeholder: 'snake_case',
    });
  }
}

// ----------------------------------------------------------------- helpers

function stepType(s: ScriptStep): StepType {
  const keys: StepType[] = [
    'say', 'walk', 'face', 'give', 'remove', 'setFlag', 'ifFlag', 'ifItem',
    'choice', 'playSfx', 'playMusic', 'wait', 'goto', 'hideHotspot',
    'showHotspot', 'hideActor', 'showActor', 'moveActor', 'shake', 'win',
  ];
  for (const k of keys) if (k in s) return k;
  return 'win';
}

function firstActor(c: BuilderContext): string {
  return c.actors[0]?.value ?? 'yonatan';
}
function firstItem(c: BuilderContext): string {
  return c.items[0]?.value ?? '';
}

function iconBtn(glyph: string, title: string, onClick: () => void): HTMLElement {
  return h('button', { class: 'sb-icon', type: 'button', title, onclick: onClick }, glyph);
}
