import { describe, expect, test } from 'vitest';
import { aPublico, crearPartida, deserializar, procesarAccion, serializar } from '../src/online/partida-anio.js';

const canciones = Array.from({ length: 30 }, (_, i) => ({ id: `c${i}`, year: 1960 + i, title: `t${i}`, artist: 'a', audio: `u${i}` }));
const nueva = () => crearPartida([{ id: 'a', nombre: 'A' }, { id: 'b', nombre: 'B' }], { meta: 5 }, canciones);

const equipos = { u1: 'a', u2: 'a', u3: 'b' };
const ctx = { equipoDe: uid => equipos[uid] ?? null, esMando: false };
const mando = { ...ctx, esMando: true };
const accion = (uid, tipo, datos) => ({ uid, tipo, datos });
const hacer = (g, uid, tipo, datos, c = ctx) => procesarAccion(g, accion(uid, tipo, datos), c);

test('crearPartida prepara lo que suena', () => {
  const g = nueva();
  expect(g.equipos.map(e => e.id)).toEqual(['a', 'b']);
  expect(g.meta).toBe(5);
  expect(g.reproduciendo).toEqual({ fuente: 'itunes', id: g.carta.id, inicio: null, pausado: true });
});

test('confirmar solo una vez', () => {
  const g = nueva();
  expect(hacer(g, 'u1', 'confirmar', { pos: 0 })).toEqual({ ok: true });
  expect(g.fase).toBe('retos');
  expect(hacer(g, 'u2', 'confirmar', { pos: 1 }).ok).toBe(false);
  expect(g.pos).toBe(0);
});

test('confirmar fuera de turno', () => {
  const g = nueva();
  expect(hacer(g, 'u3', 'confirmar', { pos: 0 })).toEqual({ ok: false, motivo: 'no-es-tu-turno' });
  expect(hacer(g, 'nadie', 'confirmar', { pos: 0 }).ok).toBe(false);
  expect(g.fase).toBe('colocar');
});

test('posiciones que no existen se rechazan', () => {
  const g = nueva();
  for (const pos of [-1, 2, 0.5, '0', null, undefined]) {
    expect(hacer(g, 'u1', 'confirmar', { pos })).toEqual({ ok: false, motivo: 'pos-invalida' });
  }
  expect(hacer(g, 'u1', 'confirmar').ok).toBe(false);
  expect(g.fase).toBe('colocar');
  hacer(g, 'u1', 'confirmar', { pos: 0 });
  expect(hacer(g, 'u3', 'retar', { pos: 7 })).toEqual({ ok: false, motivo: 'pos-invalida' });
  expect(g.equipos[1].fichas).toBe(2);
});

test('retar', () => {
  const g = nueva();
  hacer(g, 'u1', 'confirmar', { pos: 0 });
  expect(hacer(g, 'u1', 'retar', { pos: 1 }).ok).toBe(false);
  expect(hacer(g, 'nadie', 'retar', { pos: 1 })).toEqual({ ok: false, motivo: 'sin-equipo' });
  expect(hacer(g, 'u3', 'retar', { pos: 1 })).toEqual({ ok: true });
  expect(g.equipos[1].fichas).toBe(1);
});

test('revelar y siguiente solo con mando y en su fase', () => {
  const g = nueva();
  expect(hacer(g, 'u1', 'revelar', {}, mando).ok).toBe(false);
  expect(hacer(g, 'u1', 'siguiente', { acierto: true }, mando).ok).toBe(false);
  expect(g.fase).toBe('colocar');
  hacer(g, 'u1', 'confirmar', { pos: 0 });
  expect(hacer(g, 'u1', 'revelar')).toEqual({ ok: false, motivo: 'solo-mando' });
  expect(hacer(g, 'u1', 'revelar', {}, mando)).toEqual({ ok: true });
  expect(hacer(g, 'u1', 'revelar', {}, mando).ok).toBe(false);
  expect(hacer(g, 'u1', 'siguiente', { acierto: true }).ok).toBe(false);
  expect(hacer(g, 'u1', 'siguiente', { acierto: true }, mando)).toEqual({ ok: true });
  expect([g.fase, g.turno, g.equipos[0].fichas]).toEqual(['colocar', 1, 3]);
  expect(g.reproduciendo.id).toBe(g.carta.id);
});

test('el mando juega por un equipo ausente con comoEquipo', () => {
  const g = nueva();
  expect(hacer(g, 'u1', 'pasarTurno', {}, mando).ok).toBe(true);
  expect(hacer(g, 'u1', 'confirmar', { pos: 0, comoEquipo: 'b' }).ok).toBe(false);
  expect(hacer(g, 'u1', 'confirmar', { pos: 0, comoEquipo: 'b' }, mando)).toEqual({ ok: true });
});

test('pasarTurno solo con mando', () => {
  const g = nueva();
  expect(hacer(g, 'u1', 'pasarTurno')).toEqual({ ok: false, motivo: 'solo-mando' });
  expect(g.turno).toBe(0);
  expect(hacer(g, 'u1', 'pasarTurno', undefined, mando)).toEqual({ ok: true });
  expect(g.turno).toBe(1);
});

test('saltar y comprar', () => {
  const g = nueva();
  expect(hacer(g, 'u1', 'comprar').ok).toBe(false);
  expect(hacer(g, 'u3', 'saltar').ok).toBe(false);
  const antes = g.carta.id;
  expect(hacer(g, 'u1', 'saltar')).toEqual({ ok: true });
  expect(g.carta.id).not.toBe(antes);
  expect(g.reproduciendo.id).toBe(g.carta.id);
  g.equipos[0].fichas = 3;
  expect(hacer(g, 'u1', 'comprar')).toEqual({ ok: true });
  expect(g.equipos[0].linea).toHaveLength(2);
});

test('empezar, expulsar y tipos desconocidos no aplican', () => {
  const g = nueva();
  for (const tipo of ['empezar', 'expulsar', 'otra']) {
    expect(hacer(g, 'u1', tipo, {}, mando)).toEqual({ ok: false, motivo: 'no-aplica' });
  }
});

describe('aPublico y serialización', () => {
  test('aPublico oculta la carta hasta revelar y no modifica g', () => {
    const g = nueva();
    let p = aPublico(g);
    expect(p.carta).toEqual({ id: g.carta.id, audio: g.carta.audio });
    expect(p).not.toHaveProperty('mazo');
    expect(p).not.toHaveProperty('descartes');
    expect(p.mazoRestante).toBe(g.mazo.length);
    expect(g.carta.year).toBeDefined();
    hacer(g, 'u1', 'confirmar', { pos: 0 });
    expect(aPublico(g).carta).not.toHaveProperty('year');
    hacer(g, 'u1', 'revelar', {}, mando);
    p = aPublico(g);
    expect(p.carta.year).toBe(g.carta.year);
    expect(p).not.toHaveProperty('mazo');
    g.fase = 'final';
    expect(aPublico(g).carta.title).toBe(g.carta.title);
  });

  test('ida y vuelta conserva los arrays vacíos', () => {
    const g = nueva();
    hacer(g, 'u1', 'confirmar', { pos: 0 });
    expect([g.retos, g.descartes, g.fase]).toEqual([[], [], 'retos']);
    expect(deserializar(serializar(g))).toStrictEqual(g);
  });
});
