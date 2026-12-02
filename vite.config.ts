import { reactRouter } from '@react-router/dev/vite'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  // Load .env into process.env for the dev server, so server code reads the
  // same variables it reads in production. Vite only exposes VITE_-prefixed
  // variables to the browser bundle, and this app has none.
  for (const [key, value] of Object.entries(loadEnv(mode, process.cwd(), ''))) {
    process.env[key] ??= value
  }

  return {
    // Same path as basename in react-router.config.ts, for the built assets.
    base: `${(process.env.BASE_PATH ?? '').replace(/\/+$/, '')}/`,
    plugins: [tailwindcss(), reactRouter()],
    resolve: { tsconfigPaths: true }
  }
})
