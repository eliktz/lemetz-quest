/** Music + SFX with a persisted mute toggle. */
import Phaser from 'phaser';

const MUTE_KEY = 'lemetz-quest-muted';

class AudioManager {
  private scene?: Phaser.Scene;
  private music?: Phaser.Sound.BaseSound;
  private currentMusicKey = '';

  bind(scene: Phaser.Scene): void {
    this.scene = scene;
    scene.sound.mute = this.isMuted();
  }

  isMuted(): boolean {
    try {
      return localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      return false;
    }
  }

  toggleMute(): boolean {
    const muted = !this.isMuted();
    try {
      localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch {
      /* ignore */
    }
    if (this.scene) this.scene.sound.mute = muted;
    return muted;
  }

  playMusic(key: string): void {
    if (!this.scene || this.currentMusicKey === key) return;
    this.music?.stop();
    this.music = this.scene.sound.add(key, { loop: true, volume: 0.35 });
    this.music.play();
    this.currentMusicKey = key;
  }

  sfx(key: string, volume = 0.7): void {
    if (!this.scene) return;
    if (this.scene.cache.audio.exists(key)) this.scene.sound.play(key, { volume });
  }
}

export const audio = new AudioManager();
