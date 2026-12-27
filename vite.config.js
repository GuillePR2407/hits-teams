import { defineConfig } from 'vite';

export default defineConfig({
  base: '/hits-teams/',
  test: {
    environment: 'node',
    // material-color-utilities 0.4 importa sin extensión ('./dynamic_color'): Node no lo resuelve, Vite sí.
    server: { deps: { inline: ['@material/material-color-utilities'] } },
  },
});
