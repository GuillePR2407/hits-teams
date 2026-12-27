import { test, expect } from 'vitest';
import { parseRuta } from '../src/router.js';

test('sin ruta, inicio', () => {
  expect(parseRuta('')).toEqual({ vista: 'inicio' });
  expect(parseRuta('#/')).toEqual({ vista: 'inicio' });
});

test('vistas sin parámetros', () => {
  expect(parseRuta('#/aqui')).toEqual({ vista: 'aqui' });
  expect(parseRuta('#/crear')).toEqual({ vista: 'crear' });
  expect(parseRuta('#/unirse')).toEqual({ vista: 'unirse' });
});

test('sala con código de 4 letras, en mayúsculas', () => {
  expect(parseRuta('#/sala/abcd')).toEqual({ vista: 'sala', codigo: 'ABCD' });
});

test('código que no son 4 letras, inicio', () => {
  expect(parseRuta('#/sala/AB')).toEqual({ vista: 'inicio' });
  expect(parseRuta('#/sala/ABCDE')).toEqual({ vista: 'inicio' });
  expect(parseRuta('#/sala/AB12')).toEqual({ vista: 'inicio' });
  expect(parseRuta('#/sala')).toEqual({ vista: 'inicio' });
});

test('sala con mando', () => {
  expect(parseRuta('#/sala/ABCD?mando=t1')).toEqual({ vista: 'sala', codigo: 'ABCD', mando: 't1' });
  expect(parseRuta('#/sala/abcd?mando=XYZ')).toEqual({ vista: 'sala', codigo: 'ABCD', mando: 'XYZ' });
});

test('ruta desconocida, inicio', () => {
  expect(parseRuta('#/loquesea')).toEqual({ vista: 'inicio' });
  expect(parseRuta('#/aqui/mas')).toEqual({ vista: 'inicio' });
});
