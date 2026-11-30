import path from 'node:path';
import { defineConfig } from 'vitest/config';

// Estes testes criam usuários e alteram dados nos projetos Supabase REMOTOS
// configurados nos arquivos .env.*.local. Sem autorização explícita, não rodam.
// Para testes locais e descartáveis use "npm run test:db".
if (process.env.ALLOW_REMOTE_INTEGRATION !== 'true') {
  throw new Error(
    'Integração remota bloqueada. Defina ALLOW_REMOTE_INTEGRATION=true somente com autorização para alterar o projeto Supabase remoto.',
  );
}

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    environment: 'node',
    include: ['src/test/integration/**/*.test.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
    // Criar e apagar os estabelecimentos descartáveis leva várias chamadas remotas.
    hookTimeout: 120_000,
  },
});
