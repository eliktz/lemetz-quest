/** Victory screen: movie night with the Lemetz. */
import Phaser from 'phaser';
import { audio } from '../engine/audio';
import { gameState } from '../engine/state';
import { GAME_FONT, he } from '../engine/text';

const LINES = [
  'הצנצנת חזרה הביתה!',
  'פנדה הודה בביס הראשון בהיסטוריה. "בדיקת איכות!"',
  'הלמץ קיבל גרב על כל אוזן, והצטרף לערב הסרט.',
  'וסבתא מירה? היא כבר בדרך עם צנצנת רזרבית.',
  'כי לסבתא תמיד יש גיבוי.',
];

export class WinScene extends Phaser.Scene {
  constructor() {
    super('Win');
  }

  create(): void {
    audio.bind(this);
    audio.playMusic('music_finale');
    this.add.image(640, 360, 'title_art').setDisplaySize(1280, 720).setAlpha(0.55);
    this.add.rectangle(640, 360, 1280, 720, 0x140a04, 0.45);

    this.add
      .text(640, 130, he('סוף... בינתיים!'), {
        fontFamily: GAME_FONT,
        fontSize: '64px',
        fontStyle: 'bold',
        color: '#ffd76e',
        stroke: '#241206',
        strokeThickness: 10,
      })
      .setOrigin(0.5);

    LINES.forEach((line, i) => {
      const t = this.add
        .text(640, 240 + i * 56, he(line), {
          fontFamily: GAME_FONT,
          fontSize: '30px',
          fontStyle: 'bold',
          color: '#ffe9b3',
          stroke: '#241206',
          strokeThickness: 6,
        })
        .setOrigin(0.5)
        .setAlpha(0);
      this.tweens.add({ targets: t, alpha: 1, delay: 600 + i * 900, duration: 600 });
    });

    const btn = this.add
      .text(640, 610, he('לשחק שוב מההתחלה'), {
        fontFamily: GAME_FONT,
        fontSize: '34px',
        fontStyle: 'bold',
        color: '#ffe9b3',
        stroke: '#241206',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setAlpha(0);
    this.tweens.add({ targets: btn, alpha: 1, delay: 5500, duration: 600 });
    btn.setInteractive({ useHandCursor: true });
    btn.on('pointerover', () => btn.setColor('#ffffff'));
    btn.on('pointerout', () => btn.setColor('#ffe9b3'));
    btn.on('pointerdown', () => {
      gameState.reset();
      this.scene.start('Title');
    });
  }
}
