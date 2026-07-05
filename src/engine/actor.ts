/** An actor (player or NPC): sprite with poses, walking animation, depth scaling. */
import Phaser from 'phaser';
import type { ActorDef, RoomDef } from './types';

const WALK_SPEED = 260; // px/sec at scale 1
const WALK_FRAME_MS = 160;

export class Actor {
  readonly def: ActorDef;
  readonly sprite: Phaser.GameObjects.Sprite;
  private scene: Phaser.Scene;
  private room: RoomDef;
  private dir: 'left' | 'right' = 'right';
  private walkTween?: Phaser.Tweens.Tween;
  private walkFrameTimer?: Phaser.Time.TimerEvent;
  private walkFrameToggle = false;
  private talkTween?: Phaser.Tweens.Tween;

  constructor(scene: Phaser.Scene, def: ActorDef, room: RoomDef, x: number, y: number) {
    this.scene = scene;
    this.def = def;
    this.room = room;
    this.sprite = scene.add.sprite(x, y, def.textures.standFront);
    this.sprite.setOrigin(0.5, 1); // feet anchor
    this.applyDepth();
  }

  get x(): number {
    return this.sprite.x;
  }

  get y(): number {
    return this.sprite.y;
  }

  /** Height of the head above the feet in current scale (for speech placement). */
  get headY(): number {
    return this.sprite.y - this.sprite.displayHeight;
  }

  setPosition(x: number, y: number): void {
    this.sprite.setPosition(x, y);
    this.applyDepth();
  }

  setVisible(v: boolean): void {
    this.sprite.setVisible(v);
  }

  face(dir: 'left' | 'right'): void {
    this.dir = dir;
    const artFacesRight = this.def.facesRight !== false;
    this.sprite.setFlipX(artFacesRight ? dir === 'left' : dir === 'right');
  }

  faceToward(x: number): void {
    this.face(x < this.sprite.x ? 'left' : 'right');
  }

  /** Depth-scale by y and y-sort. */
  private applyDepth(): void {
    const d = this.room.depthScale;
    const t = Phaser.Math.Clamp((this.sprite.y - d.yTop) / (d.yBottom - d.yTop), 0, 1);
    const scale = d.scaleTop + (d.scaleBottom - d.scaleTop) * t;
    const textureH = this.sprite.height || 1;
    this.sprite.setScale((this.def.height / textureH) * scale);
    this.sprite.setDepth(10 + this.sprite.y / 10);
  }

  /** Walk in a straight line; resolves when arrived (or immediately if already there). */
  walkTo(x: number, y: number): Promise<void> {
    this.stopWalk();
    const distPx = Math.hypot(x - this.sprite.x, y - this.sprite.y);
    if (distPx < 4) return Promise.resolve();
    this.faceToward(x);
    this.startWalkCycle();
    return new Promise((resolve) => {
      this.walkTween = this.scene.tweens.add({
        targets: this.sprite,
        x,
        y,
        duration: (distPx / WALK_SPEED) * 1000,
        onUpdate: () => this.applyDepth(),
        onComplete: () => {
          this.stopWalk();
          resolve();
        },
        onStop: () => resolve(),
      });
    });
  }

  stopWalk(): void {
    this.walkTween?.stop();
    this.walkTween = undefined;
    this.walkFrameTimer?.remove();
    this.walkFrameTimer = undefined;
    this.setPose('standSide');
  }

  private startWalkCycle(): void {
    const { walkA, walkB, standSide } = this.def.textures;
    const frames = [walkA ?? standSide, walkB ?? standSide];
    this.sprite.setTexture(frames[0]);
    this.applyFlip();
    this.walkFrameTimer = this.scene.time.addEvent({
      delay: WALK_FRAME_MS,
      loop: true,
      callback: () => {
        this.walkFrameToggle = !this.walkFrameToggle;
        this.sprite.setTexture(frames[this.walkFrameToggle ? 1 : 0]);
        this.applyFlip();
        this.applyDepth();
      },
    });
  }

  setPose(pose: 'standFront' | 'standSide'): void {
    this.sprite.setTexture(this.def.textures[pose]);
    this.applyFlip();
    this.applyDepth();
  }

  private applyFlip(): void {
    this.face(this.dir);
  }

  /** Gentle bounce while talking. */
  startTalking(): void {
    this.stopTalking();
    this.talkTween = this.scene.tweens.add({
      targets: this.sprite,
      scaleY: this.sprite.scaleY * 1.03,
      duration: 140,
      yoyo: true,
      repeat: -1,
    });
  }

  stopTalking(): void {
    if (this.talkTween) {
      this.talkTween.stop();
      this.talkTween = undefined;
      this.applyDepth();
    }
  }

  destroy(): void {
    this.stopWalk();
    this.stopTalking();
    this.sprite.destroy();
  }
}
