import { expect, test } from 'vitest';
import { htmlOpeningMovil, queHagoOpening } from '../src/online/movil/opening-estado.js';
import { descartaToque } from '../src/online/movil/opening.js';

const p = ({ fase, ventana = null, bloqueados = [], turno = null, solucionVisible = false, actual = { id: 1, audio: 'a' } }) => ({
  juego: 'opening', modo: 'hablada', numero: 1, total: 5, fase, actual,
  jugadores: [{ uid: 'u1', nombre: 'Ana', puntos: 0 }, { uid: 'u2', nombre: 'Leo', puntos: 0 }],
  ranking: [{ uid: 'u1', nombre: 'Ana', puntos: 0, puesto: 1 }, { uid: 'u2', nombre: 'Leo', puntos: 0, puesto: 1 }],
  ronda: { pendientes: ['cancion', 'artista', 'anime'], bloqueados, ventana, turno, respuestas: [], solucionVisible },
});
test('queHagoOpening', () => {
  expect(queHagoOpening(null, 'u1').vista).toBe('cargando');
  expect(queHagoOpening(p({ fase: 'sonando' }), 'u9').vista).toBe('fuera');
  expect(queHagoOpening(p({ fase: 'sonando' }), 'u1')).toEqual({ vista: 'pulsar', yo: { uid: 'u1', nombre: 'Ana', puntos: 0, puesto: 1 }, quien: null });
  expect(queHagoOpening(p({ fase: 'pulsado', ventana: { hasta: 1, pulsaciones: [{ uid: 'u1', hora: 1 }] } }), 'u1').vista).toBe('pulsado-ya');
  expect(queHagoOpening(p({ fase: 'pulsado', ventana: { hasta: 1, pulsaciones: [{ uid: 'u2', hora: 1 }] } }), 'u1').vista).toBe('pulsar');
  expect(queHagoOpening(p({ fase: 'sonando', bloqueados: ['u1'] }), 'u1').vista).toBe('bloqueado');
  expect(queHagoOpening(p({ fase: 'respondiendo', turno: { uid: 'u1', limite: null } }), 'u1').vista).toBe('mi-turno');
  expect(queHagoOpening(p({ fase: 'respondiendo', turno: { uid: 'u2', limite: null } }), 'u1')).toMatchObject({ vista: 'turno-de-otro', quien: 'Leo' });
  expect(queHagoOpening(p({ fase: 'revelada' }), 'u1').vista).toBe('revelada');
  expect(queHagoOpening(p({ fase: 'final' }), 'u9').vista).toBe('final');
});
test('el móvil no enseña la solución antes de revelada, aunque esté en los datos', () => {
  const visto = p({ fase: 'respondiendo', turno: { uid: 'u2', limite: null }, solucionVisible: true, actual: { id: 1, anime: 'Kimetsu no Yaiba', cancion: 'Gurenge', artistas: ['LiSA'], secuencia: 1, anio: 2019, audio: 'a' } });
  const html = htmlOpeningMovil(visto, queHagoOpening(visto, 'u1'));
  expect(html).not.toContain('Gurenge'); expect(html).not.toContain('Kimetsu'); expect(html).toContain('Leo está respondiendo');
  const revelada = { ...visto, fase: 'revelada' };
  expect(htmlOpeningMovil(revelada, queHagoOpening(revelada, 'u1'))).toContain('Gurenge');
});
test('el pulsador lleva la carta y se desactiva enviando', () => {
  const s = p({ fase: 'sonando' });
  expect(htmlOpeningMovil(s, queHagoOpening(s, 'u1'))).toMatch(/data-a="pulsar"(?![^>]*disabled)/);
  expect(htmlOpeningMovil(s, queHagoOpening(s, 'u1'), { enviando: true })).toMatch(/data-a="pulsar"[^>]*disabled/);
});
test('toque recién pintado: el mando nunca; el pulsador solo si antes no se veía el pulsador', () => {
  // Recién pintado (a los 100 ms) y ya mirado (a los 1000 ms).
  for (const a of ['m-ver', 'm-puntuar', 'm-saltar', 'm-siguiente-op', 'm-revelar']) {
    expect(descartaToque(a, 'revelada', 0, 100)).toBe(true);
    expect(descartaToque(a, 'revelada', 0, 1000)).toBe(false);
  }
  // "Siguiente" en el mando y el segundo toque cae en el pulsador de la canción nueva (o tras un rebote).
  expect(descartaToque('pulsar', 'revelada', 0, 100)).toBe(true);
  expect(descartaToque('pulsar', 'turno-de-otro', 0, 100)).toBe(true);
  expect(descartaToque('pulsar', 'revelada', 0, 1000)).toBe(false);
  // Ha pulsado otro y se sigue viendo el pulsador: es una carrera, no se descarta.
  expect(descartaToque('pulsar', 'pulsar', 0, 100)).toBe(false);
  // Ni expulsar ni las marcas, que no cambian la partida.
  expect(descartaToque('m-expulsar', 'revelada', 0, 100)).toBe(false);
  expect(descartaToque('m-marca', 'revelada', 0, 100)).toBe(false);
});
