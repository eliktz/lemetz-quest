/** The centerpiece: room strip + dagre-laid puzzle-flow graph (hand-built SVG). */
import { clear, h, svg } from '../dom';
import { layoutGraph, smoothPath, type GraphLayout } from '../graphLayout';
import { graph as getGraphData, snapshot } from '../store';
import type { AppContext } from '../app';
import type { GraphEdge, GraphEdgeKind, GraphNode } from '../../shared/api';

const EDGE_COLOR: Record<GraphEdgeKind, string> = {
  sets: '#5fd08a',
  gives: '#8ab4ff',
  'requires-flag': '#dfa848',
  'requires-item': '#e0b062',
  exit: '#b98a4a',
  combine: '#c9a6ff',
  wins: '#b57bff',
};

const EDGE_VERB: Record<GraphEdgeKind, string> = {
  sets: 'נקבע ב',
  gives: 'ניתן ב',
  'requires-flag': 'נדרש עבור',
  'requires-item': 'נדרש עבור',
  exit: 'מעבר',
  combine: 'שילוב',
  wins: 'ניצחון',
};

interface NodeStyle {
  fill: string;
  text: string;
  border: string;
}
const NODE_STYLE: Record<GraphNode['kind'], NodeStyle> = {
  room: { fill: '#dfa848', text: '#241505', border: '#f0c778' },
  flag: { fill: '#2f6b45', text: '#daffe9', border: '#5fd08a' },
  item: { fill: '#2b4a7a', text: '#dbe8ff', border: '#8ab4ff' },
  win: { fill: '#5a3b8c', text: '#f0e2ff', border: '#b57bff' },
};

export class FlowMapView {
  readonly element: HTMLElement;
  private strip: HTMLElement;
  private graphWrap: HTMLElement;
  private sidePanel: HTMLElement;
  private issues: HTMLElement;
  private tooltip: HTMLElement;
  private app: AppContext;

  constructor(app: AppContext) {
    this.app = app;
    this.strip = h('div', { class: 'room-strip' });
    this.graphWrap = h('div', { class: 'graph-wrap' });
    this.sidePanel = h('div', { class: 'graph-side' }, hint('לחצו על צומת בגרף כדי לראות את הקשרים שלו.'));
    this.issues = h('div', { class: 'graph-issues' });
    this.tooltip = h('div', { class: 'graph-tip', hidden: true });

    this.element = h(
      'div',
      { class: 'view flowmap' },
      section('חדרי המשחק', this.strip),
      section(
        'מפת הפאזל — מה פותח מה',
        h(
          'div',
          { class: 'graph-layout' },
          h('div', { class: 'graph-main' }, this.legend(), this.graphWrap, this.tooltip),
          this.sidePanel,
        ),
      ),
      this.issues,
    );
  }

  onShow(): void {
    /* nothing lazy to do */
  }

  onData(): void {
    this.renderStrip();
    this.renderGraph();
    this.renderIssues();
  }

  // --------------------------------------------------------------- strip

  private renderStrip(): void {
    clear(this.strip);
    const snap = snapshot();
    if (!snap) return;
    for (const room of Object.values(snap.content.rooms)) {
      const url = snap.backgroundUrls[room.id];
      const thumb = url
        ? h('img', { class: 'room-thumb', src: url, alt: room.nameHe, loading: 'lazy' })
        : h('div', { class: 'room-thumb missing' }, 'אין רקע');
      const card = h(
        'button',
        { class: 'room-card', type: 'button', onclick: () => this.app.goToRoom(room.id) },
        thumb,
        h('div', { class: 'room-card-body' },
          h('div', { class: 'room-card-title' }, room.nameHe),
          h('div', { class: 'room-card-id' }, room.id),
          h(
            'div',
            { class: 'room-card-counts' },
            chip(`${room.hotspots.length} אזורים`),
            chip(`${room.exits.length} יציאות`),
            chip(`${room.actors.length} דמויות`),
          ),
        ),
      );
      this.strip.append(card);
    }
  }

  // --------------------------------------------------------------- graph

  private renderGraph(): void {
    clear(this.graphWrap);
    const data = getGraphData();
    if (!data || data.nodes.length === 0) {
      this.graphWrap.append(hint('אין עדיין נתוני גרף.'));
      return;
    }
    const layout = layoutGraph(data.nodes, data.edges);
    const svgEl = this.buildSvg(layout, data.nodes);
    this.graphWrap.append(svgEl);
  }

