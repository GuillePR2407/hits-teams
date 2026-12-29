// El catálogo fijo de openings y endings: un archivo por año en anios/ y su índice (indice.json),
// generados por herramientas/generar-openings.js.
import { normalizar } from './comparar.js';
import { AÑO_ACTUAL, AÑO_MIN, cumpleFiltros } from './filtros.js';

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

// Fisher–Yates sobre la propia lista.
function barajar(lista, azar) {
  for (let i = lista.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [lista[i], lista[j]] = [lista[j], lista[i]];
  }
  return lista;
}

// Las canciones que cumplen los filtros, repartidas por franquicia (las secuelas cuentan como una): se baraja
// primero la franquicia y luego una de sus canciones, así una saga con cien temas sale tanto como una con uno.
// Como mucho una por franquicia y nunca la misma canción dos veces (título y artistas normalizados).
export function elegirMazo(catalogo, { desde, hasta, tipos, popularidad, cantidad }, azar = Math.random) {
  const porFranquicia = new Map();
  for (const o of catalogo) {
    if (!cumpleFiltros(o, { desde, hasta, tipos, popularidad })) continue;
    const franquicia = o.franquicia ?? o.anime;
    if (!porFranquicia.has(franquicia)) porFranquicia.set(franquicia, []);
    porFranquicia.get(franquicia).push(o);
  }
  const canciones = new Set();
  const mazo = [];
  for (const temas of barajar([...porFranquicia.values()], azar)) {
    if (mazo.length >= cantidad) break;
    const elegida = barajar([...temas], azar).find((o) => !canciones.has(claveCancion(o)));
    if (!elegida) continue;
    canciones.add(claveCancion(elegida));
    mazo.push(elegida);
  }
  return mazo;
}

const ordenadas = (textos) => [...new Set(textos.map((t) => (t ?? '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));

export function sugerenciasDe(catalogo) {
  return {
    canciones: ordenadas(catalogo.map((o) => o.cancion)),
    artistas: ordenadas(catalogo.flatMap((o) => o.artistas)),
    animes: ordenadas(catalogo.flatMap((o) => [o.anime, o.ingles, ...o.sinonimos, ...(o.saga ?? [])])),
  };
}
