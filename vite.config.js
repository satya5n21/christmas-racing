import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Everything is inlined so dist/index.html runs by double-clicking it.
// `vite build` makes index.html, `vite build --mode mobile` adds mobile.html beside it.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [viteSingleFile()],
  build: { target: 'es2022', chunkSizeWarningLimit: 4000, assetsInlineLimit: 1e8, emptyOutDir: mode !== 'mobile', rollupOptions: { input: mode === 'mobile' ? 'mobile.html' : 'index.html' } },
}));
