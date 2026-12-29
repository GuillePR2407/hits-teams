import { test, expect } from 'vitest';
import { cargarCatalogo, cargarIndice, elegirMazo, sugerenciasDe } from '../src/juego-opening/catalogo.js';
import { AÑO_MIN, AÑO_ACTUAL, contarFranquicias, cumpleFiltros } from '../src/juego-opening/filtros.js';

const o = (id, anime, anio, franquicia = anime) => ({ id, anime, ingles: null, sinonimos: [], cancion: `c${id}`, artistas: ['X'], anio, tipo: 'OP', secuencia: 1, puesto: 1, audio: `https://a.animethemes.moe/${id}.ogg`, franquicia });
const azarCon = (s) => () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
const t = (id, franquicia, anio = 2010, tipo = 'OP', puesto = 1) => ({ id, anime: franquicia, ingles: null, sinonimos: [], cancion: `c${id}`, artistas: ['X'], anio, tipo, secuencia: 1, puesto, franquicia, audio: `a${id}` });
const filtros = { desde: 2000, hasta: 2020, tipos: 'op', popularidad: 'conocidos' };

test('elegirMazo filtra por años, tipo y popularidad', () => {
  const l = [t(1, 'a'), t(2, 'b', 1995), t(3, 'c', 2010, 'ED'), t(4, 'd', 2010, 'OP', 13), t(5, 'e')];
  expect(elegirMazo(l, { ...filtros, cantidad: 9 }).map((o) => o.id).sort()).toEqual([1, 5]);
  expect(elegirMazo(l, { ...filtros, popularidad: 'todos', cantidad: 9 }).map((o) => o.id).sort()).toEqual([1, 4, 5]);
  expect(elegirMazo(l, { ...filtros, tipos: 'ed', cantidad: 9 }).map((o) => o.id)).toEqual([3]);
});
test('elegirMazo: openings y endings juntos, y «conocido» depende del año (12 desde 2000, 8 antes)', () => {
  const l = [t(1, 'a'), t(2, 'b', 2010, 'ED'), t(3, 'c', 2010, 'ED', 12), t(4, 'd', 1995, 'OP', 8), t(5, 'e', 1995, 'ED', 9)];
  const amplio = { ...filtros, desde: 1980, tipos: 'op-ed', cantidad: 9 };
  expect(elegirMazo(l, amplio).map((o) => o.id).sort()).toEqual([1, 2, 3, 4]);
  expect(elegirMazo(l, { ...amplio, popularidad: 'todos' }).map((o) => o.id).sort()).toEqual([1, 2, 3, 4, 5]);
  expect(elegirMazo(l, { ...amplio, hasta: 1999 }).map((o) => o.id)).toEqual([4]);
});
test('elegirMazo reparte por franquicia: una con 100 canciones no sale en casi todas (semilla 12345)', () => {
  const l = [...Array.from({ length: 100 }, (_, i) => t(100 + i, 'naruto')), t(1, 'b'), t(2, 'c'), t(3, 'd'), t(4, 'e')];
  const azar = azarCon(12345); let con = 0;
  for (let i = 0; i < 1000; i++) if (elegirMazo(l, { ...filtros, cantidad: 2 }, azar).some((o) => o.franquicia === 'naruto')) con++;
  expect(con).toBeGreaterThan(300); expect(con).toBeLessThan(500); // lo esperado: 2 de 5 = 400
});
test('elegirMazo: una por franquicia, nunca la misma canción, y la misma semilla da el mismo mazo', () => {
  // a y b solo tienen la misma canción (c1 de X): sale una de las dos. c tiene dos: sale una.
  const l = [t(1, 'a'), { ...t(2, 'b'), cancion: 'c1' }, t(3, 'c'), t(4, 'c')];
  const m = elegirMazo(l, { ...filtros, cantidad: 9 }, azarCon(7));
  expect(m).toHaveLength(2);
  expect(m.filter((o) => o.franquicia === 'c')).toHaveLength(1);
  expect(m.filter((o) => o.franquicia === 'a' || o.franquicia === 'b')).toHaveLength(1);
  expect(elegirMazo(l, { ...filtros, cantidad: 9 }, azarCon(7))).toEqual(m);
});
test('elegirMazo: como mucho la cantidad pedida', () => {
  const l = Array.from({ length: 10 }, (_, i) => t(i + 1, `f${i}`));
  expect(elegirMazo(l, { ...filtros, cantidad: 3 }, azarCon(1))).toHaveLength(3);
});
test('elegirMazo: una sola por franquicia (secuelas) (P5)', () => {
  const sagas = [o(1, 'Shingeki no Kyojin', 2013, 'shingeki'), o(2, 'Shingeki no Kyojin Season 2', 2017, 'shingeki'), o(3, 'Otro', 2018)];
  for (let s = 0; s < 6; s++) {
    const mazo = elegirMazo(sagas, { ...filtros, cantidad: 5 }, () => s / 6);
    expect(mazo).toHaveLength(2);
    expect(mazo.filter((x) => x.franquicia === 'shingeki')).toHaveLength(1);
  }
});
test('elegirMazo: la misma canción en dos anime sale una vez, comparando título y artistas normalizados', () => {
  const lista = [{ ...o(1, 'A', 2010), cancion: 'Hikaru Nara', artistas: ['Goose house'] },
                 { ...o(2, 'B', 2011), cancion: 'hikaru  nara!', artistas: ['GOOSE HOUSE'] },
                 { ...o(3, 'C', 2012), cancion: 'Hikaru Nara', artistas: ['Otra'] }];
  const mazo = elegirMazo(lista, { ...filtros, cantidad: 5 });
  expect(mazo).toHaveLength(2);
  expect(mazo.map((x) => x.id)).toContain(3);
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

test('sugerenciasDe incluye los nombres de saga', () => {
  expect(sugerenciasDe([{ ...t(1, 'x'), anime: 'Bakemonogatari', saga: ['Monogatari'] }]).animes).toEqual(['Bakemonogatari', 'Monogatari']);
});
