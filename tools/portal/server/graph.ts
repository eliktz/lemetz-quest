import type {
  DialogChoice,
  ExitDef,
  HotspotDef,
} from '../../../src/engine/types';
import type {
  GameContent,
  GraphEdge,
  GraphNode,
  PuzzleGraph,
  RoomDef,
  ScriptStep,
} from '../shared/api';

// Node id helpers — ids are namespaced by kind, matching shared/api.ts examples.
const roomN = (id: string): string => `room:${id}`;
const flagN = (f: string): string => `flag:${f}`;
const itemN = (i: string): string => `item:${i}`;
const WIN = 'win';

/** Engine-written flag namespaces are excluded from the unread/unset analysis. */
const isEngineFlag = (f: string): boolean => /^(shown|hidden):/.test(f);

/** Mutable state threaded through the whole traversal. */
interface Acc {
  edges: GraphEdge[];
  seen: Set<string>; // dedupe key: from|to|kind|via
  flagSet: Map<string, string>; // flag -> first room that sets it
  flagRead: Set<string>;
  itemGiven: Map<string, string>; // item -> first room that gives it
}

/** Where a script is executing: the source room and a human-readable provenance. */
interface Ctx {
  room: string;
  via: string;
}

/**
 * Static analysis of all room/item scripts into a puzzle dependency graph:
 * which rooms set/give what, which flags/items gate which rooms, how rooms
 * connect, and where the game is won. Also surfaces flag hygiene problems.
 */
export function deriveGraph(content: GameContent): PuzzleGraph {
  const acc: Acc = {
    edges: [],
    seen: new Set(),
    flagSet: new Map(),
    flagRead: new Set(),
    itemGiven: new Map(),
  };
  for (const room of Object.values(content.rooms)) walkRoom(room as RoomDef, acc);
  walkCombines(content, acc);
  return {
    nodes: buildNodes(content, acc),
    edges: acc.edges,
    ...analyzeFlags(acc),
  };
}

function addEdge(acc: Acc, from: string, to: string, kind: GraphEdge['kind'], via: string): void {
  const key = `${from}|${to}|${kind}|${via}`;
  if (acc.seen.has(key)) return;
  acc.seen.add(key);
  acc.edges.push({ from, to, kind, via });
}

// -------------------------------------------------------------- step walking

function walkSteps(steps: ScriptStep[], ctx: Ctx, acc: Acc): void {
  for (const step of steps) walkStep(step, ctx, acc);
}

/** Dispatch a single step to its edge-producing handler; other steps are inert. */
function walkStep(step: ScriptStep, ctx: Ctx, acc: Acc): void {
  if ('setFlag' in step) recordFlagSet(acc, step.setFlag[0], ctx);
  else if ('give' in step) recordGive(acc, step.give, ctx);
  else if ('ifFlag' in step) walkIfFlag(step, ctx, acc);
  else if ('ifItem' in step) walkIfItem(step, ctx, acc);
  else if ('goto' in step) recordGoto(acc, step.goto[0], ctx);
  else if ('win' in step) addEdge(acc, roomN(ctx.room), WIN, 'wins', ctx.via);
  else if ('choice' in step) walkChoices(step.choice, ctx, acc);
}

function recordFlagSet(acc: Acc, flag: string, ctx: Ctx): void {
  if (!acc.flagSet.has(flag)) acc.flagSet.set(flag, ctx.room);
  addEdge(acc, roomN(ctx.room), flagN(flag), 'sets', ctx.via);
}

function recordGive(acc: Acc, item: string, ctx: Ctx): void {
  if (!acc.itemGiven.has(item)) acc.itemGiven.set(item, ctx.room);
  addEdge(acc, roomN(ctx.room), itemN(item), 'gives', ctx.via);
}

function walkIfFlag(step: { ifFlag: string; then: ScriptStep[]; else?: ScriptStep[] }, ctx: Ctx, acc: Acc): void {
  acc.flagRead.add(step.ifFlag);
  addEdge(acc, flagN(step.ifFlag), roomN(ctx.room), 'requires-flag', ctx.via);
  walkSteps(step.then, ctx, acc);
  if (step.else) walkSteps(step.else, ctx, acc);
}

function walkIfItem(step: { ifItem: string; then: ScriptStep[]; else?: ScriptStep[] }, ctx: Ctx, acc: Acc): void {
  addEdge(acc, itemN(step.ifItem), roomN(ctx.room), 'requires-item', ctx.via);
  walkSteps(step.then, ctx, acc);
  if (step.else) walkSteps(step.else, ctx, acc);
}

/** A goto only counts as an "exit" edge when it actually changes rooms. */
function recordGoto(acc: Acc, target: string, ctx: Ctx): void {
  if (target !== ctx.room) addEdge(acc, roomN(ctx.room), roomN(target), 'exit', ctx.via);
}

