/** Portal app shell: tabs, hash routing, one content load, refresh. */
import { clear, h } from './dom';
import { loadAll } from './store';
import { mountStatusBar, setStatus } from './statusbar';
import { FlowMapView } from './views/flowmap';
import { RoomView } from './views/room';
import { WizardView } from './views/wizard';
import type { AppContext, PortalView } from './app';

type Route = 'map' | 'rooms' | 'new';

const TABS: { route: Route; label: string; icon: string }[] = [
  { route: 'map', label: 'מפת המשחק', icon: '🗺️' },
  { route: 'rooms', label: 'חדרים', icon: '🏠' },
  { route: 'new', label: 'חדר חדש', icon: '✨' },
];

class Portal {
  private root: HTMLElement;
  private content: HTMLElement;
  private tabButtons = new Map<Route, HTMLButtonElement>();
  private views: Record<Route, PortalView>;
  private loaded = false;

  constructor(root: HTMLElement) {
    this.root = root;
    const app: AppContext = {
      goToRoom: (id) => this.goToRoom(id),
      refresh: () => this.refresh(),
      navigate: (route) => {
        window.location.hash = route;
      },
    };
    const flow = new FlowMapView(app);
    const room = new RoomView(app);
    const wizard = new WizardView(app);
    this.views = { map: flow, rooms: room, new: wizard };
    this.content = h('div', { class: 'content' }, flow.element, room.element, wizard.element);

    this.root.append(this.header(), this.content);
    mountStatusBar(this.root);
    window.addEventListener('hashchange', () => this.route());
  }

  private header(): HTMLElement {
    const tabs = h('nav', { class: 'tabs' });
    for (const tab of TABS) {
      const btn = h(
        'button',
        { class: 'tab', type: 'button', onclick: () => (window.location.hash = tab.route) },
        h('span', { class: 'tab-icon' }, tab.icon),
        tab.label,
      );
      this.tabButtons.set(tab.route, btn);
      tabs.append(btn);
    }
    const refresh = h('button', { class: 'btn ghost', onclick: () => this.refresh() }, '↻ רענון');
    return h(
      'header',
      { class: 'app-header' },
      h('div', { class: 'brand' }, h('span', { class: 'brand-icon' }, '🗺️'), 'פורטל למץ קווסט'),
      tabs,
      h('span', { class: 'grow' }),
      refresh,
    );
  }

  async start(): Promise<void> {
    if (!window.location.hash) window.location.hash = 'map';
    await this.refresh();
    this.route();
  }

  private currentRoute(): Route {
    const hash = window.location.hash.replace('#', '');
    return hash === 'rooms' || hash === 'new' ? hash : 'map';
  }

  private route(): void {
    const active = this.currentRoute();
    for (const [route, view] of Object.entries(this.views) as [Route, PortalView][]) {
      const on = route === active;
      view.element.hidden = !on;
      this.tabButtons.get(route)?.classList.toggle('active', on);
      if (on) view.onShow();
    }
  }

  private goToRoom(roomId: string): void {
    (this.views.rooms as RoomView).focusRoom(roomId);
    window.location.hash = 'rooms';
  }

  async refresh(): Promise<void> {
    setStatus('טוען תוכן מהשרת…', 'info');
    try {
      await loadAll();
      this.loaded = true;
      for (const view of Object.values(this.views)) view.onData();
      setStatus('התוכן נטען.', 'ok');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatus(`טעינה נכשלה: ${msg}`, 'err');
      if (!this.loaded) this.showLoadError(msg);
    }
  }

  private showLoadError(msg: string): void {
    clear(this.content);
    this.content.append(
      h('div', { class: 'load-error' },
        h('h2', null, 'לא ניתן לטעון את הפורטל'),
        h('p', null, msg),
        h('p', { class: 'muted' }, 'ודאו ש-npm run portal פועל ושהשרת נגיש.'),
      ),
    );
  }
}

const rootEl = document.getElementById('app');
if (rootEl) {
  const portal = new Portal(rootEl);
  void portal.start();
}
