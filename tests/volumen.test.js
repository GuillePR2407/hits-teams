import { test, expect } from 'vitest';
import { leerVolumen, guardarVolumen, aplicarVolumen, htmlVolumen } from '../src/ui/volumen.js';

const almacen = (inicial = {}) => { const m = new Map(Object.entries(inicial)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m }; };

test('leerVolumen: lo guardado, recortado a 0–100; 80 si no hay nada o no vale', () => {
  expect(leerVolumen(almacen())).toBe(80);
  expect(leerVolumen(almacen({ 'hits:volumen': '35' }))).toBe(35);
  expect(leerVolumen(almacen({ 'hits:volumen': '150' }))).toBe(100);
  expect(leerVolumen(almacen({ 'hits:volumen': '-4' }))).toBe(0);
  expect(leerVolumen(almacen({ 'hits:volumen': '42.6' }))).toBe(43);
  expect(leerVolumen(almacen({ 'hits:volumen': 'mucho' }))).toBe(80);
  expect(leerVolumen(undefined)).toBe(80);
  expect(leerVolumen({ getItem: () => { throw new Error('SecurityError'); } })).toBe(80);
});

test('guardarVolumen recorta y guarda; aplicarVolumen pasa a 0–1', () => {
  const a = almacen();
  expect(guardarVolumen(120, a)).toBe(100); expect(a.m.get('hits:volumen')).toBe('100');
  expect(guardarVolumen('25', a)).toBe(25); expect(leerVolumen(a)).toBe(25);
  expect(guardarVolumen(50, { setItem: () => { throw new Error('lleno'); } })).toBe(50);
  const audio = { volume: 1 };
  aplicarVolumen(audio, 80); expect(audio.volume).toBe(0.8);
  aplicarVolumen(audio, 0); expect(audio.volume).toBe(0);
  aplicarVolumen(audio, 300); expect(audio.volume).toBe(1);
});

test('htmlVolumen: md-slider de 0 a 100 con nombre accesible y el valor', () => {
  const h = htmlVolumen(35);
  expect(h).toContain('<md-slider'); expect(h).toContain('aria-label="Volumen"');
  expect(h).toContain('min="0"'); expect(h).toContain('max="100"'); expect(h).toContain('value="35"');
});
