import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
export default defineConfig({
  root: 'C:/Users/joeao/Desktop/vscode_work _file/trademind',
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
    include: ['.probe/**/*.test.tsx'],
  },
})
