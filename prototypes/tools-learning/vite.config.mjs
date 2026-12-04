import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const projectRoot = fileURLToPath(new URL('../../', import.meta.url));

// The real app shell, routes, components, assets and API are used unchanged.
// Tools and learning now use the same canonical modules as the regular build.
export default defineConfig({
  root: projectRoot,
  cacheDir: '/tmp/wiseticks-tools-learning-vite-cache',
  plugins: [react()],
  define: { 'import.meta.env.VITE_LOCAL_AUTH_BYPASS': JSON.stringify('true') },
  server: {
    host: '127.0.0.1',
    port: 5555,
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
  preview: { host: '127.0.0.1', port: 5555, strictPort: true },
  build: { outDir: '/tmp/wiseticks-tools-learning-build', emptyOutDir: true },
});
