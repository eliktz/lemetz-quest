/** Dagre-backed layout for the puzzle-flow graph. Isolates all dagre usage. */
import dagreModule from '@dagrejs/dagre';
import type { GraphEdge, GraphNode } from '../shared/api';

// Local typed surface — we cast the import to this so we never depend on the
// package's own (possibly absent) type shapes.
interface DagrePoint {
  x: number;
  y: number;
}
interface DagreNodeBox extends DagrePoint {
  width: number;
  height: number;
}
interface DagreGraph {
  setGraph(opts: Record<string, unknown>): void;
  setDefaultEdgeLabel(fn: () => Record<string, unknown>): void;
  setNode(id: string, box: { width: number; height: number }): void;
  setEdge(v: string, w: string, label: Record<string, unknown>, name: string): void;
  node(id: string): DagreNodeBox;
  edge(e: { v: string; w: string; name: string }): { points: DagrePoint[] } | undefined;
  graph(): { width?: number; height?: number };
}
interface DagreLib {
  graphlib: { Graph: new (opts?: Record<string, unknown>) => DagreGraph };
  layout(g: DagreGraph): void;
}

const dagre = dagreModule as unknown as DagreLib;

export interface LaidNode extends GraphNode {
  x: number; // top-left
  y: number;
  width: number;
  height: number;
}

export interface LaidEdge extends GraphEdge {
  points: DagrePoint[];
}

export interface GraphLayout {
  nodes: LaidNode[];
  edges: LaidEdge[];
  width: number;
  height: number;
}

const NODE_H = 46;
const ICON = 26;

function nodeWidth(node: GraphNode): number {
  const base = Math.max(96, node.label.length * 9.5 + 34);
  return node.kind === 'item' ? base + ICON : base;
}

export function layoutGraph(nodes: GraphNode[], edges: GraphEdge[]): GraphLayout {
  const g = new dagre.graphlib.Graph({ multigraph: true });
  g.setGraph({ rankdir: 'RL', nodesep: 34, ranksep: 90, marginx: 24, marginy: 24 });
  g.setDefaultEdgeLabel(() => ({}));

  const present = new Set(nodes.map((n) => n.id));
  for (const node of nodes) g.setNode(node.id, { width: nodeWidth(node), height: NODE_H });
  edges.forEach((edge, i) => {
    if (present.has(edge.from) && present.has(edge.to)) g.setEdge(edge.from, edge.to, {}, `e${i}`);
  });

  dagre.layout(g);

  const laidNodes: LaidNode[] = nodes.map((node) => {
    const d = g.node(node.id);
    return { ...node, width: d.width, height: d.height, x: d.x - d.width / 2, y: d.y - d.height / 2 };
  });

  const laidEdges: LaidEdge[] = [];
  edges.forEach((edge, i) => {
    if (!present.has(edge.from) || !present.has(edge.to)) return;
    const d = g.edge({ v: edge.from, w: edge.to, name: `e${i}` });
    laidEdges.push({ ...edge, points: d?.points ?? [] });
  });

  const info = g.graph();
  return { nodes: laidNodes, edges: laidEdges, width: info.width ?? 800, height: info.height ?? 600 };
}

/** Smooth SVG path (Catmull-Rom → cubic bezier) through routed points. */
export function smoothPath(points: DagrePoint[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M${points[0].x},${points[0].y}`;
  let d = `M${points[0].x},${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C${c1x},${c1y} ${c2x},${c2y} ${p2.x},${p2.y}`;
  }
  return d;
}
