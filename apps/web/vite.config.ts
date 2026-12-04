/// <reference types="vitest/config" />
import path from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@crimp-studio/wall-geometry': path.resolve(__dirname, '../../packages/wall-geometry/src'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
    /* Every core but one timed out the slower page tests whenever the machine was busy */
    maxWorkers: '50%',
    /* Node 25+ ships its own localStorage global, which hides jsdom's and is undefined without a backing file */
    execArgv: ['--no-experimental-webstorage'],
  },
})
