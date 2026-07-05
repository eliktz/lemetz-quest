/** Shared renderer for WriteResult / ValidateResult feedback. */
import { clear, h } from './dom';
import type { ValidateResult, WriteResult } from '../shared/api';

export function renderWriteResult(host: HTMLElement, result: WriteResult): void {
  clear(host);
  host.className = `result-box ${result.ok ? 'ok' : 'err'}`;
  if (result.ok) {
    host.append(
      h('div', { class: 'result-title' }, '✓ נשמר בהצלחה'),
      result.files.length
        ? h('ul', { class: 'result-files' }, ...result.files.map((f) => h('li', null, f)))
        : h('p', { class: 'muted' }, 'לא נכתבו קבצים.'),
    );
  } else {
    host.append(
      h('div', { class: 'result-title' }, '✕ הכתיבה בוטלה (rollback)'),
      h('pre', { class: 'result-errors' }, result.errors.join('\n') || 'שגיאה לא ידועה'),
    );
  }
}

export function renderValidateResult(host: HTMLElement, result: ValidateResult): void {
  clear(host);
  host.className = `result-box ${result.ok ? 'ok' : 'err'}`;
  host.append(
    h('div', { class: 'result-title' }, result.ok ? '✓ הטיפוסים תקינים' : '✕ נמצאו שגיאות טיפוסים'),
    result.ok ? h('p', { class: 'muted' }, 'npx tsc עבר בהצלחה.') : h('pre', { class: 'result-errors' }, result.errors.join('\n')),
  );
}
