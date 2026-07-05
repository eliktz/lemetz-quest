import Phaser from 'phaser';
import { RoomScene } from './engine/RoomScene';
import { BootScene } from './game/BootScene';
import { installTestApi } from './game/testapi';
import { TitleScene } from './game/TitleScene';
import { WinScene } from './game/WinScene';

const game = new Phaser.Game({
  type: Phaser.AUTO,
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
  disableContextMenu: true,
  scene: [BootScene, TitleScene, RoomScene, WinScene],
});

// Exposed for automated playtesting.
declare global {
  interface Window {
    __game: Phaser.Game;
  }
}
window.__game = game;
installTestApi(game);
