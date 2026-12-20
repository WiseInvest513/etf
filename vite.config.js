import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Serve prerendered pages on clean paths, like the index.html rewrites in vercel.json.
const staticPreview = {
  name: 'wiseticks-static-preview',
  // Deployed clean routes have a generated document. Do not let the SPA
  // fallback turn unknown documents into a successful copy of the homepage.
  config(_, { isPreview }) {
    if (isPreview) return { appType: 'mpa' }
  },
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
}

export default defineConfig({
  plugins: [react(), staticPreview],
  preview: { host: '127.0.0.1', port: 5555, strictPort: true, proxy: {'/api': 'http://127.0.0.1:8000'} },
  server: {
    host: '127.0.0.1',
    port: 5555,
    strictPort: true,
    proxy: {
      // This public snapshot is a frontend JSON module as well as API data.
      '^/api(?!/data/earnings-calendar-backup\\.json(?:\\?|$))': 'http://127.0.0.1:8000',
    },
  },
})
