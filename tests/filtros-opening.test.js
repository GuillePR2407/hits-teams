import { test, expect } from 'vitest';
import { esConocido, cumpleFiltros, contarFranquicias } from '../src/juego-opening/filtros.js';
import { indiceDe } from '../herramientas/openings-datos.js';

const t = (id, franquicia, anio, tipo, puesto) => ({ id, franquicia, anio, tipo, puesto });
const lista = [t(1, 'a', 2005, 'OP', 1), t(2, 'a', 2005, 'ED', 1), t(3, 'b', 2005, 'OP', 15), t(4, 'c', 1995, 'OP', 9), t(5, 'b', 2006, 'OP', 3)];
test('esConocido: puesto ≤ 12 desde 2000 y ≤ 8 antes', () => {
  expect([t(0, 'x', 2000, 'OP', 12), t(0, 'x', 2000, 'OP', 13), t(0, 'x', 1999, 'OP', 8), t(0, 'x', 1999, 'OP', 9)].map(esConocido)).toEqual([true, false, true, false]);
});
test('cumpleFiltros', () => {
  const f = { desde: 2005, hasta: 2006, tipos: 'op', popularidad: 'conocidos' };
  expect(lista.filter((o) => cumpleFiltros(o, f)).map((o) => o.id)).toEqual([1, 5]);
  expect(lista.filter((o) => cumpleFiltros(o, { ...f, popularidad: 'todos' })).map((o) => o.id)).toEqual([1, 3, 5]);
  expect(lista.filter((o) => cumpleFiltros(o, { ...f, tipos: 'ed' })).map((o) => o.id)).toEqual([2]);
  expect(lista.filter((o) => cumpleFiltros(o, { ...f, tipos: 'op-ed' })).map((o) => o.id)).toEqual([1, 2, 5]);
});
test('contarFranquicias cuenta franquicias distintas en todo el rango', () => {
  const i = indiceDe(lista);
  const c = (desde, hasta, tipos, popularidad) => contarFranquicias(i, { desde, hasta, tipos, popularidad });
  expect([c(2005, 2006, 'op', 'conocidos'), c(2005, 2006, 'op', 'todos'), c(2005, 2005, 'op', 'conocidos'), c(2005, 2005, 'op', 'todos')]).toEqual([2, 2, 1, 2]);
  expect([c(1980, 2026, 'ed', 'todos'), c(1990, 1999, 'op', 'conocidos'), c(1990, 1999, 'op', 'todos'), c(2005, 2005, 'op-ed', 'conocidos')]).toEqual([1, 0, 1, 1]);
  expect(c(2030, 2031, 'op', 'todos')).toBe(0);
});
