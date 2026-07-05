/** Shared app context passed to every view. */

export interface AppContext {
  /** Jump to the room inspector focused on this room id. */
  goToRoom(roomId: string): void;
  /** Reload content + graph from the server and refresh all views. */
  refresh(): Promise<void>;
  /** Navigate to a route hash (#map / #rooms / #new). */
  navigate(route: string): void;
}

export interface PortalView {
  element: HTMLElement;
  /** Called when this view's tab becomes active. */
  onShow(): void;
  /** Called after content/graph is (re)loaded. */
  onData(): void;
}
