import { describe, expect, test } from 'vitest';
import { CANCIONES } from '../src/juego-anio/canciones.js';
import { cabida } from '../src/juego-anio/musica.js';
import * as R from '../src/juego-anio/reglas.js';

const opciones = (extra) => ({ meta: 10, musica: 'todo', epoca: '0', ...extra });

describe('cabida: si con esas opciones se puede jugar', () => {
  test('con todo mezclado caben al menos dos equipos', () => {
    const c = cabida(CANCIONES, opciones());
    expect(c.hay).toBe(CANCIONES.length);
    expect(c.hacenFalta).toBe(R.cartasNecesarias(2, 10));
    expect(c.vale).toBe(true);
    expect(R.cartasNecesarias(c.equipos, 10)).toBeLessThanOrEqual(c.hay);
    expect(R.cartasNecesarias(c.equipos + 1, 10)).toBeGreaterThan(c.hay);
  });

  test('sin bastantes canciones para dos equipos no vale, y dice cuántos caben', () => {
    const pocas = CANCIONES.slice(0, R.cartasNecesarias(2, 5) - 1);
    expect(cabida(pocas, opciones({ meta: 5 }))).toEqual({ vale: false, hay: 19, hacenFalta: 20, equipos: 1 });
    expect(cabida([], opciones({ meta: '5' }))).toEqual({ vale: false, hay: 0, hacenFalta: 20, equipos: 0 });
  });

  test('las opciones llegan como texto desde el formulario', () => {
    const lista = CANCIONES.filter((c) => c.lang === 'es' && c.year >= 2000);
    const c = cabida(CANCIONES, opciones({ meta: '7', musica: 'es', epoca: '2000' }));
    expect(c.hay).toBe(lista.length);
    expect(c.hacenFalta).toBe(R.cartasNecesarias(2, 7));
  });
});
