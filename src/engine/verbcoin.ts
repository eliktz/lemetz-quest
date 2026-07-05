/**
 * MI3-style verb coin, single-tap era: a tap on a hotspot opens the coin
 * (sticky), a second tap picks a verb or cancels. The legacy press-and-hold
 * still opens it mid-press with drag-release selection. Sized for kid
 * fingers on touch screens (~100px buttons, always-visible labels).
 */
import Phaser from 'phaser';
import { audio } from './audio';
import { GAME_FONT, he } from './text';

export type Verb = 'look' | 'use' | 'talk' | 'walk';

const COIN_DEPTH = 1300;
const AUTO_CLOSE_MS = 6000;

interface CoinButton {
  verb: Verb;
  circle: Phaser.GameObjects.Image;
  icon: Phaser.GameObjects.Text;
  label: Phaser.GameObjects.Text;
  x: number;
  y: number;
}

const BTN_RADIUS = 48;

/**
 * Four verbs in a diamond around the tap point. `ldy` places each label clear of
 * the neighbouring buttons (look's label sits ABOVE it; the rest sit below).
 * `walk` just moves the player to the tapped spot — useful now that a tap opens
 * the coin instead of walking.
 */
const BUTTONS: { verb: Verb; icon: string; labelHe: string; dx: number; dy: number; ldy: number }[] = [
  { verb: 'look', icon: '👁', labelHe: 'הסתכל', dx: 0, dy: -104, ldy: -104 + BTN_RADIUS + 18 },
  { verb: 'use', icon: '✋', labelHe: 'השתמש', dx: -116, dy: 0, ldy: BTN_RADIUS + 18 },
  { verb: 'talk', icon: '💬', labelHe: 'דבר', dx: 116, dy: 0, ldy: BTN_RADIUS + 18 },
  { verb: 'walk', icon: '🚶', labelHe: 'לך לכאן', dx: 0, dy: 104, ldy: 104 + BTN_RADIUS + 18 },
];

export class VerbCoin {
  private scene: Phaser.Scene;
  private container?: Phaser.GameObjects.Container;
  private buttons: CoinButton[] = [];
  private resolve?: (verb: Verb | null) => void;
  private sticky = false;
  private idleTimer?: Phaser.Time.TimerEvent;
  private highlightTween?: Phaser.Tweens.Tween;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  get isOpen(): boolean {
    return !!this.container;
  }

  /** Coin center in world coords while open (for the E2E driver). */
  get center(): [number, number] | null {
    return this.container ? [this.container.x, this.container.y] : null;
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
    g.fillCircle(BTN_RADIUS + 4, BTN_RADIUS + 4, BTN_RADIUS - 8);
    g.generateTexture('coin-btn', BTN_RADIUS * 2 + 8, BTN_RADIUS * 2 + 8);
    g.destroy();
  }

  /**
   * Open the coin at (x,y). Resolves with the chosen verb, or null if cancelled.
   * `held` — true when opened from a press that is still held down (legacy
   * hold gesture; release over a button selects it, release elsewhere goes sticky).
   * `titleHe` — target name shown above the coin (replaces hover on touch).
   * `defaultVerb` — this button gets the "shiny" highlight so kids learn it.
   */
  open(x: number, y: number, held: boolean, titleHe?: string, defaultVerb?: Verb): Promise<Verb | null> {
    this.close(null);
    this.sticky = !held;
    audio.sfx('sfx_coin', 0.4);

    // Keep every button + label on-screen: buttons span ±164px across, the top
    // (look) label reaches ~180px up and the bottom (walk) label ~190px down.
    const cx = Phaser.Math.Clamp(x, 176, 1104);
    const cy = Phaser.Math.Clamp(y, 200, 520);
    this.container = this.scene.add.container(cx, cy).setDepth(COIN_DEPTH);
    this.buttons = BUTTONS.map((b) => this.makeButton(b));
    if (titleHe) this.addTitle(titleHe);
    if (defaultVerb) this.highlight(defaultVerb);
    this.container.setScale(0.4);
    this.scene.tweens.add({ targets: this.container, scale: 1, duration: 130, ease: 'Back.Out' });
    this.armIdleTimer();

    return new Promise((resolve) => {
      this.resolve = resolve;
    });
  }

  private addTitle(titleHe: string): void {
    const title = this.scene.add
      .text(0, -176, he(titleHe), {
        fontFamily: GAME_FONT,
        fontSize: '28px',
        fontStyle: 'bold',
        color: '#ffe9b3',
        stroke: '#241206',
        strokeThickness: 6,
      })
      .setOrigin(0.5);
    this.container!.add(title);
  }

  private highlight(verb: Verb): void {
    const btn = this.buttons.find((b) => b.verb === verb);
    if (!btn) return;
    btn.circle.setTint(0xfff0c0);
    this.highlightTween = this.scene.tweens.add({
      targets: [btn.circle, btn.icon],
      scale: 1.1,
      duration: 520,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.InOut',
    });
  }

  private armIdleTimer(): void {
    this.idleTimer?.remove();
    // Sticky coins forgotten by a distracted kid close themselves.
    this.idleTimer = this.scene.time.delayedCall(AUTO_CLOSE_MS, () => this.close(null));
  }

  private makeButton(spec: (typeof BUTTONS)[number]): CoinButton {
    const circle = this.scene.add.image(spec.dx, spec.dy, 'coin-btn');
    const icon = this.scene.add
      .text(spec.dx, spec.dy - 2, spec.icon, { fontSize: '40px', fontFamily: 'sans-serif' })
      .setOrigin(0.5);
    const label = this.scene.add
      .text(spec.dx, spec.ldy, he(spec.labelHe), {
        fontFamily: GAME_FONT,
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#ffe9b3',
        stroke: '#241206',
        strokeThickness: 5,
      })
      .setOrigin(0.5);
    this.container!.add([circle, icon, label]);
    return { verb: spec.verb, circle, icon, label, x: spec.dx, y: spec.dy };
  }

  private buttonAt(px: number, py: number): CoinButton | undefined {
    if (!this.container) return undefined;
    const lx = px - this.container.x;
    const ly = py - this.container.y;
    return this.buttons.find((b) => Math.hypot(lx - b.x, ly - b.y) <= BTN_RADIUS + 10);
  }

  /** Call on pointermove; enlarges the hovered button. */
  onMove(px: number, py: number): void {
    if (!this.container) return;
    const hover = this.buttonAt(px, py);
    if (hover) this.armIdleTimer();
    for (const b of this.buttons) {
      const isHover = b === hover;
      b.circle.setScale(isHover ? 1.16 : 1);
      b.icon.setScale(isHover ? 1.16 : 1);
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
      // Held gesture released off-button: switch to sticky (two-step) mode.
      this.sticky = true;
      this.armIdleTimer();
      return true;
    }
    return false;
  }

  /**
   * Call on pointerdown while open (sticky mode). Always consumes the event:
   * a tap outside the buttons cancels WITHOUT leaking a walk to the scene.
   */
  onDown(px: number, py: number): boolean {
    if (!this.container) return false;
    const hit = this.buttonAt(px, py);
    this.close(hit ? hit.verb : null);
    return true;
  }

  close(verb: Verb | null): void {
    if (!this.container) return;
    this.idleTimer?.remove();
    this.idleTimer = undefined;
    this.highlightTween?.remove();
    this.highlightTween = undefined;
    this.container.destroy();
    this.container = undefined;
    this.buttons = [];
    const r = this.resolve;
    this.resolve = undefined;
    r?.(verb);
  }
}
