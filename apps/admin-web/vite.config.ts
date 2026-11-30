import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Kinalys MCP frontend. Production: served by Nginx at https://admin.kinalys.io,
// API at the same origin under /api (proxied to apps/admin on 127.0.0.1:3001).
// No source maps in production builds (internal staff tool; don't ship source).
export default defineConfig({
  plugins: [react()],
  build: { outDir: 'dist', sourcemap: false, emptyOutDir: true },
  server: { port: 5173, strictPort: true },
})
