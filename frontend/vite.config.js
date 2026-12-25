import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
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
