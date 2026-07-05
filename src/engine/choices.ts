/** Dialog choice panel: Hebrew options at the bottom, SCUMM style. */
import Phaser from 'phaser';
import { GAME_FONT, he } from './text';
import type { DialogChoice } from './types';

const PANEL_DEPTH = 1400;

export class ChoicePanel {
  private scene: Phaser.Scene;
  private container?: Phaser.GameObjects.Container;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  get isOpen(): boolean {
    return !!this.container;
  }

  show(choices: DialogChoice[]): Promise<DialogChoice | undefined> {
    this.hide();
    const rowH = 44;
    const height = choices.length * rowH + 28;
    const top = 720 - height;

    this.container = this.scene.add.container(0, 0).setDepth(PANEL_DEPTH);
    const bg = this.scene.add.graphics();
    bg.fillStyle(0x140a04, 0.88);
    bg.fillRect(0, top, 1280, height);
    bg.lineStyle(3, 0xdfa848, 0.8);
    bg.lineBetween(0, top, 1280, top);
    this.container.add(bg);

    return new Promise((resolve) => {
      choices.forEach((choice, i) => {
        const t = this.scene.add
          .text(1240, top + 24 + i * rowH, he('◄ ' + choice.textHe), {
            fontFamily: GAME_FONT,
            fontSize: '26px',
            fontStyle: 'bold',
            color: '#e8d5a8',
            align: 'right',
          })
          .setOrigin(1, 0.5);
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

  hide(): void {
    this.container?.destroy();
    this.container = undefined;
  }
}