  private buildSvg(layout: GraphLayout, nodes: GraphNode[]): SVGSVGElement {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const root = svg('svg', {
      class: 'puzzle-svg',
      viewBox: `0 0 ${Math.ceil(layout.width)} ${Math.ceil(layout.height)}`,
      width: Math.ceil(layout.width),
      height: Math.ceil(layout.height),
    });
    root.append(this.defs());

    const edgeLayer = svg('g', { class: 'edges' });
    for (const edge of layout.edges) edgeLayer.append(this.edgeEl(edge));
    root.append(edgeLayer);

    const nodeLayer = svg('g', { class: 'nodes' });
    for (const node of layout.nodes) nodeLayer.append(this.nodeEl(node, byId));
    root.append(nodeLayer);
    return root;
  }

  private defs(): SVGDefsElement {
    const defs = svg('defs');
    for (const [kind, color] of Object.entries(EDGE_COLOR)) {
      const marker = svg('marker', {
        id: `arrow-${kind}`,
        viewBox: '0 0 10 10',
        refX: '9',
        refY: '5',
        markerWidth: '7',
        markerHeight: '7',
        orient: 'auto-start-reverse',
      });
      marker.append(svg('path', { d: 'M0,0 L10,5 L0,10 z', fill: color }));
      defs.append(marker);
    }
    return defs;
  }

  private edgeEl(edge: GraphLayout['edges'][number]): SVGGElement {
    const color = EDGE_COLOR[edge.kind];
    const g = svg('g', { class: 'edge' });
    const path = svg('path', {
      d: smoothPath(edge.points),
      fill: 'none',
      stroke: color,
      'stroke-width': '2.2',
      'marker-end': `url(#arrow-${edge.kind})`,
    });
    path.append(svg('title', {}, `${EDGE_VERB[edge.kind]}: ${edge.via}`));
    g.addEventListener('mouseenter', (e) => this.showTip(`${EDGE_VERB[edge.kind]}: ${edge.via}`, e));
    g.addEventListener('mousemove', (e) => this.moveTip(e));
    g.addEventListener('mouseleave', () => this.hideTip());
    g.append(path);
    return g;
  }

  private nodeEl(node: GraphLayout['nodes'][number], byId: Map<string, GraphNode>): SVGGElement {
    const style = NODE_STYLE[node.kind];
    const g = svg('g', { class: 'gnode', transform: `translate(${node.x},${node.y})` });
    g.append(
      svg('rect', {
        width: node.width,
        height: node.height,
        rx: '11',
        ry: '11',
        fill: style.fill,
        stroke: style.border,
        'stroke-width': '2',
      }),
    );

    let textX = node.width / 2;
    const iconUrl = node.kind === 'item' ? snapshot()?.iconUrls[node.id.replace(/^item:/, '')] : undefined;
    if (iconUrl) {
      g.append(svg('image', { href: iconUrl, 'xlink:href': iconUrl, x: 8, y: (node.height - 26) / 2, width: 26, height: 26 }));
      textX = (node.width + 34) / 2;
    } else if (node.kind === 'win') {
      g.append(this.star(20, node.height / 2, 12, 5, style.text));
      textX = (node.width + 26) / 2;
    }

    const label = svg('text', {
      x: textX,
      y: node.height / 2 + 1,
      'text-anchor': 'middle',
      'dominant-baseline': 'middle',
      fill: style.text,
      'font-size': '14',
      'font-family': "'Varela Round', sans-serif",
    }, node.label);
    g.append(label);

    g.addEventListener('click', () => this.selectNode(node, byId));
    return g;
  }

