/**
 * Inventory bar (bottom of the screen) + item-on-cursor selection.
 * Click the satchel button (or press I) to toggle. Click an item to attach it
 * to the cursor; click a hotspot to use it there, or another item to combine.
 */
import Phaser from 'phaser';
import { gameState } from './state';
import { audio } from './audio';
import { GAME_FONT, he } from './text';
import type { ItemDef } from './types';

const BAR_DEPTH = 1100;
const SLOT = 84;

export class InventoryBar {
  private scene: Phaser.Scene;
  private items: Record<string, ItemDef>;
  private panel?: Phaser.GameObjects.Container;
  private toggleBtn: Phaser.GameObjects.Container;
  private cursorIcon?: Phaser.GameObjects.Image;
  private selectedId?: string;
  /** Called when the player clicks an item while another is selected. */
  onCombine?: (a: string, b: string) => void;
  /** When true, all inventory interaction is ignored (a script is running). */
  blocked?: () => boolean;

  constructor(scene: Phaser.Scene, items: Record<string, ItemDef>) {
    this.scene = scene;
    this.items = items;
    this.toggleBtn = this.makeToggleButton();
    this.refresh();
  }

  get selected(): string | undefined {
    return this.selectedId;
  }

  get isOpen(): boolean {
    return !!this.panel;
  }

  private makeToggleButton(): Phaser.GameObjects.Container {
    const c = this.scene.add.container(1210, 656).setDepth(BAR_DEPTH);
    const bg = this.scene.add.image(0, 0, 'coin-btn').setScale(1.15);
    const icon = this.scene.add
      .text(0, -2, '🎒', { fontSize: '38px', fontFamily: 'sans-serif' })
      .setOrigin(0.5);
    c.add([bg, icon]);
    bg.setInteractive({ useHandCursor: true });
    bg.on('pointerdown', (p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
      e.stopPropagation();
      void p;
      this.toggle();
    });
    return c;
  }

  toggle(): void {
    if (this.blocked?.()) return;
    if (this.panel) this.closePanel();
    else this.openPanel();
  }

  openPanel(): void {
    if (this.panel) this.panel.destroy();
    audio.sfx('sfx_click', 0.4);
    const ids = gameState.inventory;
    // Empty needs room for the "nothing yet" line; otherwise size to the slots.
    const width = ids.length === 0 ? 380 : ids.length * SLOT + 24;
    const x0 = 1140 - width;
    this.panel = this.scene.add.container(0, 0).setDepth(BAR_DEPTH);

    const bg = this.scene.add.graphics();
    bg.fillStyle(0x241206, 0.82);
    bg.fillRoundedRect(x0, 600, width, 112, 18);
    bg.lineStyle(3, 0xdfa848, 0.9);
    bg.strokeRoundedRect(x0, 600, width, 112, 18);
    this.panel.add(bg);

    ids.forEach((id, i) => this.addSlot(id, x0 + 24 + i * SLOT, 656));
    if (ids.length === 0) {
      const empty = this.scene.add
        .text(x0 + width / 2, 656, he('אין כלום בתיק... בינתיים'), {
          fontFamily: GAME_FONT,
          fontSize: '20px',
          color: '#c9a86b',
        })
        .setOrigin(0.5);
      this.panel.add(empty);
    }
  }

  private addSlot(id: string, x: number, y: number): void {
    const def = this.items[id];
    if (!def || !this.panel) return;
    const img = this.scene.add.image(x + SLOT / 2 - 12, y, def.icon);
    const scale = Math.min(64 / img.width, 64 / img.height);
    img.setScale(scale);
    if (this.selectedId === id) img.setAlpha(0.35);
    img.setInteractive({ useHandCursor: true });
    img.on('pointerdown', (p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
      e.stopPropagation();
      void p;
      this.clickItem(id);
    });
    img.on('pointerover', () => this.showName(def, x + SLOT / 2 - 12, y - 58));
    img.on('pointerout', () => this.hideName());
    this.panel.add(img);
  }

  private nameLabel?: Phaser.GameObjects.Text;

  private showName(def: ItemDef, x: number, y: number): void {
    this.hideName();
    this.nameLabel = this.scene.add
      .text(x, y, he(def.nameHe), {
        fontFamily: GAME_FONT,
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#ffe9b3',
        stroke: '#241206',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(BAR_DEPTH + 10);
  }

  private hideName(): void {
    this.nameLabel?.destroy();
    this.nameLabel = undefined;
  }

  private clickItem(id: string): void {
    if (this.blocked?.()) return;
    if (this.selectedId && this.selectedId !== id) {
      const other = this.selectedId;
      this.deselect();
      this.onCombine?.(other, id);
      return;
    }
    if (this.selectedId === id) {
      this.deselect();
      this.openPanel();
      return;
    }
    this.select(id);
  }

  select(id: string): void {
    this.deselect();
    const def = this.items[id];
    if (!def) return;
    this.selectedId = id;
    audio.sfx('sfx_click', 0.5);
    this.cursorIcon = this.scene.add.image(0, 0, def.icon).setDepth(1500);
    const scale = Math.min(56 / this.cursorIcon.width, 56 / this.cursorIcon.height);
    this.cursorIcon.setScale(scale);
    this.openPanel();
  }

  deselect(): void {
    this.selectedId = undefined;
    this.cursorIcon?.destroy();
    this.cursorIcon = undefined;
  }

  /** Keep the selected item icon glued to the pointer. */
  onMove(x: number, y: number): void {
    if (this.cursorIcon) this.cursorIcon.setPosition(x + 30, y + 26);
  }

  closePanel(): void {
    this.hideName();
    this.panel?.destroy();
    this.panel = undefined;
  }

  /** Re-render after inventory changes; opens briefly so the player sees the new item. */
  refresh(flash = false): void {
    if (this.panel || flash) this.openPanel();
    if (flash) {
      this.scene.time.delayedCall(2600, () => {
        if (!this.selectedId) this.closePanel();
      });
    }
  }

  destroy(): void {
    this.closePanel();
    this.deselect();
    this.toggleBtn.destroy();
  }
}
