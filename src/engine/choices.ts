/** Dialog choice panel: Hebrew options at the bottom, SCUMM style. */
import Phaser from 'phaser';
import { audio } from './audio';
import { GAME_FONT, he } from './text';
import type { DialogChoice } from './types';

const PANEL_DEPTH = 1400;
const ROW_H = 56; // touch-friendly row height

export class ChoicePanel {
  private scene: Phaser.Scene;
  private container?: Phaser.GameObjects.Container;
  private pulsing = false;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  get isOpen(): boolean {
    return !!this.container;
  }

  show(choices: DialogChoice[]): Promise<DialogChoice | undefined> {
    this.hide();
    const height = choices.length * ROW_H + 28;
    const top = 720 - height;

    this.container = this.scene.add.container(0, 0).setDepth(PANEL_DEPTH);
    const bg = this.scene.add.graphics();
    bg.fillStyle(0x140a04, 0.88);
    bg.fillRect(0, top, 1280, height);
    bg.lineStyle(3, 0xdfa848, 0.8);
    bg.lineBetween(0, top, 1280, top);
    this.container.add(bg);

    return new Promise((resolve) => {
      this.addCloseButton(top + height / 2, resolve);
      choices.forEach((choice, i) => {
        const t = this.scene.add
          .text(1240, top + 28 + i * ROW_H, he('◄ ' + choice.textHe), {
            fontFamily: GAME_FONT,
            fontSize: '28px',
            fontStyle: 'bold',
            color: '#e8d5a8',
            align: 'right',
          })
          .setOrigin(1, 0.5)
          .setPadding(8, 10, 8, 10); // grow the tap target beyond the glyphs
        t.setInteractive({ useHandCursor: true });
        t.on('pointerover', () => t.setColor('#ffffff'));
        t.on('pointerout', () => t.setColor('#e8d5a8'));
        t.on('pointerdown', (p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
          e.stopPropagation();
          void p;
          this.hide();
          resolve(choice);
        });
        this.container!.add(t);
      });
    });
  }

  /** Explicit way out of a dialog (resolves undefined → the menu loop ends). */
  private addCloseButton(cy: number, resolve: (c: DialogChoice | undefined) => void): void {
    const btn = this.scene.add
      .text(56, cy, he('✕ יציאה'), {
        fontFamily: GAME_FONT,
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#ffc9c9',
        stroke: '#241206',
        strokeThickness: 5,
      })
      .setOrigin(0, 0.5)
      .setPadding(10, 12, 10, 12);
    btn.setInteractive({ useHandCursor: true });
    btn.on('pointerover', () => btn.setColor('#ffffff'));
    btn.on('pointerout', () => btn.setColor('#ffc9c9'));
    btn.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
      e.stopPropagation();
      this.hide();
      resolve(undefined);
    });
    this.container!.add(btn);
  }

  /**
   * Draw the eye to the panel when the player clicks elsewhere — an open
   * menu otherwise reads as "the game is stuck".
   */
  pulse(): void {
    if (!this.container || this.pulsing) return;
    this.pulsing = true;
    audio.sfx('sfx_click', 0.35);
    this.scene.tweens.add({
      targets: this.container,
      y: -14,
      duration: 110,
      yoyo: true,
      repeat: 2,
      ease: 'Sine.InOut',
      onComplete: () => {
        this.pulsing = false;
        this.container?.setY(0);
      },
    });
  }

  hide(): void {
    this.container?.destroy();
    this.container = undefined;
    this.pulsing = false;
  }
}
