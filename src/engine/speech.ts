/** Speech lines above actors' heads, LucasArts style. Click skips. */
import Phaser from 'phaser';
import { Actor } from './actor';
import { clampToScreen, makeSpeechText } from './text';

const SPEECH_DEPTH = 1200;

export class Speech {
  private scene: Phaser.Scene;
  private current?: { text: Phaser.GameObjects.Text; actor?: Actor; done: () => void };
  private timer?: Phaser.Time.TimerEvent;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  /** True while a line is on screen. */
  get speaking(): boolean {
    return !!this.current;
  }

  /** Show a line above the actor (or at a fixed anchor); resolves when finished or skipped. */
  say(actor: Actor | undefined, line: string, color: string, anchor?: [number, number]): Promise<void> {
    this.skip();
    return new Promise((resolve) => {
      const x = actor ? actor.x : (anchor?.[0] ?? 640);
      const y = actor ? actor.headY - 16 : (anchor?.[1] ?? 220);
      const text = makeSpeechText(this.scene, x, y, line, { color });
      text.setDepth(SPEECH_DEPTH);
      clampToScreen(text);
      actor?.startTalking();

      const finish = () => {
        this.timer?.remove();
        this.timer = undefined;
        actor?.stopTalking();
        text.destroy();
        this.current = undefined;
        resolve();
      };
      this.current = { text, actor, done: finish };
      const duration = 1100 + line.length * 55;
      this.timer = this.scene.time.delayedCall(duration, finish);
    });
  }

  /** Skip the current line (used by global click handler). */
  skip(): void {
    this.current?.done();
  }
}
