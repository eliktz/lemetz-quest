/** Core data-driven types for the Lemetz Quest adventure engine. */

export type Vec2 = [number, number];

/** A polygon in room coordinates (1280x720 design space). */
export type Polygon = Vec2[];

/** One step of a scripted sequence (cutscene / interaction / dialog). */
export type ScriptStep =
  | { say: [actorId: string, textHe: string] }
  | { walk: [actorId: string, x: number, y: number] }
  | { face: [actorId: string, dir: 'left' | 'right'] }
  | { give: string }
  | { remove: string }
  | { setFlag: [flag: string, value: boolean] }
  | { ifFlag: string; then: ScriptStep[]; else?: ScriptStep[] }
  | { ifItem: string; then: ScriptStep[]; else?: ScriptStep[] }
  | { playSfx: string }
  | { playMusic: string }
  | { wait: number }
  | { goto: [roomId: string, x: number, y: number] }
  | { hideHotspot: string }
  | { showHotspot: string }
  | { hideActor: string }
  | { showActor: string }
  | { moveActor: [actorId: string, x: number, y: number] }
  | { choice: DialogChoice[] }
  | { shake: [durationMs: number, intensity: number] }
  | { win: true };

export interface DialogChoice {
  /** Hebrew text shown in the choice panel. */
  textHe: string;
  /** Runs when picked. */
  script: ScriptStep[];
  /** Flag name; once set the choice disappears. */
  onceFlag?: string;
  /** Only show if this flag has this value (default true). */
  visibleIfFlag?: string;
  visibleIfValue?: boolean;
  /** Keep the choice menu open after the script finishes (default true). */
  endsDialog?: boolean;
}

/** Something you can interact with in a room. */
export interface HotspotDef {
  id: string;
  nameHe: string;
  polygon: Polygon;
  /** Where the player walks before interacting; defaults to click point. */
  walkTo?: Vec2;
  /** Which way the player faces on arrival. */
  faceDir?: 'left' | 'right';
  look?: ScriptStep[];
  use?: ScriptStep[];
  talk?: ScriptStep[];
  /** itemId -> what happens when that inventory item is used on this hotspot. */
  useItem?: Record<string, ScriptStep[]>;
  /** Verb performed on a quick click (default: use > talk > look). */
  defaultVerb?: 'look' | 'use' | 'talk';
  /** Start hidden; scripts can reveal. */
  hidden?: boolean;
}

export interface ActorDef {
  id: string;
  nameHe: string;
  /** Texture keys for poses. */
  textures: {
    standFront: string;
    standSide: string;
    walkA?: string;
    walkB?: string;
  };
  /** Text color for speech lines. */
  speechColor: string;
  /** Display height in px at scale 1 (bottom-anchored). */
  height: number;
  /** True if the art faces right in the source textures. */
  facesRight?: boolean;
}

export interface ActorPlacement {
  actorId: string;
  x: number;
  y: number;
  dir?: 'left' | 'right';
  hidden?: boolean;
  /** Interactions when clicking the actor (talk is the classic one). */
  look?: ScriptStep[];
  talk?: ScriptStep[];
  use?: ScriptStep[];
  useItem?: Record<string, ScriptStep[]>;
}

export interface ExitDef {
  id: string;
  nameHe: string;
  polygon: Polygon;
  /** Where the player walks before leaving. */
  walkTo: Vec2;
  goto: [roomId: string, x: number, y: number];
  /** Exit only works when flag is true. */
  enabledIfFlag?: string;
  /** Script to run instead of leaving when disabled. */
  lockedScript?: ScriptStep[];
}

export interface RoomDef {
  id: string;
  nameHe: string;
  /** Texture key of the painted background (1280x720 design space). */
  background: string;
  /** Where the player can walk. */
  walkArea: Polygon;
  /** Perspective scaling: actor scale at top/bottom edge of the walk area. */
  depthScale: { yTop: number; scaleTop: number; yBottom: number; scaleBottom: number };
  hotspots: HotspotDef[];
  actors: ActorPlacement[];
  exits: ExitDef[];
  /** Runs on entering; use flags to make parts run once. */
  onEnter?: ScriptStep[];
  /** Music track key for this room. */
  music?: string;
  /** Speech anchor for voice-only speakers in this room (phone, machine...). */
  voices?: Record<string, Vec2>;
}

export interface ItemDef {
  id: string;
  nameHe: string;
  /** Inventory icon texture key. */
  icon: string;
  look?: ScriptStep[];
  /** otherItemId -> script when combined in inventory. */
  combine?: Record<string, ScriptStep[]>;
}

export interface GameContent {
  startRoom: string;
  startPos: Vec2;
  playerActorId: string;
  actors: Record<string, ActorDef>;
  items: Record<string, ItemDef>;
  rooms: Record<string, RoomDef>;
  /** Fallback Hebrew lines when an interaction has no script. */
  defaults: {
    look: string[];
    use: string[];
    talk: string[];
    useItem: string[];
    combine: string[];
  };
}
