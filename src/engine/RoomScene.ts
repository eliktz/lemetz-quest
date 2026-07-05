/** The main scene: renders a room and runs all interaction. */
import Phaser from 'phaser';
import { Actor } from './actor';
import { audio } from './audio';
import { ChoicePanel } from './choices';
import { clampToPolygon, pointInPolygon, polygonCentroid } from './geometry';
import { InventoryBar } from './inventory';
import { ScriptRunner, type ScriptHost } from './script';
import { Speech } from './speech';
import { gameState } from './state';
import { GAME_FONT, he, clampToScreen } from './text';
import type {
  ActorPlacement,
  DialogChoice,
  ExitDef,
  GameContent,
  HotspotDef,
  RoomDef,
  ScriptStep,
  Vec2,
} from './types';
import { VerbCoin, type Verb } from './verbcoin';

const HOLD_MS = 300;
/** A press that travels farther than this between down and up is a drag, not a tap. */
const TAP_SLOP_PX = 16;

type Target =
  | { kind: 'hotspot'; hotspot: HotspotDef }
  | { kind: 'actor'; placement: ActorPlacement; actor: Actor }
  | { kind: 'exit'; exit: ExitDef };

export class RoomScene extends Phaser.Scene implements ScriptHost {
  private content!: GameContent;
  private room!: RoomDef;
  private player!: Actor;
  private npcs = new Map<string, { actor: Actor; placement: ActorPlacement }>();
  private speech!: Speech;
  private coin!: VerbCoin;
  private inventory!: InventoryBar;
  private choicePanel!: ChoicePanel;
  private runner!: ScriptRunner;
  private hoverLabel!: Phaser.GameObjects.Text;
  private holdTimer?: Phaser.Time.TimerEvent;
  private downInfo?: { x: number; y: number };
  private revealMarks?: Phaser.GameObjects.Container;
  private interactionSeq = 0;
  private lastExitClick = 0;

  constructor() {
    super('Room');
  }

  init(data: { content?: GameContent; roomId?: string; x?: number; y?: number }): void {
    if (data.content) this.content = data.content;
    const roomId = data.roomId ?? this.content.startRoom;
    this.room = this.content.rooms[roomId];
    gameState.room = roomId;
    if (data.x !== undefined && data.y !== undefined) gameState.pos = [data.x, data.y];
    gameState.save();
  }

  create(): void {
    audio.bind(this);
    VerbCoin.prepareTextures(this);
    this.cameras.main.fadeIn(350, 0, 0, 0);

    const bg = this.add.image(640, 360, this.room.background);
    bg.setDisplaySize(1280, 720).setDepth(0);

    this.createActors();
    this.speech = new Speech(this);
    this.coin = new VerbCoin(this);
    this.choicePanel = new ChoicePanel(this);
    this.inventory = new InventoryBar(this, this.content.items);
    this.inventory.onCombine = (a, b) => void this.combineItems(a, b);
    this.inventory.blocked = () => this.runner.running;
    this.runner = new ScriptRunner(this);
    this.hoverLabel = this.makeHoverLabel();
    this.makeCornerButtons();
    this.bindInput();

    if (this.room.music) audio.playMusic(this.room.music);
    if (this.room.onEnter) void this.runner.run(this.room.onEnter);
    if (new URLSearchParams(location.search).has('debug')) this.drawDebug();
  }

