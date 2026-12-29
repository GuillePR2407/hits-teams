import { test, expect, vi } from 'vitest';
import { MARGEN_MS, quitarJugador, anadirJugador } from '../src/juego-opening/reglas.js';
import { crearPartida, procesarAccion, pasarTiempo, aPublico } from '../src/online/partida-opening.js';

const op = (id, anime, ingles, cancion, artista, anio) => ({ id, anime, ingles, sinonimos: [], cancion, artistas: [artista], anio, secuencia: 1, audio: `https://a.animethemes.moe/${id}.ogg` });
const openings = [
  op(1, 'Kimetsu no Yaiba', 'Demon Slayer', 'Gurenge', 'LiSA', 2019),
  op(2, 'Shingeki no Kyojin', 'Attack on Titan', 'Guren no Yumiya', 'Linked Horizon', 2013),
  op(3, 'Tokyo Ghoul', null, 'unravel', 'TK from Ling tosite sigure', 2014),
];

const participantes = [{ id: 'u1', nombre: 'Ana' }, { id: 'u2', nombre: 'Leo' }];
const nueva = (modo = 'hablada') => crearPartida(participantes, { canciones: 15, modo, desde: 2000, hasta: 2020 }, openings);
const de = (uid, tipo, datos, hora) => ({ uid, tipo, datos, hora });
const jugador = (ahora = 0) => ({ esMando: false, ahora });
const mando = (ahora = 0) => ({ esMando: true, ahora });