function walkChoices(choices: DialogChoice[], ctx: Ctx, acc: Acc): void {
  for (const c of choices) {
    if (c.onceFlag) recordFlagSet(acc, c.onceFlag, ctx); // engine sets onceFlag when picked
    if (c.visibleIfFlag) {
      acc.flagRead.add(c.visibleIfFlag);
      addEdge(acc, flagN(c.visibleIfFlag), roomN(ctx.room), 'requires-flag', ctx.via);
    }
    walkSteps(c.script, ctx, acc);
  }
}

// ------------------------------------------------------------- room walking

function walkRoom(room: RoomDef, acc: Acc): void {
  const rid = room.id;
  if (room.onEnter) walkSteps(room.onEnter, { room: rid, via: `${rid} / onEnter` }, acc);
  for (const hs of room.hotspots) walkHotspot(rid, hs, acc);
  for (const a of room.actors)
    if (a.talk) walkSteps(a.talk, { room: rid, via: `${rid} / ${a.actorId} / talk` }, acc);
  for (const ex of room.exits) walkExit(rid, ex, acc);
}

function walkHotspot(rid: string, hs: HotspotDef, acc: Acc): void {
  const at = (verb: string): Ctx => ({ room: rid, via: `${rid} / ${hs.id} / ${verb}` });
  if (hs.look) walkSteps(hs.look, at('look'), acc);
  if (hs.use) walkSteps(hs.use, at('use'), acc);
  if (hs.talk) walkSteps(hs.talk, at('talk'), acc);
  if (!hs.useItem) return;
  for (const [itemId, script] of Object.entries(hs.useItem)) {
    // Using item X here means the puzzle consumes/needs X in this room.
    addEdge(acc, itemN(itemId), roomN(rid), 'requires-item', `${rid} / ${hs.id} / use ${itemId}`);
    walkSteps(script, { room: rid, via: `${rid} / ${hs.id} / use ${itemId}` }, acc);
  }
}

function walkExit(rid: string, ex: ExitDef, acc: Acc): void {
  addEdge(acc, roomN(rid), roomN(ex.goto[0]), 'exit', `${rid} / exit ${ex.id}`);
  if (ex.enabledIfFlag) {
    acc.flagRead.add(ex.enabledIfFlag);
    addEdge(acc, flagN(ex.enabledIfFlag), roomN(rid), 'requires-flag', `exit: ${ex.id}`);
  }
  if (ex.lockedScript)
    walkSteps(ex.lockedScript, { room: rid, via: `${rid} / exit ${ex.id} / locked` }, acc);
}

/** item + other -> result (the item `give`n inside the combine script). */
function walkCombines(content: GameContent, acc: Acc): void {
  for (const [itemId, item] of Object.entries(content.items)) {
    if (!item.combine) continue;
    for (const [otherId, script] of Object.entries(item.combine)) {
      const result = firstGiven(script);
      if (!result) continue; // fair-failure combines produce no new item
      const via = `combine: ${itemId} + ${otherId}`;
      addEdge(acc, itemN(itemId), itemN(result), 'combine', via);
      addEdge(acc, itemN(otherId), itemN(result), 'combine', via);
    }
  }
}

function firstGiven(steps: ScriptStep[]): string | undefined {
  for (const step of steps) if ('give' in step) return step.give;
  return undefined;
}

// -------------------------------------------------------------- node building

function buildNodes(content: GameContent, acc: Acc): GraphNode[] {
  const nodes = new Map<string, GraphNode>();
  for (const room of Object.values(content.rooms)) {
    const r = room as RoomDef;
    nodes.set(roomN(r.id), { id: roomN(r.id), kind: 'room', label: roomLabel(r) });
  }
  for (const edge of acc.edges) {
    ensureNode(nodes, edge.from, content, acc);
    ensureNode(nodes, edge.to, content, acc);
  }
  return [...nodes.values()];
}

/** Lazily materialize a node for an edge endpoint the room pass didn't create. */
function ensureNode(nodes: Map<string, GraphNode>, id: string, content: GameContent, acc: Acc): void {
  if (nodes.has(id)) return;
  if (id === WIN) return void nodes.set(id, { id, kind: 'win', label: 'ניצחון' });
  const sep = id.indexOf(':');
  const prefix = id.slice(0, sep);
  const rest = id.slice(sep + 1);
  if (prefix === 'room') {
    const room = content.rooms[rest];
    nodes.set(id, { id, kind: 'room', label: room ? roomLabel(room) : rest });
  } else if (prefix === 'flag') {
    nodes.set(id, { id, kind: 'flag', label: rest, room: acc.flagSet.get(rest) });
  } else if (prefix === 'item') {
    nodes.set(id, { id, kind: 'item', label: content.items[rest]?.nameHe ?? rest, room: acc.itemGiven.get(rest) });
  }
}

const roomLabel = (room: RoomDef): string => `${room.id} · ${room.nameHe}`;

function analyzeFlags(acc: Acc): { unreadFlags: string[]; unsetFlags: string[] } {
  const unread = [...acc.flagSet.keys()].filter((f) => !acc.flagRead.has(f) && !isEngineFlag(f));
  const unset = [...acc.flagRead].filter((f) => !acc.flagSet.has(f) && !isEngineFlag(f));
  return { unreadFlags: unread.sort(), unsetFlags: unset.sort() };
}
