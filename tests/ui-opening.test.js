import { expect, test } from 'vitest';
import { htmlSolucion, textoOpciones, textoResultado } from '../src/ui/opening.js';

test('textoOpciones', () => {
  expect(textoOpciones({ canciones: 15, modo: 'hablada', epoca: 'todas' })).toBe('15 canciones · Respuesta hablada · Todas (2000–hoy)');
  expect(textoOpciones({ canciones: 10, modo: 'escrita', epoca: '2010s' })).toBe('10 canciones · Respuesta escrita · 2010–2019');
  expect(textoOpciones({})).toBe('15 canciones · Respuesta hablada · Todas (2000–hoy)');
});

test('textoResultado', () => {
  expect(textoResultado({ marcas: { cancion: true, artista: false, anime: true }, puntos: 5 }, 'Ana')).toBe('Ana: canción ✓, anime ✓ (+5)');
  expect(textoResultado({ marcas: { cancion: null, artista: false, anime: null }, puntos: 0 }, 'Leo')).toBe('Leo: no ha acertado nada');
});

test('htmlSolucion escapa y dice OP y año', () => {
  const h = htmlSolucion({ anime: 'A<b>', cancion: 'C', artistas: ['X', 'Y'], secuencia: 2, anio: 2019 });
  expect(h).toContain('A&lt;b&gt;'); expect(h).toContain('X, Y'); expect(h).toContain('OP2'); expect(h).toContain('2019');
});

// P4: sin intérprete no hay parte del artista, y la solución no deja un hueco vacío.
test('htmlSolucion sin artistas no pinta el artista', () => {
  const h = htmlSolucion({ anime: 'Ashita no Joe 2', cancion: 'Kizudarake no Eikou', artistas: [], secuencia: 1, anio: 1980 });
  expect(h).toContain('Kizudarake no Eikou');
  expect(h).not.toContain('class="artistas"');
});
