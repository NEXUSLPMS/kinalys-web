import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Kinalys MCP frontend. Production: served by Nginx at https://admin.kinalys.io,
// API at the same origin under /api (proxied to apps/admin on 127.0.0.1:3001).
// No source maps in production builds (internal staff tool; don't ship source).
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist', sourcemap: false, emptyOutDir: true,
    // Libraries in their own long-cached chunks; the app chunk stays small and
    // is the only thing that changes on a typical deploy.
    rollupOptions: {
      output: {
        manualChunks: { react: ['react', 'react-dom', 'react-dom/client', 'scheduler'], auth0: ['@auth0/auth0-react'] },
      },
    },
  },
  server: { port: 5173, strictPort: true },
})
