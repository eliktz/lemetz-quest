/** Loaded game content + derivations shared across views. */
import type { ContentSnapshot, PuzzleGraph, RoomDef } from '../shared/api';
import { getContent, getGraph } from './api';
import { emptyContext, type BuilderContext } from './scriptBuilder';
import type { SelectOption } from './dom';

interface Store {
  snapshot: ContentSnapshot | null;
  graph: PuzzleGraph | null;
}

const store: Store = { snapshot: null, graph: null };

export async function loadAll(): Promise<void> {
  const [snapshot, graph] = await Promise.all([getContent(), getGraph()]);
  store.snapshot = snapshot;
  store.graph = graph;
}

export function snapshot(): ContentSnapshot | null {
  return store.snapshot;
}

export function graph(): PuzzleGraph | null {
  return store.graph;
}

export function requireSnapshot(): ContentSnapshot {
  if (!store.snapshot) throw new Error('התוכן עדיין לא נטען');
  return store.snapshot;
}

export function roomList(): RoomDef[] {
  const snap = store.snapshot;
  if (!snap) return [];
  return Object.values(snap.content.rooms);
}

export function actorOptions(): SelectOption[] {
  const snap = store.snapshot;
  if (!snap) return [];
  return Object.values(snap.content.actors).map((a) => ({ value: a.id, label: a.nameHe }));
}

export function itemOptions(): SelectOption[] {
  const snap = store.snapshot;
  if (!snap) return [];
  return Object.values(snap.content.items).map((i) => ({ value: i.id, label: i.nameHe }));
}

/** All flag names known from the puzzle graph (sets + reads). */
export function knownFlags(): string[] {
  const g = store.graph;
  const names = new Set<string>();
  if (g) {
    for (const n of g.nodes) if (n.kind === 'flag') names.add(n.id.replace(/^flag:/, ''));
    for (const f of g.unreadFlags) names.add(f);
    for (const f of g.unsetFlags) names.add(f);
  }
  return [...names].sort();
}

/** Audio keys split into sfx_* and music_* by naming convention. */
function audioKeys(): { sfx: string[]; music: string[] } {
  // The snapshot has no audio manifest; use the conventional key names.
  const known = [
    'music_main',
    'music_finale',
    'sfx_click',
    'sfx_pickup',
    'sfx_success',
    'sfx_door',
    'sfx_error',
    'sfx_coin',
  ];
  return {
    sfx: known.filter((k) => k.startsWith('sfx_')),
    music: known.filter((k) => k.startsWith('music_')),
  };
}

/** Build a ScriptBuilder context, optionally scoped to one room's hotspots. */
export function builderContext(room?: RoomDef): BuilderContext {
  const snap = store.snapshot;
  if (!snap) return emptyContext();
  const audio = audioKeys();
  const hotspots = room ? room.hotspots.map((h) => h.id) : [];
  return {
    actors: actorOptions(),
    items: itemOptions(),
    rooms: Object.keys(snap.content.rooms),
    flags: knownFlags(),
    sfx: audio.sfx,
    music: audio.music,
    hotspots,
    actorIds: Object.keys(snap.content.actors),
  };
}

export function musicKeys(): string[] {
  return audioKeys().music;
}

/** Background texture keys already used by existing rooms (all valid in assets.ts). */
export function usedBackgroundKeys(): string[] {
  const snap = store.snapshot;
  if (!snap) return [];
  const keys = new Set<string>();
  for (const room of Object.values(snap.content.rooms)) keys.add(room.background);
  return [...keys].sort();
}

/** roomId -> background URL, for thumbnails. */
export function backgroundUrl(roomId: string): string | undefined {
  return store.snapshot?.backgroundUrls[roomId];
}

/**
 * URL for a background TEXTURE KEY. Existing rooms expose their URL via
 * backgroundUrls; otherwise fall back to the conventional public path
 * (assets.ts maps bg_* keys to assets/img/<key>.png, served at /).
 */
export function backgroundUrlForKey(key: string): string {
  const snap = store.snapshot;
  if (snap) {
    for (const room of Object.values(snap.content.rooms)) {
      if (room.background === key) {
        const url = snap.backgroundUrls[room.id];
        if (url) return url;
      }
    }
  }
  return `/assets/img/${key}.png`;
}
