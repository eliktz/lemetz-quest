/** Interpreter for ScriptStep sequences (interactions, cutscenes, dialogs). */
import { gameState } from './state';
import { audio } from './audio';
import type { DialogChoice, ScriptStep } from './types';

/** What a running script needs from the current room scene. */
export interface ScriptHost {
  say(actorId: string, text: string): Promise<void>;
  walk(actorId: string, x: number, y: number): Promise<void>;
  face(actorId: string, dir: 'left' | 'right'): void;
  moveActor(actorId: string, x: number, y: number): void;
  setActorVisible(actorId: string, visible: boolean): void;
  setHotspotHidden(hotspotId: string, hidden: boolean): void;
  showChoices(choices: DialogChoice[]): Promise<DialogChoice | undefined>;
  gotoRoom(roomId: string, x: number, y: number): void;
  onItemsChanged(): void;
  wait(ms: number): Promise<void>;
  shake(durationMs: number, intensity: number): void;
  win(): void;
}

export class ScriptRunner {
  private host: ScriptHost;
  /** True while a script is executing (blocks free interaction). */
  running = false;

  constructor(host: ScriptHost) {
    this.host = host;
  }

  async run(steps: ScriptStep[]): Promise<void> {
    const wasRunning = this.running;
    this.running = true;
    try {
      await this.runSteps(steps);
    } finally {
      this.running = wasRunning;
    }
  }

  private async runSteps(steps: ScriptStep[]): Promise<void> {
    for (const step of steps) {
      await this.runStep(step);
    }
  }

  private async runStep(step: ScriptStep): Promise<void> {
    if ('say' in step) return this.host.say(step.say[0], step.say[1]);
    if ('walk' in step) return this.host.walk(step.walk[0], step.walk[1], step.walk[2]);
    if ('face' in step) return this.host.face(step.face[0], step.face[1]);
    if ('moveActor' in step)
      return this.host.moveActor(step.moveActor[0], step.moveActor[1], step.moveActor[2]);
    if ('give' in step) {
      gameState.addItem(step.give);
      audio.sfx('sfx_pickup');
      this.host.onItemsChanged();
      return;
    }
    if ('remove' in step) {
      gameState.removeItem(step.remove);
      this.host.onItemsChanged();
      return;
    }
    if ('setFlag' in step) return void gameState.setFlag(step.setFlag[0], step.setFlag[1]);
    if ('ifFlag' in step) {
      const branch = gameState.getFlag(step.ifFlag) ? step.then : (step.else ?? []);
      return this.runSteps(branch);
    }
    if ('ifItem' in step) {
      const branch = gameState.hasItem(step.ifItem) ? step.then : (step.else ?? []);
      return this.runSteps(branch);
    }
    if ('playSfx' in step) return void audio.sfx(step.playSfx);
    if ('playMusic' in step) return void audio.playMusic(step.playMusic);
    if ('wait' in step) return this.host.wait(step.wait);
    if ('goto' in step)
      return void this.host.gotoRoom(step.goto[0], step.goto[1], step.goto[2]);
    if ('hideHotspot' in step) return void this.host.setHotspotHidden(step.hideHotspot, true);
    if ('showHotspot' in step) return void this.host.setHotspotHidden(step.showHotspot, false);
    if ('hideActor' in step) return void this.host.setActorVisible(step.hideActor, false);
    if ('showActor' in step) return void this.host.setActorVisible(step.showActor, true);
    if ('choice' in step) return this.runChoiceLoop(step.choice);
    if ('shake' in step) return void this.host.shake(step.shake[0], step.shake[1]);
    if ('win' in step) return void this.host.win();
  }

  private async runChoiceLoop(choices: DialogChoice[]): Promise<void> {
    for (;;) {
      const visible = choices.filter((c) => this.choiceVisible(c));
      if (visible.length === 0) return;
      const picked = await this.host.showChoices(visible);
      if (!picked) return;
      if (picked.onceFlag) gameState.setFlag(picked.onceFlag, true);
      await this.runSteps(picked.script);
      if (picked.endsDialog !== false) return;
    }
  }

  private choiceVisible(c: DialogChoice): boolean {
    if (c.onceFlag && gameState.getFlag(c.onceFlag)) return false;
    if (c.visibleIfFlag !== undefined) {
      const want = c.visibleIfValue ?? true;
      if (gameState.getFlag(c.visibleIfFlag) !== want) return false;
    }
    return true;
  }
}
