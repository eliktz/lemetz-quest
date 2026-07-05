/** Loads fonts and assets, then hands off to the title screen. */
import Phaser from 'phaser';
import { AUDIO, IMAGES } from './assets';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    const barBg = this.add.rectangle(640, 380, 424, 26, 0x241206).setStrokeStyle(3, 0xdfa848);
    const bar = this.add.rectangle(430, 380, 2, 18, 0xdfa848).setOrigin(0, 0.5);
    this.add
      .text(640, 330, 'Lemetz Quest', { fontFamily: 'sans-serif', fontSize: '40px', color: '#ffe9b3' })
      .setOrigin(0.5);
    this.load.on('progress', (v: number) => bar.setSize(420 * v, 18));
    this.load.on('complete', () => {
      barBg.destroy();
      bar.destroy();
    });

    for (const [key, path] of Object.entries(IMAGES)) this.load.image(key, path);
    for (const [key, path] of Object.entries(AUDIO)) this.load.audio(key, path);
  }

  create(): void {
    this.fillMissingTextures();
    void this.loadFonts().then(() => this.scene.start('Title'));
  }

  /** Placeholder texture for any image that failed to load (art still generating). */
  private fillMissingTextures(): void {
    const colors = [0x4a6fa5, 0x9a6fb0, 0x5aa06a, 0xa05a5a, 0xb08a4a];
    let i = 0;
    for (const key of Object.keys(IMAGES)) {
      if (this.textures.exists(key)) continue;
      const g = this.add.graphics();
      const isBg = key.startsWith('bg_') || key === 'title_art';
      const w = isBg ? 1280 : 120;
      const h = isBg ? 720 : 220;
      g.fillStyle(colors[i++ % colors.length], 1);
      g.fillRect(0, 0, w, h);
      g.generateTexture(key, w, h);
      g.destroy();
      console.warn(`missing texture, using placeholder: ${key}`);
    }
  }

  private async loadFonts(): Promise<void> {
    try {
      const fredoka = new FontFace('Fredoka', 'url(assets/fonts/Fredoka.ttf)', {
        weight: '300 700',
      });
      const varela = new FontFace('Varela Round', 'url(assets/fonts/VarelaRound.ttf)');
      const loaded = await Promise.all([fredoka.load(), varela.load()]);
      const fontSet = document.fonts as unknown as { add(f: FontFace): void };
      loaded.forEach((f) => fontSet.add(f));
      // Warm the shaper with a Hebrew sample so first Text measures correctly.
      await document.fonts.load('bold 30px Fredoka', 'שלום עולם');
    } catch (e) {
      console.warn('Font loading failed, falling back to system fonts', e);
    }
  }
}
