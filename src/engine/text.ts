/**
 * Hebrew (RTL) text helpers.
 *
 * Strategy (chosen after research): avoid Phaser's `rtl: true` mode (it forces
 * originX=1 and appends hidden canvases to the DOM) and avoid RTL wordWrap
 * (known clipping bugs). Instead:
 *  - wrap every rendered line with RLM (U+200F) marks so neutral punctuation
 *    (!, ?, ., quotes) stays on the correct visual side under any base direction;
 *  - pre-break lines ourselves by word, never char-by-char.
 */
import Phaser from 'phaser';

export const GAME_FONT = '"Fredoka", "Varela Round", "Arial Hebrew", sans-serif';

const RLM = '‏';

/** Wrap each line of a Hebrew string with RLM marks (idempotent). */
export function he(text: string): string {
  return text
    .split('\n')
    .map((line) => (line.startsWith(RLM) ? line : RLM + line + RLM))
    .join('\n');
}

/** Break Hebrew text into lines of at most maxChars, splitting on spaces. */
export function wrapHe(text: string, maxChars = 30): string {
  const paragraphs = text.split('\n');
  const out: string[] = [];
  for (const p of paragraphs) {
    const words = p.split(' ');
    let line = '';
    for (const w of words) {
      const candidate = line ? line + ' ' + w : w;
      if (candidate.length > maxChars && line) {
        out.push(line);
        line = w;
      } else {
        line = candidate;
      }
    }
    if (line) out.push(line);
  }
  return out.join('\n');
}

export interface SpeechStyle {
  color?: string;
  fontSize?: number;
}

/** Classic LucasArts speech text: bold colored fill with a thick dark outline. */
export function makeSpeechText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  style: SpeechStyle = {},
): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, he(wrapHe(text, 34)), {
    fontFamily: GAME_FONT,
    fontSize: `${style.fontSize ?? 30}px`,
    fontStyle: 'bold',
    color: style.color ?? '#ffffff',
    align: 'center',
    stroke: '#1a0e08',
    strokeThickness: 7,
  });
  t.setOrigin(0.5, 1);
  t.setShadow(0, 3, 'rgba(0,0,0,0.45)', 4);
  return t;
}

/** Plain UI label (Hebrew-safe). */
export function makeUiText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  size = 24,
  color = '#ffe9b3',
): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, he(text), {
    fontFamily: GAME_FONT,
    fontSize: `${size}px`,
    fontStyle: 'bold',
    color,
    align: 'right',
    stroke: '#241206',
    strokeThickness: 5,
  });
  t.setOrigin(0.5, 0.5);
  return t;
}

/** Clamp a speech/label position so the text stays on screen. */
export function clampToScreen(t: Phaser.GameObjects.Text, w = 1280, h = 720, margin = 12): void {
  const halfW = t.displayWidth / 2;
  t.x = Phaser.Math.Clamp(t.x, halfW + margin, w - halfW - margin);
  t.y = Phaser.Math.Clamp(t.y, t.displayHeight + margin, h - margin);
}
