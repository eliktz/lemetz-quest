/**
 * Shared API contract between the portal server plugin and the portal UI.
 * The server (tools/portal/server/*) implements these endpoints as Vite
 * middlewares; the client (tools/portal/src/*) consumes them.
 *
 * Endpoints:
 *   GET  /api/content                     -> ContentSnapshot
 *   GET  /api/graph                       -> PuzzleGraph
 *   POST /api/rooms                       -> NewRoomRequest      -> WriteResult
 *   PUT  /api/rooms/:id/geometry          -> GeometryPatch       -> WriteResult
 *   POST /api/validate                    -> {}                  -> ValidateResult
 *   POST /api/art/generate                -> ArtGenerateRequest  -> ArtGenerateResult
 *   GET  /api/art/manifest                -> ArtManifest (raw JSON of tools/art_manifest.json)
 */
import type {
  GameContent,
  RoomDef,
  ScriptStep,
  Polygon,
  Vec2,
} from '../../../src/engine/types';

export type { GameContent, RoomDef, ScriptStep, Polygon, Vec2 };

// ---------------------------------------------------------------- snapshot

export interface ContentSnapshot {
  /** Fully evaluated game content (rect() already expanded to polygons). */
  content: GameContent;
  /** roomId -> URL of its background image, servable by THIS portal server. */
  backgroundUrls: Record<string, string>;
  /** itemId -> icon image URL. */
  iconUrls: Record<string, string>;
  /** Which room files are portal-owned (safe to fully regenerate) vs hand-authored. */
  portalOwnedRooms: string[];
}

// ------------------------------------------------------------------- graph

export type GraphNodeKind = 'room' | 'flag' | 'item' | 'win';

export interface GraphNode {
  id: string; // e.g. "room:bedroom", "flag:saw_footprints", "item:red_sock", "win"
  kind: GraphNodeKind;
  label: string; // display label (Hebrew name where available)
  room?: string; // owning room for flag/item sources
}

export type GraphEdgeKind =
  | 'sets' // action in room sets flag        (room -> flag)
  | 'gives' // action in room gives item       (room -> item)
  | 'requires-flag' // flag gates something in room    (flag -> room)
  | 'requires-item' // item is consumed/needed in room (item -> room)
  | 'exit' // room connects to room via exit  (room -> room)
  | 'combine' // item + item -> item             (item -> item result)
  | 'wins'; // action leads to the win screen

export interface GraphEdge {
  from: string; // GraphNode id
  to: string; // GraphNode id
  kind: GraphEdgeKind;
  /** Human-readable provenance, e.g. "bedroom / toybox / use" or "exit: saw_footprints". */
  via: string;
}

export interface PuzzleGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  /** Flags that are set somewhere but never read (candidates for future puzzles). */
  unreadFlags: string[];
  /** Flags read somewhere but never set (bugs!). */
  unsetFlags: string[];
}

// ------------------------------------------------------------------- write

/** A hotspot as the wizard builds it (same shape as HotspotDef, data-only). */
export interface NewHotspot {
  id: string;
  nameHe: string;
  polygon: Polygon;
  walkTo?: Vec2;
  faceDir?: 'left' | 'right';
  defaultVerb?: 'look' | 'use' | 'talk';
  look?: ScriptStep[];
  use?: ScriptStep[];
  talk?: ScriptStep[];
  useItem?: Record<string, ScriptStep[]>;
}

export interface NewExit {
  id: string;
  nameHe: string;
  polygon: Polygon;
  walkTo: Vec2;
  goto: [string, number, number];
  enabledIfFlag?: string;
  lockedScript?: ScriptStep[];
}

export interface NewRoomRequest {
  id: string; // snake_case room id, also the file name
  /** Texture key of an EXISTING background (must already be in assets.ts). */
  background: string;
  walkArea: Polygon;
  depthScale: { yTop: number; yBottom: number; scaleTop: number; scaleBottom: number };
  hotspots: NewHotspot[];
  exits: NewExit[];
  actors: { actorId: string; x: number; y: number; dir?: 'left' | 'right'; hidden?: boolean; talk?: ScriptStep[] }[];
  onEnter?: ScriptStep[];
  music?: string;
  /**
   * Optionally also insert an exit INTO an existing room that leads here,
   * so the new room is reachable (ts-morph structural insert into that
   * room's exits array).
   */
  linkFromRoom?: { roomId: string; exit: NewExit };
}

export interface GeometryPatch {
  /** Replace the room's walk area. */
  walkArea?: Polygon;
  /** hotspotId -> new polygon and/or walkTo. */
  hotspots?: Record<string, { polygon?: Polygon; walkTo?: Vec2 }>;
  /** exitId -> new polygon and/or walkTo. */
  exits?: Record<string, { polygon?: Polygon; walkTo?: Vec2 }>;
  depthScale?: { yTop: number; yBottom: number; scaleTop: number; scaleBottom: number };
}

export interface WriteResult {
  ok: boolean;
  /** Files created or modified (repo-relative). */
  files: string[];
  /** tsc diagnostics or other errors when ok=false. */
  errors: string[];
}

export interface ValidateResult {
  ok: boolean;
  errors: string[];
}

// --------------------------------------------------------------------- art

export interface ArtGenerateRequest {
  /** Manifest entry id to (re)generate, passed to generate_art.py --only. */
  only: string;
  backend?: 'auto' | 'zimage' | 'pollinations';
}

export interface ArtGenerateResult {
  ok: boolean;
  /** Captured stdout+stderr of the pipeline run. */
  output: string;
}
