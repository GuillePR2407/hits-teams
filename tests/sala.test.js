import { describe, expect, test } from 'vitest';
import {
  ALFABETO, CADUCIDAD_MS, MAX_JUGADORES, equiposDesdeSala, esMando, estadoDeSala,
  generarCodigo, nombreLibre, normalizarNombre, rolEnSala,
} from '../src/online/sala.js';

test('constantes', () => {
  expect(ALFABETO).toBe('ABCDEFGHJKLMNPQRSTUVWXYZ');
  expect(CADUCIDAD_MS).toBe(86400000);
  expect(MAX_JUGADORES).toBe(12);
});

test('generarCodigo: 4 letras sin I ni O', () => {
  for (let i = 0; i < 500; i++) expect(generarCodigo()).toMatch(/^[A-HJ-NP-Z]{4}$/);
  expect(generarCodigo(() => 0)).toBe('AAAA');
  expect(generarCodigo(() => 0.9999999)).toBe('ZZZZ');
});

test('estadoDeSala', () => {
  expect(estadoDeSala(null, 0)).toBe('no-existe');
  expect(estadoDeSala({ creada: 0 }, CADUCIDAD_MS + 1)).toBe('caducada');
  expect(estadoDeSala({ creada: 0 }, 1000)).toBe('abierta');
});

test('normalizarNombre', () => {
  expect(normalizarNombre('   ', 'Jugador')).toBe('Jugador');
  expect(normalizarNombre('  Ana   María ', 'x')).toBe('Ana María');
  expect(normalizarNombre('x'.repeat(40), 'y')).toHaveLength(24);
  // El corte no deja un espacio final ni medio emoji.
  expect(normalizarNombre(`${'x'.repeat(23)} abc`, 'y')).toBe('x'.repeat(23));
  expect(normalizarNombre(`${'x'.repeat(23)}🎵`, 'y')).toBe('x'.repeat(23));
});

describe('nombreLibre', () => {
  test('añade el primer número libre sin distinguir mayúsculas', () => {
    expect(nombreLibre('ana', ['Ana', 'Ana 2'])).toBe('ana 3');
    expect(nombreLibre('Leo', ['Ana'])).toBe('Leo');
  });

  test('no pasa de 24 caracteres al añadir el número', () => {
    const largo = 'x'.repeat(24);
    expect(nombreLibre(largo, [largo])).toBe(`${'x'.repeat(22)} 2`);
    expect(nombreLibre(largo, [largo, `${'x'.repeat(22)} 2`])).toBe(`${'x'.repeat(22)} 3`);
    const conEspacio = `${'x'.repeat(21)} yz`;
    expect(nombreLibre(conEspacio, [conEspacio])).toBe(`${'x'.repeat(21)} 2`);
  });
});

test('esMando y rolEnSala', () => {
  const meta = { anfitrion: 'h', mandos: { m: true } };
  expect([rolEnSala(meta, 'h'), esMando(meta, 'h')]).toEqual(['pantalla', true]);
  expect([rolEnSala(meta, 'm'), esMando(meta, 'm')]).toEqual(['jugador', true]);
  expect([rolEnSala(meta, 'z'), esMando(meta, 'z')]).toEqual(['jugador', false]);
  expect(esMando({ anfitrion: 'h' }, 'z')).toBe(false);
});

test('equiposDesdeSala cuenta conectados y deja fuera a jugadores sin equipo', () => {
  const equipos = { b: { nombre: 'Equipo 10' }, a: { nombre: 'Equipo 2' } };
  const jugadores = {
    u1: { nombre: 'Ana', equipo: 'a', conectado: true },
    u2: { nombre: 'Leo', equipo: 'a', conectado: false },
    u3: { nombre: 'Sin', conectado: true },
    u4: { nombre: 'Otro', equipo: 'borrado', conectado: true },
  };
  expect(equiposDesdeSala(equipos, jugadores)).toEqual([
    { id: 'a', nombre: 'Equipo 2', jugadores: ['Ana', 'Leo'], conectados: 1 },
    { id: 'b', nombre: 'Equipo 10', jugadores: [], conectados: 0 },
  ]);
  // Firebase devuelve null cuando el nodo no existe.
  expect(equiposDesdeSala(null, null)).toEqual([]);
});

test('sin uid no se es mando ni pantalla, aunque la meta esté vacía', () => {
  for (const meta of [null, {}, { mandos: { undefined: true, null: true } }]) {
    for (const uid of [undefined, null, '']) {
      expect(esMando(meta, uid)).toBe(false);
      expect(rolEnSala(meta, uid)).toBe('jugador');
    }
  }
});
