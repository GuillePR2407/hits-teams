import assert from 'node:assert/strict';
import { test } from 'vitest';
import * as R from '../src/juego-anio/reglas.js';

const c = (year, id = year) => ({ id, year, title: `t${id}`, artist: 'a' });

const base = (linea, carta) => ({
  equipos: [{ nombre: 'A', fichas: 2, linea }, { nombre: 'B', fichas: 2, linea: [c(1960)] }, { nombre: 'C', fichas: 0, linea: [c(1961)] }],
  meta: 10, mazo: [c(1999, 'm1'), c(1998, 'm2')], descartes: [], turno: 0, ronda: 1, fase: 'colocar', carta, pos: null, retos: [], resultado: null, ganador: null,
});

test('encaja con años repetidos', () => {
  const L = [c(1980), c(1990), c(1990, 'b'), c(2000)];
  assert(R.encaja(L, 0, 1970) && !R.encaja(L, 1, 1970));
  assert(R.encaja(L, 1, 1990) && R.encaja(L, 2, 1990) && R.encaja(L, 3, 1990) && !R.encaja(L, 4, 1990));
  assert(R.encaja(L, 4, 2010));
});

test('robo: A falla y B acierta', () => {
  const g = base([c(1980), c(1990)], c(1985, 'x'));
  R.confirmar(g, 0);
  assert(!R.retar(g, 1, 0), 'no se puede repetir hueco');
  assert(!R.retar(g, 2, 1), 'sin fichas no se reta');
  assert(!R.retar(g, 0, 1), 'no puede retarse a sí mismo');
  assert(R.retar(g, 1, 1) && !R.retar(g, 1, 2));
  R.revelar(g);
  assert.deepStrictEqual(g.resultado, { tipo: 'robo', equipo: 1 });
  assert.strictEqual(g.equipos[1].linea.length, 2);
  assert.strictEqual(g.equipos[1].fichas, 1);
});

test('acierto: el reto pierde la ficha', () => {
  const g = base([c(1980), c(1990)], c(1985, 'x'));
  R.confirmar(g, 1); R.retar(g, 1, 0); R.revelar(g);
  assert.strictEqual(g.resultado.tipo, 'acierto');
  assert.strictEqual(g.equipos[1].fichas, 1);
  R.siguiente(g, true);
  assert.strictEqual(g.equipos[0].fichas, 3);
  assert.strictEqual(g.turno, 1);
});

test('comprar y saltar', () => {
  const g = base([c(1980)], c(1985, 'x'));
  assert.strictEqual(R.comprar(g), null);
  g.equipos[0].fichas = 3;
  assert(R.comprar(g) && g.equipos[0].fichas === 0 && g.equipos[0].linea.length === 2);
  assert(!R.saltar(g));
});

// Líneas siempre ordenadas, no se pierden ni duplican cartas, siempre termina.
test('3000 partidas al azar terminan sin perder cartas', () => {
  const N = 3000;
  for (let n = 0; n < N; n++) {
    const eq = 2 + n % 5, meta = [5, 7, 10][n % 3];
    const total = R.cartasNecesarias(eq, meta);
    const g = R.crear({ equipos: Array.from({ length: eq }, (_, i) => ({ nombre: `E${i}` })), meta, canciones: Array.from({ length: total }, (_, i) => c(1957 + Math.floor(Math.random() * 68), i)) });
    const r = k => Math.floor(Math.random() * k);
    let pasos = 0;
    while (g.fase !== 'final') {
      assert(++pasos < 20000, 'partida infinita');
      assert(g.carta, 'sin carta');
      if (Math.random() < 0.1) R.saltar(g);
      if (Math.random() < 0.3) R.comprar(g);
      if (g.fase === 'final') break;
      R.confirmar(g, r(R.activo(g).linea.length + 1));
      if (g.fase === 'retos') {
        for (let i = 0; i < eq; i++) if (Math.random() < 0.4) R.retar(g, i, r(R.activo(g).linea.length + 1));
        R.revelar(g);
      }
      const ids = new Set([...g.mazo, ...g.descartes, ...g.equipos.flatMap(e => e.linea), g.carta].map(x => x.id));
      assert.strictEqual(ids.size, total);
      g.equipos.forEach(e => {
        assert(e.fichas >= 0 && e.fichas <= R.MAX_FICHAS);
        e.linea.forEach((x, i) => assert(!i || e.linea[i - 1].year <= x.year));
      });
      R.siguiente(g, Math.random() < 0.4);
    }
    assert(g.equipos[g.ganador].linea.length >= meta);
  }
}, 30000);
