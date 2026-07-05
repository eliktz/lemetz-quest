/**
 * MI3-style verb coin: three actions arranged around the click point.
 * Opens on hold; supports both hold-drag-release (authentic) and
 * sticky two-step (kid friendly): release outside a button keeps it open.
 */
import Phaser from 'phaser';
import { audio } from './audio';
import { GAME_FONT, he } from './text';

export type Verb = 'look' | 'use' | 'talk';

const COIN_DEPTH = 1300;

interface CoinButton {
  verb: Verb;
  circle: Phaser.GameObjects.Image;
  icon: Phaser.GameObjects.Text;
  label: Phaser.GameObjects.Text;
  x: number;
  y: number;
}

const BUTTONS: { verb: Verb; icon: string; labelHe: string; dx: number; dy: number }[] = [
  { verb: 'use', icon: '✋', labelHe: 'השתמש', dx: -86, dy: 8 },
  { verb: 'look', icon: '👁', labelHe: 'הסתכל', dx: 0, dy: -74 },
  { verb: 'talk', icon: '💬', labelHe: 'דבר', dx: 86, dy: 8 },
];

const BTN_RADIUS = 38;

export class VerbCoin {
  private scene: Phaser.Scene;
  private container?: Phaser.GameObjects.Container;
  private buttons: CoinButton[] = [];
  private resolve?: (verb: Verb | null) => void;
  private sticky = false;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  get isOpen(): boolean {
    return !!this.container;
  }

  /** Ensure the gold-circle texture exists. */
  static prepareTextures(scene: Phaser.Scene): void {
    if (scene.textures.exists('coin-btn')) return;
    const g = scene.add.graphics();
    g.fillStyle(0x3a2410, 0.92);
    g.fillCircle(BTN_RADIUS + 4, BTN_RADIUS + 4, BTN_RADIUS + 3);
    g.fillStyle(0xdfa848, 1);
    g.fillCircle(BTN_RADIUS + 4, BTN_RADIUS + 4, BTN_RADIUS);
    g.fillStyle(0xf3cd7c, 1);
    g.fillCircle(BTN_RADIUS + 4, BTN_RADIUS + 4, BTN_RADIUS - 7);
    g.generateTexture('coin-btn', BTN_RADIUS * 2 + 8, BTN_RADIUS * 2 + 8);
    g.destroy();
  }

  /**
   * Open the coin at (x,y). Resolves with the chosen verb, or null if cancelled.
   * `held` — true when opened from a press that is still held down.
   */
  open(x: number, y: number, held: boolean): Promise<Verb | null> {
    this.close(null);
    this.sticky = !held;
    audio.sfx('sfx_coin', 0.4);

    const cx = Phaser.Math.Clamp(x, 120, 1160);
    const cy = Phaser.Math.Clamp(y, 120, 640);
    this.container = this.scene.add.container(cx, cy).setDepth(COIN_DEPTH);
    this.buttons = BUTTONS.map((b) => this.makeButton(b));
    this.container.setScale(0.4);
    this.scene.tweens.add({ targets: this.container, scale: 1, duration: 130, ease: 'Back.Out' });

    return new Promise((resolve) => {
      this.resolve = resolve;
    });
  }

  private makeButton(spec: (typeof BUTTONS)[number]): CoinButton {
    const circle = this.scene.add.image(spec.dx, spec.dy, 'coin-btn');
    const icon = this.scene.add
      .text(spec.dx, spec.dy - 2, spec.icon, { fontSize: '34px', fontFamily: 'sans-serif' })
      .setOrigin(0.5);
    const label = this.scene.add
      .text(spec.dx, spec.dy + BTN_RADIUS + 14, he(spec.labelHe), {
        fontFamily: GAME_FONT,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#ffe9b3',
        stroke: '#241206',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.container!.add([circle, icon, label]);
    return { verb: spec.verb, circle, icon, label, x: spec.dx, y: spec.dy };
  }

  private buttonAt(px: number, py: number): CoinButton | undefined {
    if (!this.container) return undefined;
    const lx = px - this.container.x;
    const ly = py - this.container.y;
    return this.buttons.find((b) => Math.hypot(lx - b.x, ly - b.y) <= BTN_RADIUS + 8);
  }

  /** Call on pointermove; highlights hovered button. */
  onMove(px: number, py: number): void {
    if (!this.container) return;
    const hover = this.buttonAt(px, py);
    for (const b of this.buttons) {
      const isHover = b === hover;
      b.circle.setScale(isHover ? 1.18 : 1);
      b.icon.setScale(isHover ? 1.18 : 1);
      b.label.setVisible(isHover);
    }
  }

  /** Call on pointerup. Returns true if the event was consumed by the coin. */
  onUp(px: number, py: number): boolean {
    if (!this.container) return false;
    const hit = this.buttonAt(px, py);
    if (hit) {
      this.close(hit.verb);
      return true;
    }
    if (!this.sticky) {
      // Authentic mode: releasing off-button once switches to sticky (kid mode).
      this.sticky = true;
      return true;
    }
    return false;
  }

  /** Call on pointerdown while open (sticky mode). Returns true if consumed. */
  onDown(px: number, py: number): boolean {
    if (!this.container) return false;
    const hit = this.buttonAt(px, py);
    this.close(hit ? hit.verb : null);
    return true;
  }

  close(verb: Verb | null): void {
    if (!this.container) return;
    this.container.destroy();
    this.container = undefined;
    this.buttons = [];
    const r = this.resolve;
    this.resolve = undefined;
    r?.(verb);
  }
}
