import { createRequire } from 'node:module'

import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'

const require = createRequire(import.meta.url)

export default defineConfig({
  resolve: {
    alias: {
      // Vitest runs these modules on the server without Next's React Server Component resolver.
      'server-only': require.resolve('next/dist/compiled/server-only/empty.js'),
    },
  },
  plugins: [tsconfigPaths(), react()],
  test: {
    server: {
      deps: { inline: ['@payloadcms/next'] },
    },
    environment: 'node',
    setupFiles: ['./vitest.setup.ts'],
    include: ['tests/int/**/*.int.spec.ts'],
  },
})
