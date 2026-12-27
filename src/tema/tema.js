import { argbFromHex, hexFromArgb, themeFromSourceColor } from '@material/material-color-utilities';
import './base.css';

const kebab = s => s.replace(/[A-Z]/g, m => `-${m.toLowerCase()}`);

// Tokens de color Material 3 (--md-sys-color-*) generados a partir de un color base.
export function tokensDesdeColor(hex, oscuro) {
  const esquema = themeFromSourceColor(argbFromHex(hex)).schemes[oscuro ? 'dark' : 'light'].toJSON();
  return Object.fromEntries(Object.entries(esquema).map(([k, v]) => [`--md-sys-color-${kebab(k)}`, hexFromArgb(v)]));
}

// Aplica el tema a la página y lo cambia cuando el sistema pasa de claro a oscuro.
export function aplicarTema(hex = '#20307a') {
  const raiz = document.documentElement;
  const consulta = matchMedia('(prefers-color-scheme: dark)');
  const temas = { claro: tokensDesdeColor(hex, false), oscuro: tokensDesdeColor(hex, true) };
  const poner = () => {
    const oscuro = consulta.matches;
    for (const [k, v] of Object.entries(temas[oscuro ? 'oscuro' : 'claro'])) raiz.style.setProperty(k, v);
    raiz.style.colorScheme = oscuro ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', temas[oscuro ? 'oscuro' : 'claro']['--md-sys-color-surface']);
  };
  poner();
  consulta.addEventListener('change', poner);
}
