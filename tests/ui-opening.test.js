import { expect, test } from 'vitest';
import { textoOpciones } from '../src/ui/opening.js';

test('textoOpciones', () => {
  expect(textoOpciones({ canciones: 15, modo: 'hablada', epoca: 'todas' })).toBe('15 canciones · Respuesta hablada · Todas (2000–hoy)');
  expect(textoOpciones({ canciones: 10, modo: 'escrita', epoca: '2010s' })).toBe('10 canciones · Respuesta escrita · 2010–2019');
  expect(textoOpciones({})).toBe('15 canciones · Respuesta hablada · Todas (2000–hoy)');
});
