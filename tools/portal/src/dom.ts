/** Tiny DOM helpers — the portal is vanilla TS, no framework. */

export type Child = Node | string | number | null | undefined | false;

/**
 * Create an HTML element. Attributes are applied AFTER children are appended
 * so `value` on a <select> can match an already-present <option>.
 */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: Record<string, unknown> | null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  appendChildren(node, children);
  applyAttrs(node, attrs ?? null);
  return node;
}

function applyAttrs(node: HTMLElement, attrs: Record<string, unknown> | null): void {
  if (!attrs) return;
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value as EventListener);
    } else if (key === 'class') {
      node.className = String(value);
    } else if (
      key === 'value' &&
      (node instanceof HTMLInputElement ||
        node instanceof HTMLTextAreaElement ||
        node instanceof HTMLSelectElement)
    ) {
      node.value = String(value);
    } else if (key === 'checked' && node instanceof HTMLInputElement) {
      node.checked = value === true;
    } else if (value === true) {
      node.setAttribute(key, '');
    } else {
      node.setAttribute(key, String(value));
    }
  }
}

export function appendChildren(node: Node, children: Child[]): void {
  for (const child of children) {
    if (child == null || child === false) continue;
    node.appendChild(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

export function clear(node: HTMLElement): void {
  node.textContent = '';
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Create an SVG element (separate namespace). */
export function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs?: Record<string, string | number> | null,
  ...children: (Node | string)[]
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  }
  for (const child of children) {
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

// ------------------------------------------------------------ form controls

export function textInput(
  value: string,
  set: (v: string) => void,
  attrs: Record<string, unknown> = {},
): HTMLInputElement {
  const el = h('input', { type: 'text', ...attrs });
  el.value = value;
  el.addEventListener('input', () => set(el.value));
  return el;
}

export function numberInput(
  value: number,
  set: (v: number) => void,
  attrs: Record<string, unknown> = {},
): HTMLInputElement {
  const el = h('input', { type: 'number', class: 'num', ...attrs });
  el.value = String(value);
  el.addEventListener('input', () => {
    const n = Number(el.value);
    if (!Number.isNaN(n)) set(n);
  });
  return el;
}

export function textArea(
  value: string,
  set: (v: string) => void,
  attrs: Record<string, unknown> = {},
): HTMLTextAreaElement {
  const el = h('textarea', { rows: 2, ...attrs });
  el.value = value;
  el.addEventListener('input', () => set(el.value));
  return el;
}

export interface SelectOption {
  value: string;
  label: string;
}

export function selectInput(
  options: SelectOption[],
  value: string,
  set: (v: string) => void,
): HTMLSelectElement {
  const el = h('select', null, ...options.map((o) => h('option', { value: o.value }, o.label)));
  if (value && !options.some((o) => o.value === value)) {
    el.append(h('option', { value }, value));
  }
  el.value = value;
  el.addEventListener('change', () => set(el.value));
  return el;
}

let comboSeq = 0;

/** Text input with datalist suggestions — dropdown hints plus free text. */
export function comboInput(
  value: string,
  options: SelectOption[],
  set: (v: string) => void,
  attrs: Record<string, unknown> = {},
): HTMLElement {
  const listId = `combo-${++comboSeq}`;
  const input = h('input', { type: 'text', list: listId, ...attrs });
  input.value = value;
  input.addEventListener('input', () => set(input.value));
  const dl = h('datalist', { id: listId }, ...options.map((o) => h('option', { value: o.value }, o.label)));
  return h('span', { class: 'combo' }, input, dl);
}

export function checkboxInput(
  label: string,
  checked: boolean,
  set: (v: boolean) => void,
): HTMLLabelElement {
  const box = h('input', { type: 'checkbox' });
  box.checked = checked;
  box.addEventListener('change', () => set(box.checked));
  return h('label', { class: 'check' }, box, ' ', label);
}

/** A labeled form field. */
export function field(label: string, control: HTMLElement, hint?: string): HTMLElement {
  return h(
    'label',
    { class: 'field' },
    h('span', { class: 'field-label' }, label),
    control,
    hint ? h('span', { class: 'field-hint' }, hint) : null,
  );
}
