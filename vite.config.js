import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Serve prerendered pages on clean paths, like the index.html rewrites in vercel.json.
// The dev server keeps its live HTML entry and uses only the built social cards.
const staticPreview = {
  name: 'wiseticks-static-preview',
  configurePreviewServer(server) {
    server.middlewares.use((req, _res, next) => {
      const [pathname] = req.url.split('?')
      if (['GET','HEAD'].includes(req.method) && /^\/(?!api(?:\/|$))[a-zA-Z0-9][a-zA-Z0-9._-]*(?:\/[a-zA-Z0-9][a-zA-Z0-9._-]*)*\/?$/.test(pathname)) {
        const entry = pathname.replace(/\/$/, '') + '/index.html'
        if (existsSync(resolve(server.config.root, server.config.build.outDir, '.' + entry))) {
          req.url = entry + req.url.slice(pathname.length)
        }
      }
      next()
    })
  },
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      if (/^\/ipo-social\/(?:index|history|(?:us|hk|cn)(?:\/[a-zA-Z0-9][a-zA-Z0-9._-]{0,127})?)\.jpg$/.test(req.url.split('?')[0])) {
        req.url = '/dist' + req.url
      }
      next()
    })
  },
}

export default defineConfig({
  plugins: [react(), staticPreview],
  preview: { host: '127.0.0.1', port: 5555, strictPort: true, proxy: {'/api': 'http://127.0.0.1:8000'} },
  server: {
    host: '127.0.0.1',
    port: 5555,
    strictPort: true,
    proxy: {
      '/api': 'http://127.0.0.1:8000',
    },
  },
})
