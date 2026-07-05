import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { portalPlugin } from './server/plugin';

/**
 * Lemetz Quest Portal dev server (dev-only tool, no build config).
 *
 * Root is the REPO ROOT (two dirs up) so one server serves everything:
 *  - the game's public/ dir at /            (backgrounds at /assets/img/...)
 *  - the game source for ssrLoadModule      (/src/game/content.ts)
 *  - the portal page at /tools/portal/index.html
 */
export default defineConfig({
  root: fileURLToPath(new URL('../..', import.meta.url)),
  server: {
    port: 5299,
    strictPort: true,
    open: '/tools/portal/index.html',
  },
  plugins: [portalPlugin()],
});