test('crearPartida', () => {
  const g = nueva();
  expect(g.jugadores).toEqual([{ uid: 'u1', nombre: 'Ana', puntos: 0 }, { uid: 'u2', nombre: 'Leo', puntos: 0 }]);
  expect(g).toMatchObject({ juego: 'opening', modo: 'hablada', total: 3, numero: 1, fase: 'sonando' });
  expect(nueva('nada').modo).toBe('hablada');
  expect(JSON.parse(JSON.stringify(g))).toEqual(g);
});
test('pulsar lleva la hora de la acción y el ahora del anfitrión', () => {
  const g = nueva();
  expect(procesarAccion(g, de('u1', 'pulsar', { carta: 1 }, 1050), jugador(0))).toEqual({ ok: true });
  expect(g.ronda.ventana).toEqual({ hasta: 300, pulsaciones: [{ uid: 'u1', hora: 1050 }] });
  expect(procesarAccion(g, de('u2', 'pulsar', { carta: 99 }, 1000), jugador(10))).toEqual({ ok: false, motivo: 'carta-vieja' });
  expect(procesarAccion(g, de('u1', 'pulsar', { carta: 1 }, 1060), jugador(20))).toEqual({ ok: false, motivo: 'rechazada' });
  expect(pasarTiempo(g, 299)).toBe(false); expect(pasarTiempo(g, 300)).toBe(true);
  expect(g.ronda.turno).toEqual({ uid: 'u1', limite: null });
});
test('las de mando sin mando, y las que no son del juego', () => {
  const g = nueva();
  for (const tipo of ['puntuar', 'verRespuesta', 'revelar', 'siguiente', 'corregir', 'finTiempo']) {
    expect(procesarAccion(g, de('u1', tipo, { carta: 1, turno: 0 }), jugador())).toEqual({ ok: false, motivo: 'solo-mando' });
  }
  for (const tipo of ['empezar', 'expulsar', 'otra']) expect(procesarAccion(g, de('u1', tipo, {}), mando())).toEqual({ ok: false, motivo: 'no-aplica' });
});
test('puntuar con el turno que se veía (Review Focus 4)', () => {
  const g = nueva();
  procesarAccion(g, de('u1', 'pulsar', { carta: 1 }, 0), jugador(0)); pasarTiempo(g, 300);
  const marcas = { cancion: true, artista: false, anime: false };
  expect(procesarAccion(g, de(null, 'puntuar', { carta: 1, turno: 5, ...marcas }), mando(400))).toEqual({ ok: false, motivo: 'turno-viejo' });
  expect(procesarAccion(g, de(null, 'puntuar', { carta: 1, turno: 0, ...marcas }), mando(400))).toEqual({ ok: true });
  expect(g.jugadores[0].puntos).toBe(2);
  expect(procesarAccion(g, de(null, 'puntuar', { carta: 1, turno: 1, ...marcas }), mando(500))).toEqual({ ok: false, motivo: 'rechazada' });
});
test('un siguiente que llega tarde no salta otra canción (Review Focus 4)', () => {
  const g = nueva();
  procesarAccion(g, de(null, 'revelar', { carta: 1 }), mando());
  expect(procesarAccion(g, de(null, 'siguiente', { carta: 1 }), mando())).toEqual({ ok: true });
  expect(procesarAccion(g, de(null, 'revelar', { carta: 1 }), mando())).toEqual({ ok: false, motivo: 'carta-vieja' });
  expect(g.numero).toBe(2); expect(g.fase).toBe('sonando');
});
test('responder y corregir', () => {
  const g = nueva('escrita');
  procesarAccion(g, de('u1', 'pulsar', { carta: 1 }, 0), jugador(0)); pasarTiempo(g, 300);
  expect(procesarAccion(g, de('u1', 'responder', { carta: 1, cancion: 'gurenge', artista: '', anime: '' }), jugador(1000))).toEqual({ ok: true });
  expect(g.jugadores[0].puntos).toBe(2);
  expect(procesarAccion(g, de(null, 'corregir', { carta: 1, respuesta: 0, parte: 'artista', valor: true }), mando())).toEqual({ ok: true });
  expect(g.jugadores[0].puntos).toBe(3);
  expect(procesarAccion(g, de(null, 'corregir', { carta: 1, respuesta: 0, parte: 'otra', valor: true }), mando())).toEqual({ ok: false, motivo: 'rechazada' });
});
test('corregir que dejaría puntos negativos lo dice (P9)', () => {
  const g = nueva('escrita');
  procesarAccion(g, de('u1', 'pulsar', { carta: 1 }, 0), jugador(0)); pasarTiempo(g, 300);
  procesarAccion(g, de('u1', 'responder', { carta: 1, cancion: 'gurenge', artista: '', anime: '' }), jugador(1000));
  quitarJugador(g, 'u1'); anadirJugador(g, { uid: 'u1', nombre: 'Ana' });
  const quitar = { carta: 1, respuesta: 0, parte: 'cancion', valor: false };
  expect(procesarAccion(g, de(null, 'corregir', quitar), mando())).toEqual({ ok: false, motivo: 'puntos-negativos' });
  expect(g.ronda.respuestas[0].marcas.cancion).toBe(true);
  expect(procesarAccion(g, de(null, 'corregir', { ...quitar, respuesta: 1.5 }), mando())).toEqual({ ok: false, motivo: 'rechazada' });
});
test('vencer el turno escrito con el reloj', () => {
  const g = nueva('escrita');
  procesarAccion(g, de('u1', 'pulsar', { carta: 1 }, 0), jugador(0)); pasarTiempo(g, 300);
  const fin = g.ronda.turno.limite + MARGEN_MS;
  expect(pasarTiempo(g, fin)).toBe(false); expect(pasarTiempo(g, fin + 1)).toBe(true);
  expect(g.ronda.respuestas[0].texto).toBe(null);
});
test('aPublico no enseña la respuesta antes de tiempo', () => {
  const g = nueva();
  const p = aPublico(g);
  expect(p.mazo).toBeUndefined(); expect(p.restantes).toBe(2);
  expect(p.actual).toEqual({ id: 1 }); // P11: el audio no, su nombre dice el anime
  expect(p.ranking.map((r) => r.puesto)).toEqual([1, 1]);
  expect(g.mazo).toHaveLength(2);
  // P14: en sonando no se enseña; con alguien respondiendo, sí.
  expect(procesarAccion(g, de(null, 'verRespuesta', { carta: 1 }), mando())).toEqual({ ok: false, motivo: 'no-aplica' });
  expect(aPublico(g).actual).toEqual({ id: 1 }); expect(g.ronda.solucionVisible).toBe(false);
  procesarAccion(g, de('u1', 'pulsar', { carta: 1 }, 0), jugador(0)); pasarTiempo(g, 300);
  expect(procesarAccion(g, de(null, 'verRespuesta', { carta: 1 }), mando())).toEqual({ ok: true });
  expect(aPublico(g).actual.cancion).toBe('Gurenge'); expect(aPublico(g).actual.audio).toBeUndefined();
  const h = nueva(); procesarAccion(h, de(null, 'revelar', { carta: 1 }), mando());
  const { audio, ...solucion } = openings[0];
  expect(aPublico(h).actual).toEqual(solucion);
  expect(JSON.stringify(aPublico(h))).not.toContain(audio);
});
test('publico nunca lleva el audio ni el vídeo, ni revelada', () => {
  const conVideo = openings.map((o) => ({ ...o, video: `https://v.animethemes.moe/${o.id}.webm` }));
  const g = crearPartida(participantes, { canciones: 15, modo: 'hablada' }, conVideo);
  expect(JSON.stringify(aPublico(g))).not.toMatch(/animethemes\.moe/);
  procesarAccion(g, { tipo: 'revelar', datos: { carta: g.actual.id } }, { esMando: true, ahora: 0 });
  expect(g.fase).toBe('revelada');
  expect(JSON.stringify(aPublico(g))).not.toMatch(/animethemes\.moe/);
});
test('en la pantalla final corregir se rechaza sin más', () => {
  const g = crearPartida(participantes, { modo: 'escrita' }, openings.slice(0, 1));
  procesarAccion(g, de('u1', 'pulsar', { carta: 1 }, 0), jugador(0)); pasarTiempo(g, 300);
  procesarAccion(g, de('u1', 'responder', { carta: 1, cancion: 'gurenge', artista: '', anime: '' }), jugador(1000));
  quitarJugador(g, 'u1'); anadirJugador(g, { uid: 'u1', nombre: 'Ana' });
  procesarAccion(g, de(null, 'revelar', { carta: 1 }), mando());
  procesarAccion(g, de(null, 'siguiente', { carta: 1 }), mando());
  expect(g.fase).toBe('final');
  expect(procesarAccion(g, de(null, 'corregir', { carta: 1, respuesta: 0, parte: 'cancion', valor: false }), mando())).toEqual({ ok: false, motivo: 'rechazada' });
});
test('corregir con un valor que no es booleano no quita la marca', () => {
  const g = nueva('escrita');
  procesarAccion(g, de('u1', 'pulsar', { carta: 1 }, 0), jugador(0)); pasarTiempo(g, 300);
  procesarAccion(g, de('u1', 'responder', { carta: 1, cancion: 'gurenge', artista: '', anime: '' }), jugador(1000));
  for (const valor of [undefined, 'false', 0, null]) {
    expect(procesarAccion(g, de(null, 'corregir', { carta: 1, respuesta: 0, parte: 'cancion', valor }), mando())).toEqual({ ok: false, motivo: 'rechazada' });
  }
  expect(g.ronda.respuestas[0].marcas.cancion).toBe(true); expect(g.jugadores[0].puntos).toBe(2);
});
test('finTiempo revela la canción una sola vez', () => {
  const g = nueva();
  expect(procesarAccion(g, de(null, 'finTiempo', { carta: 1 }), mando())).toEqual({ ok: true });
  expect(g.fase).toBe('revelada');
  expect(procesarAccion(g, de(null, 'finTiempo', { carta: 1 }), mando())).toEqual({ ok: false, motivo: 'rechazada' });
});
test('un corregir de la canción anterior no toca la nueva', () => {
  const g = nueva('escrita');
  procesarAccion(g, de('u1', 'pulsar', { carta: 1 }, 0), jugador(0)); pasarTiempo(g, 300);
  procesarAccion(g, de('u1', 'responder', { carta: 1, cancion: 'gurenge', artista: '', anime: '' }), jugador(1000));
  procesarAccion(g, de(null, 'revelar', { carta: 1 }), mando());
  procesarAccion(g, de(null, 'siguiente', { carta: 1 }), mando());
  expect(procesarAccion(g, de(null, 'corregir', { carta: 1, respuesta: 0, parte: 'artista', valor: true }), mando())).toEqual({ ok: false, motivo: 'carta-vieja' });
  expect(g.jugadores[0].puntos).toBe(2);
});
test('un finTiempo de la canción anterior no revela la nueva', () => {
  const g = nueva();
  procesarAccion(g, de(null, 'revelar', { carta: 1 }), mando());
  procesarAccion(g, de(null, 'siguiente', { carta: 1 }), mando());
  expect(g.numero).toBe(2); expect(g.fase).toBe('sonando');
  expect(procesarAccion(g, de(null, 'finTiempo', { carta: 1 }), mando())).toEqual({ ok: false, motivo: 'carta-vieja' });
  expect(g.fase).toBe('sonando');
});
test('P14: tras "Ver respuesta" y un acierto parcial, el rebote deja de publicar la solución', () => {
  const g = nueva();
  procesarAccion(g, de('u1', 'pulsar', { carta: 1 }, 0), jugador(0)); pasarTiempo(g, 300);
  procesarAccion(g, de(null, 'verRespuesta', { carta: 1 }), mando());
  expect(aPublico(g).actual.anime).toBe('Kimetsu no Yaiba');
  expect(procesarAccion(g, de(null, 'puntuar', { carta: 1, turno: 0, cancion: true }), mando())).toEqual({ ok: true });
  expect(g.fase).toBe('sonando'); expect(g.ronda.solucionVisible).toBe(false);
  expect(aPublico(g).actual).toEqual({ id: 1 });
  // Un "Ver respuesta" que llega justo tras el rebote no la vuelve a enseñar.
  expect(procesarAccion(g, de(null, 'verRespuesta', { carta: 1 }), mando())).toEqual({ ok: false, motivo: 'no-aplica' });
  expect(aPublico(g).actual).toEqual({ id: 1 });
  procesarAccion(g, de('u2', 'pulsar', { carta: 1 }, 1000), jugador(1000));
  expect(procesarAccion(g, de(null, 'verRespuesta', { carta: 1 }), mando(1100))).toEqual({ ok: false, motivo: 'no-aplica' });
  expect(aPublico(g).actual).toEqual({ id: 1 });
});

