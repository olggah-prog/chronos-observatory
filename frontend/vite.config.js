import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The plugin for React wants this file bundled beforehand, and then it would have its own copy of the texts, an empty one.
const oneCopyOfTexts = {
  name: 'one-copy-of-texts',
  configResolved({ optimizeDeps }) {
    optimizeDeps.include = optimizeDeps.include.filter(name => !name.startsWith('@i18n'))
  },
}

export default defineConfig({
  plugins: [react({ jsxImportSource: '@i18n' }), oneCopyOfTexts], // texts are translated there
  resolve: { alias: { '@i18n': fileURLToPath(new URL('./src/i18n', import.meta.url)) } },
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        // Preserve /api paths so the frontend and backend API routes stay aligned,
        changeOrigin: true,
      },
      '/sky': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
})
