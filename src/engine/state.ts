/** Global game state: flags, inventory, current room. Persisted to localStorage. */

const SAVE_KEY = 'lemetz-quest-save-v1';

export interface SaveData {
  flags: Record<string, boolean>;
  inventory: string[];
  room: string;
  pos: [number, number];
}

export class GameState {
  flags: Record<string, boolean> = {};
  inventory: string[] = [];
  room = '';
  pos: [number, number] = [640, 600];

  getFlag(name: string): boolean {
    return !!this.flags[name];
  }

  setFlag(name: string, value: boolean): void {
    this.flags[name] = value;
    this.save();
  }

  hasItem(id: string): boolean {
    return this.inventory.includes(id);
  }

  addItem(id: string): void {
    if (!this.hasItem(id)) this.inventory.push(id);
    this.save();
  }

  removeItem(id: string): void {
    this.inventory = this.inventory.filter((i) => i !== id);
    this.save();
  }

  save(): void {
    const data: SaveData = {
      flags: this.flags,
      inventory: this.inventory,
      room: this.room,
      pos: this.pos,
    };
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
      /* private mode etc. — play without saving */
    }
  }

  load(): boolean {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw) as SaveData;
      this.flags = data.flags ?? {};
      this.inventory = data.inventory ?? [];
      this.room = data.room ?? '';
      this.pos = data.pos ?? [640, 600];
      return !!this.room;
    } catch {
      return false;
    }
  }

  reset(): void {
    this.flags = {};
    this.inventory = [];
    this.room = '';
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      /* ignore */
    }
  }
}

/** Single shared instance. */
export const gameState = new GameState();

/** True if a resumable save exists (without touching the live state). */
export function hasSave(): boolean {
  return new GameState().load();
}
