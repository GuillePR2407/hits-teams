import { defineConfig } from 'vitest/config';

// Solo se ejecuta con el emulador en marcha (npm run test:db).
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/db/**/*.test.js'],
    fileParallelism: false, // todos comparten la misma base de datos del emulador
  },
});
