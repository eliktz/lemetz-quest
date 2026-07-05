/** Read-only helpers to summarize scripts for display. */
import type { ScriptStep } from '../shared/api';

/** Find the first `say` text in a script, descending shallowly into branches. */
export function firstSay(steps: ScriptStep[] | undefined): string | null {
  if (!steps) return null;
  for (const step of steps) {
    if ('say' in step) return step.say[1];
    if ('ifFlag' in step) {
      const t = firstSay(step.then) ?? firstSay(step.else);
      if (t) return t;
    }
    if ('ifItem' in step) {
      const t = firstSay(step.then) ?? firstSay(step.else);
      if (t) return t;
    }
    if ('choice' in step) {
      for (const c of step.choice) {
        const t = firstSay(c.script);
        if (t) return t;
      }
    }
  }
  return null;
}

/** One-line preview (first row only). */
export function preview(text: string | null): string {
  if (!text) return '—';
  const line = text.split('\n')[0];
  return line.length > 46 ? `${line.slice(0, 45)}…` : line;
}
