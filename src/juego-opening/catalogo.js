// El catálogo fijo de openings (openings.json, generado por herramientas/generar-openings.js).
import { enEpoca } from './epocas.js';

export const MIN_OPENINGS = 5;

// Dinámico: el juego del año no carga el catálogo.
export function cargarCatalogo() {
  return import('./openings.json').then((m) => m.default);
}

const normal = (t) => String(t ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const claveCancion = (o) => [normal(o.cancion), ...o.artistas.map(normal).sort()].join('|');

// Los de la época, barajados con azar; como mucho uno por franquicia (las secuelas cuentan como una)
// y nunca la misma canción dos veces (título y artistas normalizados).
export function elegirMazo(catalogo, { epoca, cantidad }, azar = Math.random) {
  const lista = catalogo.filter((o) => enEpoca(o, epoca));
  for (let i = lista.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [lista[i], lista[j]] = [lista[j], lista[i]];
  }
  const franquicias = new Set();
  const canciones = new Set();
  const mazo = [];
  for (const o of lista) {
    if (mazo.length >= cantidad) break;
    const franquicia = o.franquicia ?? o.anime;
    const cancion = claveCancion(o);
    if (franquicias.has(franquicia) || canciones.has(cancion)) continue;
    franquicias.add(franquicia);
    canciones.add(cancion);
    mazo.push(o);
  }
  return mazo;
}

const ordenadas = (textos) => [...new Set(textos.map((t) => (t ?? '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));

export function sugerenciasDe(catalogo) {
  return {
    canciones: ordenadas(catalogo.map((o) => o.cancion)),
    artistas: ordenadas(catalogo.flatMap((o) => o.artistas)),
    animes: ordenadas(catalogo.flatMap((o) => [o.anime, o.ingles, ...o.sinonimos])),
  };
}