  private star(cx: number, cy: number, outer: number, inner: number, fill: string): SVGPathElement {
    const pts: string[] = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outer : inner;
      const a = (Math.PI / 5) * i - Math.PI / 2;
      pts.push(`${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`);
    }
    return svg('path', { d: `M${pts.join(' L')} z`, fill });
  }

  private selectNode(node: GraphNode, byId: Map<string, GraphNode>): void {
    const data = getGraphData();
    if (!data) return;
    const label = (id: string): string => byId.get(id)?.label ?? id;
    const outgoing = data.edges.filter((e) => e.from === node.id);
    const incoming = data.edges.filter((e) => e.to === node.id);

    clear(this.sidePanel);
    this.sidePanel.append(
      h('div', { class: `side-title kind-${node.kind}` }, node.label),
      h('div', { class: 'side-sub' }, kindLabel(node.kind) + (node.room ? ` · ${node.room}` : '')),
      edgeGroup('נדרש כדי להגיע לכאן ⟵', incoming, (e) => `${EDGE_VERB[e.kind]}: ${e.via}`, (e) => label(e.from)),
      edgeGroup('מה זה פותח ⟶', outgoing, (e) => `${EDGE_VERB[e.kind]}: ${e.via}`, (e) => label(e.to)),
    );
    if (node.kind === 'room') {
      this.sidePanel.append(
        h('button', { class: 'btn small', onclick: () => this.app.goToRoom(node.id.replace(/^room:/, '')) }, 'פתח במפקח החדרים ↩'),
      );
    }
  }

  private renderIssues(): void {
    clear(this.issues);
    const data = getGraphData();
    if (!data) return;
    this.issues.append(
      issueList('דגלים שמורים לעתיד', data.unreadFlags, 'ok', 'נקבעים אך לא נקראים — מקום לפאזל עתידי.'),
      issueList('באגים: נקראים אך לא נקבעים', data.unsetFlags, 'err', 'משהו בודק את הדגל אך שום דבר לא קובע אותו.'),
    );
  }

  // -------------------------------------------------------------- tooltip

  private showTip(text: string, e: MouseEvent): void {
    this.tooltip.textContent = text;
    this.tooltip.hidden = false;
    this.moveTip(e);
  }
  private moveTip(e: MouseEvent): void {
    const rect = this.graphWrap.getBoundingClientRect();
    this.tooltip.style.setProperty('inset-inline-start', `${e.clientX - rect.left + 14}px`);
    this.tooltip.style.setProperty('inset-block-start', `${e.clientY - rect.top + 14}px`);
  }
  private hideTip(): void {
    this.tooltip.hidden = true;
  }

  private legend(): HTMLElement {
    return h(
      'div',
      { class: 'graph-legend' },
      legendDot('#dfa848', 'חדר'),
      legendDot('#5fd08a', 'דגל'),
      legendDot('#8ab4ff', 'חפץ'),
      legendDot('#b57bff', 'ניצחון'),
    );
  }
}

// ------------------------------------------------------------------ helpers

function section(title: string, body: HTMLElement): HTMLElement {
  return h('section', { class: 'panel' }, h('h2', null, title), body);
}

function chip(text: string): HTMLElement {
  return h('span', { class: 'chip' }, text);
}

function hint(text: string): HTMLElement {
  return h('p', { class: 'muted' }, text);
}

function legendDot(color: string, label: string): HTMLElement {
  return h('span', { class: 'legend-item' }, h('span', { class: 'legend-dot', style: `background:${color}` }), label);
}

function kindLabel(kind: GraphNode['kind']): string {
  return { room: 'חדר', flag: 'דגל', item: 'חפץ', win: 'ניצחון' }[kind];
}

function edgeGroup(
  title: string,
  edges: GraphEdge[],
  main: (e: GraphEdge) => string,
  other: (e: GraphEdge) => string,
): HTMLElement {
  const rows = edges.length
    ? edges.map((e) =>
        h('li', { class: 'edge-row' }, h('span', { class: 'edge-main' }, main(e)), h('span', { class: 'edge-other' }, other(e))),
      )
    : [h('li', { class: 'muted' }, '—')];
  return h('div', { class: 'side-group' }, h('h4', null, title), h('ul', null, ...rows));
}

function issueList(title: string, flags: string[], tone: 'ok' | 'err', desc: string): HTMLElement {
  return h(
    'div',
    { class: `issue-card ${tone}` },
    h('h3', null, `${title} (${flags.length})`),
    h('p', { class: 'muted' }, desc),
    flags.length
      ? h('div', { class: 'flag-tags' }, ...flags.map((f) => h('span', { class: 'flag-tag' }, f)))
      : h('p', { class: 'muted' }, 'אין.'),
  );
}