  private drawDebug(): void {
    const g = this.add.graphics().setDepth(2000).setAlpha(0.55);
    const poly = (pts: Vec2[], color: number) => {
      g.lineStyle(2, color, 1);
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (const [x, y] of pts.slice(1)) g.lineTo(x, y);
      g.closePath();
      g.strokePath();
    };
    poly(this.room.walkArea, 0x00ff00);
    for (const hs of this.room.hotspots) if (!this.hotspotHidden(hs)) poly(hs.polygon, 0xffcc00);
    for (const exit of this.room.exits) poly(exit.polygon, 0xff4444);
    this.add
      .text(8, 690, `room: ${this.room.id}`, { fontSize: '16px', color: '#0f0' })
      .setDepth(2000);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      // eslint-disable-next-line no-console
      console.log(`[debug] click ${Math.round(p.worldX)},${Math.round(p.worldY)}`);
    });
  }

  private createActors(): void {
    const [px, py] = gameState.pos;
    const playerDef = this.content.actors[this.content.playerActorId];
    this.player = new Actor(this, playerDef, this.room, px, py);
    this.npcs.clear();
    for (const placement of this.room.actors) {
      const def = this.content.actors[placement.actorId];
      const actor = new Actor(this, def, this.room, placement.x, placement.y);
      actor.face(placement.dir ?? 'left');
      actor.setPose('standFront');
      if (placement.hidden && !gameState.getFlag(`shown:${placement.actorId}`)) {
        actor.setVisible(false);
      }
      this.npcs.set(placement.actorId, { actor, placement });
    }
  }

  private makeHoverLabel(): Phaser.GameObjects.Text {
    return this.add
      .text(0, 0, '', {
        fontFamily: GAME_FONT,
        fontSize: '24px',
        fontStyle: 'bold',
        color: '#ffe9b3',
        stroke: '#241206',
        strokeThickness: 5,
      })
      .setOrigin(0.5, 1)
      .setDepth(1500);
  }

  private makeCornerButtons(): void {
    const mute = this.makeIconButton(16, audio.isMuted() ? '🔇' : '🔊', () => {
      mute.setText(audio.toggleMute() ? '🔇' : '🔊');
    });
    void mute;
    this.makeIconButton(82, '✨', () => this.revealHotspots());
  }

  private makeIconButton(x: number, emoji: string, onTap: () => void): Phaser.GameObjects.Text {
    const btn = this.add
      .text(x, 14, emoji, { fontSize: '32px', fontFamily: 'sans-serif' })
      .setOrigin(0, 0)
      .setDepth(1500)
      .setAlpha(0.8)
      .setPadding(10); // generous tap target for touch
    btn.setInteractive({ useHandCursor: true });
    btn.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
      e.stopPropagation();
      onTap();
    });
    return btn;
  }

  /**
   * Touch replacement for mouse hover: flash a pulsing marker + name on every
   * visible hotspot, NPC, and exit for a couple of seconds.
   */
  private revealHotspots(): void {
    if (this.runner.running || this.coin.isOpen) return;
    this.revealMarks?.destroy();
    audio.sfx('sfx_coin', 0.45);
    const marks = this.add.container(0, 0).setDepth(1500);
    this.revealMarks = marks;
    const mark = (x: number, y: number, name: string) => {
      const ring = this.add.circle(x, y, 24, 0xffd76e, 0.2).setStrokeStyle(4, 0xffd76e, 0.95);
      const label = this.add
        .text(x, y - 34, he(name), {
          fontFamily: GAME_FONT,
          fontSize: '22px',
          fontStyle: 'bold',
          color: '#ffe9b3',
          stroke: '#241206',
          strokeThickness: 5,
        })
        .setOrigin(0.5, 1);
      clampToScreen(label);
      marks.add([ring, label]);
    };
    for (const hs of this.room.hotspots) {
      if (this.hotspotHidden(hs)) continue;
      const [cx, cy] = polygonCentroid(hs.polygon);
      mark(cx, cy, hs.nameHe);
    }
    for (const exit of this.room.exits) {
      const [cx, cy] = polygonCentroid(exit.polygon);
      mark(cx, cy, '⬅ ' + exit.nameHe);
    }
    for (const [actorId, { actor }] of this.npcs) {
      if (actor.sprite.visible) mark(actor.x, actor.headY + 20, this.content.actors[actorId].nameHe);
    }
    this.tweens.add({ targets: marks, alpha: { from: 1, to: 0.3 }, duration: 400, yoyo: true, repeat: 5 });
    this.time.delayedCall(2600, () => {
      if (this.revealMarks === marks) this.revealMarks = undefined;
      marks.destroy();
    });
  }

  // ---------------------------------------------------------------- input

  private bindInput(): void {
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onPointerMove(p));
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onPointerDown(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onPointerUp(p));
    this.input.keyboard?.on('keydown-I', () => this.inventory.toggle());
    this.input.keyboard?.on('keydown-ESC', () => this.speech.skip());
  }

  private onPointerMove(p: Phaser.Input.Pointer): void {
    this.inventory.onMove(p.worldX, p.worldY);
    this.coin.onMove(p.worldX, p.worldY);
    this.updateHover(p.worldX, p.worldY);
  }

  private onPointerDown(p: Phaser.Input.Pointer): void {
    const x = p.worldX;
    const y = p.worldY;
    if (this.runner.running) {
      this.speech.skip();
      // An open dialog menu reads as "stuck" — bounce it instead of ignoring the click.
      if (this.choicePanel.isOpen) this.choicePanel.pulse();
      return;
    }
    if (this.coin.isOpen && this.coin.onDown(x, y)) return;
    if (p.rightButtonDown()) {
      this.onRightClick(x, y);
      return;
    }
    this.downInfo = { x, y };
    // Legacy gesture: pressing and holding on a target opens the coin mid-press
    // (drag to a verb and release). Taps are handled on pointerup.
    const target = this.hitTest(x, y);
    if (target && target.kind !== 'exit' && !this.inventory.selected) {
      this.holdTimer = this.time.delayedCall(HOLD_MS, () => {
        this.holdTimer = undefined;
        this.downInfo = undefined;
        void this.openCoinOn(target, x, y, true);
      });
    }
  }

  /** All tap actions run on release — touch-friendly, and drags can't misfire. */
  private onPointerUp(p: Phaser.Input.Pointer): void {
    this.holdTimer?.remove();
    this.holdTimer = undefined;
    const info = this.downInfo;
    this.downInfo = undefined;
    if (this.coin.isOpen) {
      this.coin.onUp(p.worldX, p.worldY);
      return;
    }
    if (!info || this.runner.running) return;
    const x = p.worldX;
    const y = p.worldY;
    if (Math.hypot(x - info.x, y - info.y) > TAP_SLOP_PX) return;
    const target = this.hitTest(x, y);
    if (this.inventory.selected) {
      void this.useSelectedItem(target, x, y);
      return;
    }
    if (!target) {
      this.walkToFloor(x, y);
      return;
    }
    if (target.kind === 'exit') {
      this.clickExit(target.exit);
      return;
    }
    // Single tap on a hotspot/actor opens the verb coin (sticky two-step mode).
    void this.openCoinOn(target, x, y, false);
  }

  private onRightClick(x: number, y: number): void {
    if (this.inventory.selected) {
      this.inventory.deselect();
      return;
    }
    const target = this.hitTest(x, y);
    if (target) void this.performVerb(target, 'look', [x, y]);
  }

  private updateHover(x: number, y: number): void {
    const target = this.coin.isOpen || this.runner.running ? undefined : this.hitTest(x, y);
    if (!target) {
      this.hoverLabel.setVisible(false);
      this.game.canvas.style.cursor = 'crosshair';
      return;
    }
    const name =
      target.kind === 'exit'
        ? '⬅ ' + target.exit.nameHe
        : target.kind === 'actor'
          ? this.content.actors[target.placement.actorId].nameHe
          : target.hotspot.nameHe;
    this.hoverLabel.setText(he(name)).setPosition(x, y - 18).setVisible(true);
    clampToScreen(this.hoverLabel);
    this.game.canvas.style.cursor = 'pointer';
  }

  // ------------------------------------------------------------ hit testing

  private hotspotHidden(hs: HotspotDef): boolean {
    const flag = `hidden:${this.room.id}:${hs.id}`;
    if (flag in gameState.flags) return gameState.getFlag(flag);
    return !!hs.hidden;
  }

  private hitTest(x: number, y: number): Target | undefined {
    for (const [, { actor, placement }] of this.npcs) {
      if (!actor.sprite.visible) continue;
      if (actor.sprite.getBounds().contains(x, y)) return { kind: 'actor', placement, actor };
    }
    for (const hs of this.room.hotspots) {
      if (this.hotspotHidden(hs)) continue;
      if (pointInPolygon(x, y, hs.polygon)) return { kind: 'hotspot', hotspot: hs };
    }
    for (const exit of this.room.exits) {
      if (pointInPolygon(x, y, exit.polygon)) return { kind: 'exit', exit };
    }
    return undefined;
  }

  // ------------------------------------------------------------ interactions

  private defaultVerb(target: Target): Verb {
    if (target.kind === 'actor') return 'talk';
    if (target.kind === 'hotspot') {
      if (target.hotspot.defaultVerb) return target.hotspot.defaultVerb;
      if (target.hotspot.use) return 'use';
      if (target.hotspot.talk) return 'talk';
    }
    return 'look';
  }

  private async openCoinOn(target: Target, x: number, y: number, held: boolean): Promise<void> {
    this.hoverLabel.setVisible(false);
    this.interactionSeq++; // invalidate any in-flight approach from a previous tap
    const name =
      target.kind === 'exit'
        ? target.exit.nameHe
        : target.kind === 'actor'
          ? this.content.actors[target.placement.actorId].nameHe
          : target.hotspot.nameHe;
    const verb = await this.coin.open(x, y, held, name, this.defaultVerb(target));
    if (verb) await this.performVerb(target, verb, [x, y]);
  }

  private targetScript(target: Target, verb: 'look' | 'use' | 'talk'): ScriptStep[] | undefined {
    const src = target.kind === 'exit' ? undefined : target.kind === 'actor' ? target.placement : target.hotspot;
    return src?.[verb];
  }

  private fallbackLine(kind: 'look' | 'use' | 'talk' | 'useItem' | 'combine'): ScriptStep[] {
    const lines = this.content.defaults[kind];
    const line = lines[Math.floor(Math.random() * lines.length)];
    return [{ say: [this.content.playerActorId, line] }];
  }

  private async performVerb(target: Target, verb: Verb, clickAt: Vec2): Promise<void> {
    // 'walk' just moves the player to where they tapped — no approach, no script.
    if (verb === 'walk') return void this.walkToFloor(clickAt[0], clickAt[1]);
    const arrived = await this.approachTarget(target, clickAt);
    if (!arrived) return;
    const script = this.targetScript(target, verb) ?? this.fallbackLine(verb);
    await this.runner.run(script);
  }

  /** Walk the player to the target's stand point. False if interrupted. */
  private async approachTarget(target: Target, clickAt: Vec2): Promise<boolean> {
    const spot =
      target.kind === 'exit'
        ? target.exit.walkTo
        : target.kind === 'actor'
          ? ([target.placement.x + (target.placement.dir === 'right' ? 90 : -90), target.placement.y] as Vec2)
          : (target.hotspot.walkTo ?? clickAt);
    const [wx, wy] = clampToPolygon(spot[0], spot[1], this.room.walkArea);
    const seq = ++this.interactionSeq;
    await this.player.walkTo(wx, wy);
    if (seq !== this.interactionSeq) return false;
    if (target.kind === 'hotspot' && target.hotspot.faceDir) this.player.face(target.hotspot.faceDir);
    else {
      const fx = target.kind === 'actor' ? target.placement.x : clickAt[0];
      this.player.faceToward(fx);
    }
    if (target.kind === 'actor') target.actor.faceToward(this.player.x);
    this.player.setPose(target.kind === 'actor' ? 'standSide' : 'standFront');
    return true;
  }

  private walkToFloor(x: number, y: number): void {
    const [wx, wy] = clampToPolygon(x, y, this.room.walkArea);
    this.interactionSeq++;
    void this.player.walkTo(wx, wy);
  }

  private clickExit(exit: ExitDef): void {
    const now = this.time.now;
    const instant = now - this.lastExitClick < 350;
    this.lastExitClick = now;
    if (exit.enabledIfFlag && !gameState.getFlag(exit.enabledIfFlag)) {
      void (async () => {
        const arrived = await this.approachTarget({ kind: 'exit', exit }, exit.walkTo);
        if (arrived) await this.runner.run(exit.lockedScript ?? this.fallbackLine('use'));
      })();
      return;
    }
    void (async () => {
      if (!instant) {
        const arrived = await this.approachTarget({ kind: 'exit', exit }, exit.walkTo);
        if (!arrived) return;
      }
      audio.sfx('sfx_door', 0.4);
      this.gotoRoom(exit.goto[0], exit.goto[1], exit.goto[2]);
    })();
  }

  private async useSelectedItem(target: Target | undefined, x: number, y: number): Promise<void> {
    const itemId = this.inventory.selected!;
    if (!target) {
      this.inventory.deselect();
      this.walkToFloor(x, y);
      return;
    }
    if (target.kind === 'exit') {
      this.inventory.deselect();
      this.clickExit(target.exit);
      return;
    }
    const src = target.kind === 'actor' ? target.placement : target.hotspot;
    this.inventory.deselect();
    this.inventory.closePanel();
    const arrived = await this.approachTarget(target, [x, y]);
    if (!arrived) return;
    const script = src.useItem?.[itemId] ?? this.fallbackLine('useItem');
    await this.runner.run(script);
  }

  private async combineItems(a: string, b: string): Promise<void> {
    const script =
      this.content.items[a]?.combine?.[b] ??
      this.content.items[b]?.combine?.[a] ??
      this.fallbackLine('combine');
    this.inventory.closePanel();
    await this.runner.run(script);
  }

  // ------------------------------------------------------------- ScriptHost

  private actorById(id: string): Actor | undefined {
    if (id === this.content.playerActorId) return this.player;
    return this.npcs.get(id)?.actor;
  }

  async say(actorId: string, text: string): Promise<void> {
    const def = this.content.actors[actorId];
    const actor = this.actorById(actorId);
    const color = def?.speechColor ?? '#ffffff';
    if (actor && actor.sprite.visible) return this.speech.say(actor, text, color);
    return this.speech.say(undefined, text, color, this.room.voices?.[actorId]);
  }

  async walk(actorId: string, x: number, y: number): Promise<void> {
    const actor = this.actorById(actorId);
    if (!actor) return;
    if (actor === this.player) this.interactionSeq++;
    await actor.walkTo(x, y);
    gameState.pos = [this.player.x, this.player.y];
  }

  face(actorId: string, dir: 'left' | 'right'): void {
    this.actorById(actorId)?.face(dir);
  }

  moveActor(actorId: string, x: number, y: number): void {
    this.actorById(actorId)?.setPosition(x, y);
  }

  setActorVisible(actorId: string, visible: boolean): void {
    this.actorById(actorId)?.setVisible(visible);
    gameState.setFlag(`shown:${actorId}`, visible);
  }

  setHotspotHidden(hotspotId: string, hidden: boolean): void {
    gameState.setFlag(`hidden:${this.room.id}:${hotspotId}`, hidden);
  }

  showChoices(choices: DialogChoice[]): Promise<DialogChoice | undefined> {
    return this.choicePanel.show(choices);
  }

  gotoRoom(roomId: string, x: number, y: number): void {
    this.interactionSeq++;
    this.inventory.destroy();
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.restart({ roomId, x, y });
    });
  }

  onItemsChanged(): void {
    this.inventory.refresh(true);
  }

  wait(ms: number): Promise<void> {
    return new Promise((resolve) => this.time.delayedCall(ms, resolve));
  }

  shake(durationMs: number, intensity: number): void {
    this.cameras.main.shake(durationMs, intensity);
  }

  win(): void {
    this.scene.start('Win');
  }
}
