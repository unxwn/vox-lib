import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { reactRouter } from '@react-router/dev/vite'
import { siteRules } from './vite/site-rules-plugin.js'

// A parallel worktree's ports, origins and database (scripts/worktree.sh). The
// main checkout has no such file and keeps 5173 and 5080. Variables already in
// the environment win, so test-built.mjs still decides its own origins.
const worktreeEnv = fileURLToPath(new URL('../.env.worktree', import.meta.url))
if (existsSync(worktreeEnv)) process.loadEnvFile(worktreeEnv)

const apiOrigin = process.env.VOXLIB_API_ORIGIN ?? 'http://localhost:5080'

// https://vite.dev/config/
export default defineConfig({
  // reactRouter() handles React itself, so @vitejs/plugin-react is not listed
  // here as well; running both would apply the React transform twice.
  // siteRules first, and enforce: 'pre' inside it, because React Router's dev
  // middleware answers an unrecognised address with the single-page document
  // and a 200. Anything installed after it can only change a response that has
  // already said the old address is fine.
  plugins: [siteRules(), reactRouter()],
  server: {
    // Bind to 0.0.0.0 so the Dev Containers port forwarder can reach it.
    host: true,
    port: Number(process.env.VOXLIB_WEB_PORT ?? 5173),
    strictPort: true,
    // Same-origin calls to /api are proxied to the ASP.NET Core API, which keeps
    // the browser free of CORS preflights during development.
    proxy: {
      '/api': { target: apiOrigin, changeOrigin: true },
      '/health': { target: apiOrigin, changeOrigin: true },
      '/openapi': { target: apiOrigin, changeOrigin: true },
    },
  },
})
