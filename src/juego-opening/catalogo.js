// El catálogo fijo de openings y endings: un archivo por año en anios/ y su índice (indice.json),
// generados por herramientas/generar-openings.js.
import { normalizar } from './comparar.js';
import { enEpoca } from './epocas.js';
import { AÑO_ACTUAL, AÑO_MIN, esConocido } from './filtros.js';

export const MIN_OPENINGS = 5;

// Cada año es un trozo aparte: el juego del año no carga ninguno y una partida solo los de su rango.
const ANIOS = import.meta.glob('./anios/*.json', { import: 'default' });

// Las canciones de los años del rango, en orden de año. Un año sin archivo no tiene canciones.
export async function cargarCatalogo({ desde = AÑO_MIN, hasta = AÑO_ACTUAL } = {}, cargadores = ANIOS) {
  const pedidos = [];
  for (let anio = desde; anio <= hasta; anio++) {
    const cargar = cargadores[`./anios/${anio}.json`];
    if (cargar) pedidos.push(cargar());
  }
  return (await Promise.all(pedidos)).flat();
}

export function cargarIndice() {
  return import('./indice.json').then((m) => m.default);
}

const normal = (t) => normalizar(t).replace(/ /g, '');
const claveCancion = (o) => [normal(o.cancion), ...o.artistas.map(normal).sort()].join('|');

// Los openings conocidos de la época, barajados con azar; como mucho uno por franquicia (las secuelas
// cuentan como una) y nunca la misma canción dos veces (título y artistas normalizados).
export function elegirMazo(catalogo, { epoca, cantidad }, azar = Math.random) {
  const lista = catalogo.filter((o) => o.tipo === 'OP' && esConocido(o) && enEpoca(o, epoca));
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