test('la saga no sale en publico antes de revelar', () => {
  const g = crearPartida(participantes, {}, [{ ...openings[0], saga: ['JoJo'] }, ...openings.slice(1)]);
  expect(JSON.stringify(aPublico(g))).not.toContain('JoJo');
  procesarAccion(g, { tipo: 'revelar', datos: { carta: g.actual.id } }, { esMando: true, ahora: 0 });
  expect(aPublico(g).actual.saga).toEqual(['JoJo']);
});
test('crearPartida sortea el inicio de cada canción solo con inicio al azar', () => {
  const azar = vi.fn().mockReturnValueOnce(0.25).mockReturnValueOnce(0.5).mockReturnValue(0.75);
  const g = crearPartida(participantes, { inicio: 'azar' }, openings.slice(0, 3), azar);
  expect([g.actual.inicio, ...g.mazo.map((o) => o.inicio)]).toEqual([0.25, 0.5, 0.75]);
  const h = crearPartida(participantes, {}, openings.slice(0, 3), azar);
  expect([h.actual.inicio, ...h.mazo.map((o) => o.inicio)]).toEqual([0, 0, 0]);
});
test('publico no lleva ni audio, ni video, ni inicio, en ninguna fase', () => {
  const g = crearPartida(participantes, { inicio: 'azar' }, openings.map((o) => ({ ...o, video: 'https://v.animethemes.moe/x.webm' })), () => 0.5);
  expect(aPublico(g).actual).toEqual({ id: g.actual.id });
  procesarAccion(g, { tipo: 'revelar', datos: { carta: g.actual.id } }, { esMando: true, ahora: 0 });
  for (const campo of ['audio', 'video', 'inicio']) expect(aPublico(g).actual).not.toHaveProperty(campo);
  expect(aPublico(g)).not.toHaveProperty('mazo');
});
test('crearPartida no toca el catálogo que recibe', () => {
  const catalogo = openings.map((o) => ({ ...o }));
  crearPartida(participantes, { inicio: 'azar' }, catalogo, () => 0.5);
  for (const o of catalogo) expect(o).not.toHaveProperty('inicio');
});
