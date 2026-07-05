import Phaser from 'phaser';
import { RoomScene } from './engine/RoomScene';
import { BootScene } from './game/BootScene';
import { installTestApi } from './game/testapi';
import { TitleScene } from './game/TitleScene';
import { WinScene } from './game/WinScene';

// iPadOS Safari reports itself as MacIntel-with-touch; detect it for iOS paths.
const isIOS =
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const game = new Phaser.Game({
  // Canvas2D on iOS: Safari 17+ aggressively drops WebGL contexts when the tab
  // backgrounds (WebKit bug 261331). This 2D game doesn't need WebGL there.
  type: isIOS ? Phaser.CANVAS : Phaser.AUTO,
  width: 1280,
  height: 720,
  parent: 'game',
  backgroundColor: '#0d0a14',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  render: {
    antialias: true,
    pixelArt: false,
  },
  input: { activePointers: 3 }, // kid fingers: a resting extra finger must not eat taps
  disableContextMenu: true,
  scene: [BootScene, TitleScene, RoomScene, WinScene],
});

// --- iPad Safari hardening ---------------------------------------------------
// Pinch/double-tap zoom gestures that land OUTSIDE the canvas (letterbox bars)
// are not covered by Phaser's own preventDefault on the canvas.
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('gesturechange', (e) => e.preventDefault());
let lastTouchEnd = 0;
document.addEventListener(
  'touchend',
  (e) => {
    const now = Date.now();
    if (now - lastTouchEnd <= 300 && e.target !== game.canvas) e.preventDefault();
    lastTouchEnd = now;
  },
  { passive: false },
);

// iOS 17.5+ can wedge the AudioContext in 'interrupted' after an app switch
// (phaser#6829); nudge it back on any return-to-foreground signal or tap.
function resumeAudioContext(): void {
  const ctx = (game.sound as unknown as { context?: AudioContext }).context;
  if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => undefined);
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) resumeAudioContext();
});
window.addEventListener('focus', resumeAudioContext);
window.addEventListener('pointerup', resumeAudioContext);

// Safari URL-bar show/hide and rotation: re-measure after the viewport settles
// (iOS reports stale innerHeight during the transition).
const refreshScale = () => setTimeout(() => game.scale.refresh(), 120);
window.visualViewport?.addEventListener('resize', refreshScale);
window.addEventListener('orientationchange', refreshScale);

// Exposed for automated playtesting.
declare global {
  interface Window {
    __game: Phaser.Game;
  }
}
window.__game = game;
installTestApi(game);
