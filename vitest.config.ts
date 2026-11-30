import path from 'node:path';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // O Web Storage nativo do Node encobre o do jsdom com um objeto sem métodos.
    execArgv: process.allowedNodeEnvironmentFlags.has('--no-experimental-webstorage')
      ? ['--no-experimental-webstorage']
      : [],
    exclude: [
      'e2e/**',
      'node_modules/**',
      'dist/**',
      'src/test/integration/**',
      'src/test/db/**',
    ],
    // Testes unitários nunca enxergam o Supabase configurado em .env.local.
    env: {
      VITE_SUPABASE_URL: '',
      VITE_SUPABASE_ANON_KEY: '',
    },
  },
});
