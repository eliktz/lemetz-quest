import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset URLs so the built game works from any static host/subpath
  // (GitHub Pages, a USB stick, file server) — not just a domain root.
  base: './',
  server: {
    port: 5199,
    strictPort: true,
  },
  build: {
    chunkSizeWarningLimit: 2000,
  },
});
