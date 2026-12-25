import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        rewrite: path => path.replace(/^\/api/, ''),
        changeOrigin: true,
      },
      '/sky': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      '/cosmogram': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
})
