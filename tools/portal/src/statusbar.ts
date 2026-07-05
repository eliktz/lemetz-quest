/** The bottom status bar — one line of feedback for every action. */
import { h } from './dom';

export type StatusKind = 'info' | 'ok' | 'err';

let bar: HTMLElement | null = null;

export function mountStatusBar(parent: HTMLElement): void {
  bar = h('div', { class: 'statusbar info' }, 'מוכן.');
  parent.append(bar);
}

export function setStatus(message: string, kind: StatusKind = 'info'): void {
  if (!bar) return;
  bar.textContent = message;
  bar.className = `statusbar ${kind}`;
}
