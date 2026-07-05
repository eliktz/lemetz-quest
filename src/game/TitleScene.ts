/** Title screen: new game / continue. */
import Phaser from 'phaser';
import { audio } from '../engine/audio';
import { gameState, hasSave } from '../engine/state';
import { GAME_FONT, he } from '../engine/text';
import { content } from './content';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create(): void {
    audio.bind(this);
    this.add.image(640, 360, 'title_art').setDisplaySize(1280, 720);
    const shade = this.add.rectangle(640, 620, 1280, 220, 0x140a04, 0.35);
    shade.setDepth(1);

    const title = this.add
      .text(640, 90, he('למץ קווסט'), {
        fontFamily: GAME_FONT,
        fontSize: '92px',
        fontStyle: 'bold',
        color: '#ffd76e',
        stroke: '#2a1206',
        strokeThickness: 14,
      })
      .setOrigin(0.5)
      .setDepth(2);
    title.setShadow(0, 6, 'rgba(0,0,0,0.55)', 10);
    this.add
      .text(640, 168, he('ליל השוקו הגדול'), {
        fontFamily: GAME_FONT,
        fontSize: '40px',
        fontStyle: 'bold',
        color: '#ffe9b3',
        stroke: '#2a1206',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(2);
    this.tweens.add({ targets: title, scale: 1.03, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.InOut' });

    this.makeButton(640, 560, 'הרפתקה חדשה', () => this.startNew());
    if (hasSave()) {
      this.makeButton(640, 640, 'המשך מאיפה שהפסקנו', () => this.continueGame());
    }

    const credit = this.add
      .text(1268, 708, he('יונתן ופנדה בהרפתקה קלאסית'), {
        fontFamily: GAME_FONT,
        fontSize: '20px',
        color: '#ffe9b3',
        stroke: '#241206',
        strokeThickness: 4,
      })
      .setOrigin(1, 1)
      .setDepth(2);
    credit.setAlpha(0.9);
  }

  private makeButton(x: number, y: number, label: string, onClick: () => void): void {
    const t = this.add
      .text(x, y, he(label), {
        fontFamily: GAME_FONT,
        fontSize: '38px',
        fontStyle: 'bold',
        color: '#ffe9b3',
        stroke: '#241206',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(2);
    t.setInteractive({ useHandCursor: true });
    t.on('pointerover', () => t.setColor('#ffffff').setScale(1.06));
    t.on('pointerout', () => t.setColor('#ffe9b3').setScale(1));
    t.on('pointerdown', () => {
      audio.sfx('sfx_click', 0.5);
      onClick();
    });
  }

  private startNew(): void {
    gameState.reset();
    gameState.pos = [...content.startPos] as [number, number];
    this.scene.start('Room', {
      content,
      roomId: content.startRoom,
      x: content.startPos[0],
      y: content.startPos[1],
    });
  }

  private continueGame(): void {
    if (!gameState.load()) return this.startNew();
    this.scene.start('Room', {
      content,
      roomId: gameState.room,
      x: gameState.pos[0],
      y: gameState.pos[1],
    });
  }
}
