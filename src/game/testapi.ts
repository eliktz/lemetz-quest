/** Tiny automation API for E2E playtesting (drives real DOM mouse events). */
import type Phaser from 'phaser';
import { gameState } from '../engine/state';

function canvasPos(game: Phaser.Game, gx: number, gy: number) {
  const rect = game.canvas.getBoundingClientRect();
  return {
    clientX: rect.left + gx * (rect.width / 1280),
    clientY: rect.top + gy * (rect.height / 720),
  };
}

function fire(game: Phaser.Game, type: string, gx: number, gy: number, button = 0, buttons = 0) {
  game.canvas.dispatchEvent(
    new MouseEvent(type, { ...canvasPos(game, gx, gy), bubbles: true, cancelable: true, button, buttons }),
  );
}

export function installTestApi(game: Phaser.Game): void {
  const api = {
    move(gx: number, gy: number) {
      fire(game, 'mousemove', gx, gy);
    },
    click(gx: number, gy: number, button = 0) {
      fire(game, 'mousemove', gx, gy);
      fire(game, 'mousedown', gx, gy, button, button === 2 ? 2 : 1);
      fire(game, 'mouseup', gx, gy, button);
    },
    /** Press, wait holdMs, release (opens the verb coin). */
    hold(gx: number, gy: number, holdMs = 450): Promise<void> {
      fire(game, 'mousemove', gx, gy);
      fire(game, 'mousedown', gx, gy, 0, 1);
      return new Promise((resolve) =>
        setTimeout(() => {
          fire(game, 'mouseup', gx, gy);
          resolve();
        }, holdMs),
      );
    },
    state() {
      const scenes = game.scene.getScenes(true).map((s) => s.scene.key);
      const room = game.scene.getScene('Room') as unknown as {
        player?: { x: number; y: number };
        runner?: { running: boolean };
        speech?: { speaking: boolean };
        inventory?: { isOpen: boolean; selected?: string };
        coin?: { isOpen: boolean };
        choicePanel?: { isOpen: boolean };
      } | null;
      return {
        scenes,
        room: gameState.room,
        flags: { ...gameState.flags },
        inventory: [...gameState.inventory],
        player: room?.player ? [Math.round(room.player.x), Math.round(room.player.y)] : null,
        scriptRunning: room?.runner?.running ?? false,
        speaking: room?.speech?.speaking ?? false,
        invOpen: room?.inventory?.isOpen ?? false,
        invSelected: room?.inventory?.selected ?? null,
        coinOpen: room?.coin?.isOpen ?? false,
        choicesOpen: room?.choicePanel?.isOpen ?? false,
      };
    },
    texts() {
      const active = game.scene.getScenes(true);
      const out: { scene: string; depth: number; text: string; x: number; y: number }[] = [];
      const visit = (obj: Phaser.GameObjects.GameObject, sceneKey: string, baseDepth: number, ox: number, oy: number) => {
        const container = obj as Phaser.GameObjects.Container;
        if (obj.type === 'Container') {
          for (const child of container.list) visit(child, sceneKey, Math.max(baseDepth, container.depth), ox + container.x, oy + container.y);
          return;
        }
        const t = obj as Phaser.GameObjects.Text;
        if (t.type === 'Text' && t.visible && t.text) {
          out.push({
            scene: sceneKey,
            depth: Math.max(baseDepth, t.depth),
            text: t.text.replace(/‏/g, ''),
            x: Math.round(ox + t.x),
            y: Math.round(oy + t.y),
          });
        }
      };
      for (const s of active) {
        for (const child of s.children.list) visit(child, s.scene.key, 0, 0, 0);
      }
      return out;
    },
    reset() {
      gameState.reset();
      localStorage.clear();
      location.reload();
    },
  };
  (window as unknown as { __t: typeof api }).__t = api;
}
