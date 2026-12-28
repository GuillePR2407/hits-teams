import { test, expect } from 'vitest';
import { EPOCAS, rangoEpoca, enEpoca } from '../src/juego-opening/epocas.js';
import { elegirMazo, sugerenciasDe } from '../src/juego-opening/catalogo.js';
import catalogo from '../src/juego-opening/openings.json';

const o = (id, anime, anio, franquicia = anime) => ({ id, anime, ingles: null, sinonimos: [], cancion: `c${id}`, artistas: ['X'], anio, secuencia: 1, audio: `https://a.animethemes.moe/${id}.ogg`, franquicia });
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
test('el catálogo: bien formado, ids únicos y cada época con al menos 30 franquicias (Review Focus 6)', () => {
  expect(new Set(catalogo.map((x) => x.id)).size).toBe(catalogo.length);
  for (const x of catalogo) {
    expect(x).toEqual({ id: expect.any(Number), anime: expect.any(String), ingles: x.ingles === null ? null : expect.any(String),
      sinonimos: expect.any(Array), cancion: expect.any(String), artistas: expect.any(Array), anio: expect.any(Number),
      secuencia: expect.any(Number), audio: expect.stringMatching(/^https:\/\/a\.animethemes\.moe\/.+\.ogg$/),
      franquicia: expect.any(String) });
    expect(x.cancion.trim()).not.toBe('');
    expect(x.artistas.every((a) => typeof a === 'string' && a.trim() !== '')).toBe(true);
  }
  for (const clave of Object.keys(EPOCAS)) {
    expect(new Set(catalogo.filter((x) => enEpoca(x, clave)).map((x) => x.franquicia)).size, clave).toBeGreaterThanOrEqual(30);
  }
});
