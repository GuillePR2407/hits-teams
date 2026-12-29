import { test, expect } from 'vitest';
import { EPOCAS, rangoEpoca, enEpoca } from '../src/juego-opening/epocas.js';
import { cargarCatalogo, cargarIndice, elegirMazo, sugerenciasDe } from '../src/juego-opening/catalogo.js';
import { AÑO_MIN, AÑO_ACTUAL, contarFranquicias, cumpleFiltros } from '../src/juego-opening/filtros.js';

const o = (id, anime, anio, franquicia = anime) => ({ id, anime, ingles: null, sinonimos: [], cancion: `c${id}`, artistas: ['X'], anio, tipo: 'OP', secuencia: 1, puesto: 1, audio: `https://a.animethemes.moe/${id}.ogg`, franquicia });
const mini = [o(1, 'A', 2005), o(2, 'A', 2005), o(3, 'B', 2012), o(4, 'C', 2015), o(5, 'D', 1995)];

test('rangoEpoca y enEpoca', () => {
  expect(rangoEpoca('2000s')).toEqual({ desde: 2000, hasta: 2009 });
  expect(rangoEpoca('nada')).toEqual({ desde: 2000, hasta: new Date().getFullYear() });
  expect(enEpoca(o(9, 'Z', 2009), '2000s')).toBe(true); expect(enEpoca(o(9, 'Z', 2010), '2000s')).toBe(false);
  expect(Object.keys(EPOCAS).every((k) => k.length <= 20)).toBe(true);
  expect(Object.keys(EPOCAS)[0]).toBe('todas');
});
test('elegirMazo: solo la época, uno por anime y como mucho la cantidad', () => {
  expect(elegirMazo(mini, { epoca: '2010s', cantidad: 5 }).map((x) => x.id).sort()).toEqual([3, 4]);
  const d2000 = elegirMazo(mini, { epoca: '2000s', cantidad: 5 });
  expect(d2000).toHaveLength(1); expect(d2000[0].anime).toBe('A');
  const todas = elegirMazo(mini, { epoca: 'todas', cantidad: 2 });
  expect(todas).toHaveLength(2); expect(new Set(todas.map((x) => x.anime)).size).toBe(2);
  expect(todas.every((x) => x.anio >= 2000)).toBe(true);
});
test('elegirMazo: una sola por franquicia (secuelas) (P5)', () => {
  const sagas = [o(1, 'Shingeki no Kyojin', 2013, 'shingeki'), o(2, 'Shingeki no Kyojin Season 2', 2017, 'shingeki'), o(3, 'Otro', 2018)];
  for (let s = 0; s < 6; s++) {
    const mazo = elegirMazo(sagas, { epoca: 'todas', cantidad: 5 }, () => s / 6);
    expect(mazo).toHaveLength(2);
    expect(mazo.filter((x) => x.franquicia === 'shingeki')).toHaveLength(1);
  }
});
test('elegirMazo: la misma canción en dos anime sale una vez, comparando título y artistas normalizados', () => {
  const lista = [{ ...o(1, 'A', 2010), cancion: 'Hikaru Nara', artistas: ['Goose house'] },
                 { ...o(2, 'B', 2011), cancion: 'hikaru  nara!', artistas: ['GOOSE HOUSE'] },
                 { ...o(3, 'C', 2012), cancion: 'Hikaru Nara', artistas: ['Otra'] }];
  const mazo = elegirMazo(lista, { epoca: 'todas', cantidad: 5 });
  expect(mazo).toHaveLength(2);
  expect(mazo.map((x) => x.id)).toContain(3);
});
test('elegirMazo baraja con el azar que se le da', () => {
  const a = elegirMazo(mini, { epoca: 'todas', cantidad: 3 }, () => 0).map((x) => x.id);
  expect(elegirMazo(mini, { epoca: 'todas', cantidad: 3 }, () => 0).map((x) => x.id)).toEqual(a);
});
test('sugerenciasDe: sin repetidos y ordenadas', () => {
  const lista = [{ ...o(1, 'B', 2010), ingles: 'Bee', sinonimos: ['B', ' '], cancion: 'x', artistas: ['Z', 'Y'] },
                 { ...o(2, 'A', 2011), cancion: 'x ', artistas: ['Y'] }];
  expect(sugerenciasDe(lista)).toEqual({ canciones: ['x'], artistas: ['Y', 'Z'], animes: ['A', 'B', 'Bee'] });
});
test('cargarCatalogo carga solo los años del rango, y un año sin archivo no falla', async () => {
  const pedidos = [];
  const cargadores = Object.fromEntries([2004, 2005, 2007].map((a) => [`./anios/${a}.json`, async () => { pedidos.push(a); return [{ id: a, anio: a }]; }]));
  expect(await cargarCatalogo({ desde: 2005, hasta: 2007 }, cargadores)).toEqual([{ id: 2005, anio: 2005 }, { id: 2007, anio: 2007 }]);
  expect(pedidos.sort()).toEqual([2005, 2007]);
  expect(await cargarCatalogo({ desde: 2030, hasta: 2031 }, cargadores)).toEqual([]);
});
test('el catálogo: bien formado, ids únicos, puestos en su año y el índice cuadra', async () => {
  const cat = await cargarCatalogo({ desde: AÑO_MIN, hasta: AÑO_ACTUAL });
  const indice = await cargarIndice();
  expect(cat.length).toBeGreaterThan(618);
  expect(new Set(cat.map((x) => x.id)).size).toBe(cat.length);
  for (const x of cat) {
    expect(['OP', 'ED']).toContain(x.tipo);
    expect(x.audio).toMatch(/^https:\/\/a\.animethemes\.moe\/.+\.ogg$/);
    if ('video' in x) expect(x.video).toMatch(/^https:\/\/v\.animethemes\.moe\/.+\.webm$/);
    if ('saga' in x) expect(x.saga.length).toBeGreaterThan(0);
    expect(Number.isInteger(x.puesto) && x.puesto >= 1 && x.puesto <= (x.anio >= 2000 ? 20 : 10)).toBe(true);
    expect(typeof x.franquicia).toBe('string'); expect(x.cancion.trim()).not.toBe('');
  }
  for (const f of [{ desde: 2000, hasta: AÑO_ACTUAL, tipos: 'op', popularidad: 'conocidos' }, { desde: 1980, hasta: 1999, tipos: 'op', popularidad: 'todos' },
                   { desde: 2010, hasta: 2012, tipos: 'ed', popularidad: 'conocidos' }, { desde: 1985, hasta: 2024, tipos: 'op-ed', popularidad: 'todos' }]) {
    expect(contarFranquicias(indice, f), JSON.stringify(f)).toBe(new Set(cat.filter((o) => cumpleFiltros(o, f)).map((o) => o.franquicia)).size);
  }
  expect(contarFranquicias(indice, { desde: 2000, hasta: AÑO_ACTUAL, tipos: 'op', popularidad: 'conocidos' })).toBeGreaterThanOrEqual(30);
  expect(contarFranquicias(indice, { desde: 1980, hasta: 1999, tipos: 'op', popularidad: 'todos' })).toBeGreaterThanOrEqual(30);
});
