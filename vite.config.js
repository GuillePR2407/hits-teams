import { defineConfig } from 'vite';
import { configDefaults } from 'vitest/config';

export default defineConfig({
  base: '/hits-teams/',
  build: {
    // Firebase en su propio trozo: se cachea aparte y ningún trozo pasa de 500 kB.
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'firebase', test: /node_modules[\\/]@?firebase/ }] } } },
  },
  test: {
    environment: 'node',
    exclude: [...configDefaults.exclude, 'tests/db/**'], // necesitan el emulador: npm run test:db
    // material-color-utilities 0.4 importa sin extensión ('./dynamic_color'): Node no lo resuelve, Vite sí.
    server: { deps: { inline: ['@material/material-color-utilities'] } },
  },
});
