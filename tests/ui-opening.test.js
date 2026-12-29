import { expect, test } from 'vitest';
import {
  NOMBRE_INICIO, NOMBRE_POPULARIDAD, NOMBRE_TIPOS, htmlSolucion, textoAnios, textoOpciones, textoResultado, textoSeleccion,
} from '../src/ui/opening.js';

const hoy = new Date().getFullYear();

test('textoOpciones', () => {
  expect(textoOpciones({})).toBe(`15 canciones · Respuesta hablada · 2000–${hoy} · Solo openings · Conocidos · Desde el principio`);
  expect(textoOpciones({ canciones: 10, modo: 'escrita', desde: 2005, hasta: 2015, tipos: 'op-ed', inicio: 'azar' }))
    .toBe('10 canciones · Respuesta escrita · 2005–2015 · Openings y endings · Conocidos · Inicio al azar');
  expect(textoOpciones({ desde: 1995, hasta: 1995, tipos: 'ed', popularidad: 'todos' })).toBe('15 canciones · Respuesta hablada · 1995 · Solo endings · Todos · Desde el principio');
});

test('textoAnios y los nombres del formulario', () => {
  expect(textoAnios(2005, 2015)).toBe('2005–2015');
  expect(textoAnios(1995, 1995)).toBe('1995');
  expect(NOMBRE_TIPOS).toEqual({ op: 'Solo openings', 'op-ed': 'Openings y endings', ed: 'Solo endings' });
  expect(NOMBRE_POPULARIDAD).toEqual({ conocidos: 'Solo conocidos', todos: 'Todos' });
  expect(NOMBRE_INICIO).toEqual({ principio: 'Desde el principio', azar: 'En un punto al azar' });
});

test('textoResultado', () => {
  expect(textoResultado({ marcas: { cancion: true, artista: false, anime: true }, puntos: 5 }, 'Ana')).toBe('Ana: canción ✓, anime ✓ (+5)');
  expect(textoResultado({ marcas: { cancion: null, artista: false, anime: null }, puntos: 0 }, 'Leo')).toBe('Leo: no ha acertado nada');
});

test('htmlSolucion escapa y dice Opening N y año', () => {
  const h = htmlSolucion({ anime: 'A<b>', cancion: 'C', artistas: ['X', 'Y'], secuencia: 2, anio: 2019 });
  expect(h).toContain('A&lt;b&gt;'); expect(h).toContain('X, Y'); expect(h).toContain('Opening 2'); expect(h).toContain('2019');
});

// P4: sin intérprete no hay parte del artista, y la solución no deja un hueco vacío.
test('htmlSolucion sin artistas no pinta el artista', () => {
  const h = htmlSolucion({ anime: 'Ashita no Joe 2', cancion: 'Kizudarake no Eikou', artistas: [], secuencia: 1, anio: 1980 });
  expect(h).toContain('Kizudarake no Eikou');
  expect(h).not.toContain('class="artistas"');
});

test('textoSeleccion', () => {
  expect(textoSeleccion(46, 15)).toEqual({ vale: true, texto: 'Hay 46 animes con esta selección.' });
  expect(textoSeleccion(1, 1)).toEqual({ vale: true, texto: 'Hay 1 anime con esta selección.' });
  expect(textoSeleccion(12, 15)).toEqual({ vale: false, texto: 'Con esta selección hay 12 animes y la partida tiene 15 canciones. Amplía los años o los tipos de canción, o elige menos canciones.' });
  expect(textoSeleccion(0, 5)).toEqual({ vale: false, texto: 'Con esta selección no hay ningún anime. Amplía los años o los tipos de canción.' });
});

test('htmlSolucion dice Opening N o Ending N', () => {
  expect(htmlSolucion({ anime: 'A', cancion: 'C', artistas: [], tipo: 'OP', secuencia: 2, anio: 2019 })).toContain('Opening 2 · 2019');
  expect(htmlSolucion({ anime: 'A', cancion: 'C', artistas: [], tipo: 'ED', secuencia: 1, anio: 2019 })).toContain('Ending 1 · 2019');
});
