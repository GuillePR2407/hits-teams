import { test, expect } from 'vitest';
import {
  PARTES, PUNTOS, VENTANA_MS, TIEMPO_ESCRITA_MS, MARGEN_MS, MAX_RESPUESTA,
  opcionesValidas, candidatos, crear, anadirJugador, quitarJugador, pulsar, cerrarVentana, responder, puntuar,
  vencerTurno, verRespuesta, finTiempo, revelar, siguiente, corregir, ranking,
} from '../src/juego-opening/reglas.js';
import { acierta } from '../src/juego-opening/comparar.js';

const op = (id, anime, ingles, cancion, artista, anio) => ({ id, anime, ingles, sinonimos: [], cancion, artistas: [artista], anio, secuencia: 1, audio: `https://a.animethemes.moe/${id}.ogg` });
const openings = [
  op(1, 'Kimetsu no Yaiba', 'Demon Slayer', 'Gurenge', 'LiSA', 2019),
  op(2, 'Shingeki no Kyojin', 'Attack on Titan', 'Guren no Yumiya', 'Linked Horizon', 2013),
  op(3, 'Tokyo Ghoul', null, 'unravel', 'TK from Ling tosite sigure', 2014),
];
const jugadores = [{ uid: 'u1', nombre: 'Ana' }, { uid: 'u2', nombre: 'Leo' }, { uid: 'u3', nombre: 'Eva' }];
const nada = { cancion: false, artista: false, anime: false };
const puntos = (g, uid) => g.jugadores.find((j) => j.uid === uid).puntos;
const turnoDe = (g, uid, t) => { pulsar(g, uid, t, t); cerrarVentana(g, t + VENTANA_MS); };

// Azar con semilla, para que un fallo se pueda repetir.
function mulberry32(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('gana la pulsación de menor hora aunque llegue después (Review Focus 1)', () => {
  const g = crear({ jugadores, modo: 'hablada', openings });
  expect(pulsar(g, 'u1', 1050, 0)).toBe(true); expect(g.fase).toBe('pulsado'); expect(g.reproduciendo.pausado).toBe(true);
  expect(pulsar(g, 'u2', 1000, 100)).toBe(true); expect(pulsar(g, 'u2', 1001, 150)).toBe(false);
  expect(g.ronda.ventana).toEqual({ hasta: 300, pulsaciones: [{ uid: 'u1', hora: 1050 }, { uid: 'u2', hora: 1000 }] });
  expect(cerrarVentana(g, 299)).toBe(false); expect(cerrarVentana(g, 300)).toBe(true);
  expect(g.fase).toBe('respondiendo'); expect(g.ronda.turno).toEqual({ uid: 'u2', limite: null }); expect(g.ronda.ventana).toBe(null);
});
test('empate de hora: gana la que llegó primero', () => {
  const g = crear({ jugadores, modo: 'hablada', openings });
  pulsar(g, 'u3', 500, 0); pulsar(g, 'u1', 500, 10); cerrarVentana(g, 300);
  expect(g.ronda.turno.uid).toBe('u3');
});
test('puntos por partes y rebote: solo quedan las partes que faltan', () => {
  const g = crear({ jugadores, modo: 'hablada', openings });
  turnoDe(g, 'u2', 0);
  expect(puntuar(g, { cancion: false, artista: false, anime: true })).toBe(true);
  expect(puntos(g, 'u2')).toBe(3); expect(g.fase).toBe('sonando'); expect(g.reproduciendo.pausado).toBe(false);
  expect(g.ronda.pendientes).toEqual(['cancion', 'artista']); expect(g.ronda.bloqueados).toEqual(['u2']); expect(g.ronda.turno).toBe(null);
  turnoDe(g, 'u1', 1000);
  expect(puntuar(g, { cancion: true, artista: true, anime: true })).toBe(true);
  expect(g.ronda.respuestas[1]).toEqual({ uid: 'u1', texto: null, marcas: { cancion: true, artista: true, anime: null }, puntos: 3 });
  expect(puntos(g, 'u1')).toBe(3); expect(g.ronda.pendientes).toEqual([]); expect(g.fase).toBe('revelada');
  expect(g.reproduciendo.pausado).toBe(false);
});
test('fallo total: quien falló no vuelve a pulsar; si no queda nadie, se revela sola (Review Focus 2)', () => {
  const g = crear({ jugadores, modo: 'hablada', openings });
  turnoDe(g, 'u1', 0); puntuar(g, nada);
  expect(g.fase).toBe('sonando'); expect(pulsar(g, 'u1', 1000, 1000)).toBe(false); expect(g.fase).toBe('sonando');
  turnoDe(g, 'u2', 2000); puntuar(g, nada);
  turnoDe(g, 'u3', 4000); puntuar(g, nada);
  expect(g.fase).toBe('revelada'); expect(g.ronda.bloqueados).toEqual(['u1', 'u2', 'u3']);
  expect(g.jugadores.map((j) => j.puntos)).toEqual([0, 0, 0]);
});
test('con un solo jugador: si falla, se revela sola', () => {
  const g = crear({ jugadores: [jugadores[0]], modo: 'hablada', openings });
  turnoDe(g, 'u1', 0); expect(puntuar(g, nada)).toBe(true); expect(g.fase).toBe('revelada');
});
test('escrita: corrige sola con faltas y nombre en inglés; vencido el tiempo cuenta vacía', () => {
  const g = crear({ jugadores, modo: 'escrita', openings });
  turnoDe(g, 'u1', 0);
  expect(g.ronda.turno).toEqual({ uid: 'u1', limite: 300 + TIEMPO_ESCRITA_MS });
  expect(puntuar(g, nada)).toBe(false);
  expect(responder(g, 'u2', { cancion: 'gurenge', artista: '', anime: '' }, 400)).toBe(false);
  expect(responder(g, 'u1', { cancion: 'gurenje', artista: '', anime: 'demon slayer' }, 5000)).toBe(true);
  expect(g.ronda.respuestas[0]).toEqual({ uid: 'u1', texto: { cancion: 'gurenje', artista: '', anime: 'demon slayer' }, marcas: { cancion: true, artista: false, anime: true }, puntos: 5 });
  expect(g.fase).toBe('sonando');
  turnoDe(g, 'u2', 6000);
  const { limite } = g.ronda.turno;
  expect(vencerTurno(g, limite + MARGEN_MS)).toBe(false);
  expect(responder(g, 'u2', { cancion: '', artista: 'LiSA', anime: '' }, limite + MARGEN_MS + 1)).toBe(false);
  expect(vencerTurno(g, limite + MARGEN_MS + 1)).toBe(true);
  expect(g.ronda.respuestas[1]).toEqual({ uid: 'u2', texto: null, marcas: { cancion: null, artista: false, anime: null }, puntos: 0 });
});
test('responder recorta a MAX_RESPUESTA', () => {
  const g = crear({ jugadores, modo: 'escrita', openings });
  turnoDe(g, 'u1', 0); responder(g, 'u1', { cancion: 'x'.repeat(200), artista: 7, anime: '' }, 1000);
  expect(g.ronda.respuestas[0].texto).toEqual({ cancion: 'x'.repeat(MAX_RESPUESTA), artista: '', anime: '' });
});
test('finTiempo solo en sonando; revelar salta desde respondiendo; verRespuesta una vez', () => {
  const g = crear({ jugadores, modo: 'hablada', openings });
  pulsar(g, 'u1', 0, 0);
  expect(finTiempo(g)).toBe(false); expect(g.fase).toBe('pulsado');
  cerrarVentana(g, 300); expect(finTiempo(g)).toBe(false);
  expect(verRespuesta(g)).toBe(true); expect(verRespuesta(g)).toBe(false); expect(g.ronda.solucionVisible).toBe(true);
  expect(revelar(g)).toBe(true); expect(g.fase).toBe('revelada'); expect(g.ronda.respuestas).toEqual([]); expect(g.reproduciendo.pausado).toBe(false);
  expect(revelar(g)).toBe(false);
  expect(siguiente(g)).toBe(true); expect(g.ronda.solucionVisible).toBe(false);
  expect(finTiempo(g)).toBe(true); expect(g.fase).toBe('revelada');
});
test('corregir suma o resta y no da dos veces la misma parte', () => {
  const g = crear({ jugadores, modo: 'escrita', openings });
  turnoDe(g, 'u1', 0); responder(g, 'u1', { cancion: 'nada', artista: '', anime: '' }, 1000);
  turnoDe(g, 'u2', 2000); responder(g, 'u2', { cancion: 'Gurenge', artista: '', anime: '' }, 3000);
  expect(g.ronda.pendientes).toEqual(['artista', 'anime']);
  expect(corregir(g, 0, 'cancion', true)).toBe(false);
  expect(corregir(g, 0, 'anime', true)).toBe(true);
  expect(puntos(g, 'u1')).toBe(3); expect(g.ronda.respuestas[0].puntos).toBe(3); expect(g.ronda.pendientes).toEqual(['artista']);
  expect(corregir(g, 0, 'anime', true)).toBe(false);
  expect(corregir(g, 1, 'cancion', false)).toBe(true);
  expect(puntos(g, 'u2')).toBe(0); expect(g.ronda.pendientes).toEqual(['cancion', 'artista']);
  expect(corregir(g, 0, 'cancion', true)).toBe(true); expect(puntos(g, 'u1')).toBe(5);
  expect(corregir(g, 5, 'cancion', true)).toBe(false);
  expect(corregir(g, 0, 'artista', true)).toBe(true); expect(g.fase).toBe('revelada'); expect(puntos(g, 'u1')).toBe(6);
});
test('corregir una parte que no se jugaba no hace nada', () => {
  const g = crear({ jugadores, modo: 'hablada', openings });
  turnoDe(g, 'u1', 0); puntuar(g, { cancion: true, artista: false, anime: false });
  turnoDe(g, 'u2', 1000); puntuar(g, nada);
  expect(g.ronda.respuestas[1].marcas.cancion).toBe(null);
  expect(corregir(g, 1, 'cancion', true)).toBe(false);
});
test('siguiente hasta final; ranking con empates', () => {
  const g = crear({ jugadores, modo: 'hablada', openings });
  expect(g.total).toBe(3); expect(g.numero).toBe(1); expect(g.mazo.map((o) => o.id)).toEqual([2, 3]);
  expect(siguiente(g)).toBe(false);
  turnoDe(g, 'u1', 0); puntuar(g, { cancion: true, artista: true, anime: true });
  expect(siguiente(g)).toBe(true);
  expect(g.numero).toBe(2); expect(g.actual.id).toBe(2); expect(g.mazo.map((o) => o.id)).toEqual([3]);
  expect(g.reproduciendo).toEqual({ fuente: 'animethemes', id: 2, inicio: null, pausado: false });
  expect(g.ronda).toEqual({ pendientes: ['cancion', 'artista', 'anime'], bloqueados: [], ventana: null, turno: null, respuestas: [], solucionVisible: false });
  turnoDe(g, 'u2', 1000); puntuar(g, { cancion: true, artista: true, anime: true });
  siguiente(g); revelar(g);
  expect(siguiente(g)).toBe(true); expect(g.fase).toBe('final'); expect(g.reproduciendo.pausado).toBe(true);
  expect(siguiente(g)).toBe(false); expect(pulsar(g, 'u3', 9000, 9000)).toBe(false);
  expect(ranking(g)).toEqual([
    { uid: 'u1', nombre: 'Ana', puntos: 6, puesto: 1 }, { uid: 'u2', nombre: 'Leo', puntos: 6, puesto: 1 },
    { uid: 'u3', nombre: 'Eva', puntos: 0, puesto: 3 },
  ]);
});
test('anadirJugador entra con 0 y puede pulsar en la canción actual', () => {
  const g = crear({ jugadores: jugadores.slice(0, 2), modo: 'hablada', openings });
  expect(anadirJugador(g, { uid: 'u3', nombre: 'Eva' })).toBe(true);
  expect(anadirJugador(g, { uid: 'u3', nombre: 'Eva' })).toBe(false);
  expect(g.jugadores.at(-1)).toEqual({ uid: 'u3', nombre: 'Eva', puntos: 0 });
  expect(pulsar(g, 'u3', 0, 0)).toBe(true);
});
test('quitarJugador: con el turno cuenta como fallo; su pulsación sale de la ventana; deja el ranking', () => {
  const g = crear({ jugadores, modo: 'hablada', openings });
  turnoDe(g, 'u3', 0);
  expect(quitarJugador(g, 'u3')).toBe(true); expect(quitarJugador(g, 'u3')).toBe(false);
  expect(g.jugadores.map((j) => j.uid)).toEqual(['u1', 'u2']); expect(g.ronda.turno).toBe(null); expect(g.fase).toBe('sonando');
  expect(g.ronda.respuestas).toEqual([{ uid: 'u3', texto: null, marcas: { cancion: false, artista: false, anime: false }, puntos: 0 }]);
  pulsar(g, 'u1', 100, 1000); pulsar(g, 'u2', 200, 1010);
  quitarJugador(g, 'u1'); cerrarVentana(g, 1300);
  expect(g.ronda.turno.uid).toBe('u2');
  expect(ranking(g).map((r) => r.uid)).toEqual(['u2']);
});
test('quitar al único que había pulsado vuelve a sonando', () => {
  const g = crear({ jugadores, modo: 'hablada', openings });
  pulsar(g, 'u1', 0, 0); quitarJugador(g, 'u1');
  expect(g.fase).toBe('sonando'); expect(g.ronda.ventana).toBe(null); expect(g.reproduciendo.pausado).toBe(false);
});
const hoy = new Date().getFullYear();
test('opcionesValidas: años, tipos, popularidad e inicio', () => {
  expect(opcionesValidas(undefined)).toEqual({ canciones: 15, modo: 'hablada', desde: 2000, hasta: hoy, tipos: 'op', popularidad: 'conocidos', inicio: 'principio' });
  expect(opcionesValidas({ canciones: '10', modo: 'escrita', desde: '2005', hasta: 2015, tipos: 'op-ed', popularidad: 'todos', inicio: 'azar' }))
    .toEqual({ canciones: 10, modo: 'escrita', desde: 2005, hasta: 2015, tipos: 'op-ed', popularidad: 'todos', inicio: 'azar' });
  expect(opcionesValidas({ desde: 2015, hasta: 2005 })).toMatchObject({ desde: 2005, hasta: 2015 });
  expect(opcionesValidas({ desde: 1950, hasta: 3000 })).toMatchObject({ desde: 1980, hasta: hoy });
  expect(opcionesValidas({ desde: 'x', hasta: 2001.5, tipos: 'insert', popularidad: 1, inicio: 'medio' }))
    .toMatchObject({ desde: 2000, hasta: hoy, tipos: 'op', popularidad: 'conocidos', inicio: 'principio' });
  expect(opcionesValidas({ epoca: '2010s' })).not.toHaveProperty('epoca');
  expect(opcionesValidas({ canciones: 7, modo: 'x' })).toMatchObject({ canciones: 15, modo: 'hablada' });
  expect(opcionesValidas({ desde: null, hasta: '' })).toMatchObject({ desde: 2000, hasta: hoy });
  expect(opcionesValidas({ desde: true, hasta: [] })).toMatchObject({ desde: 2000, hasta: hoy });
});
test('candidatos', () => {
  expect(candidatos(openings[0], 'anime')).toEqual(['Kimetsu no Yaiba', 'Demon Slayer']);
  expect(candidatos(openings[2], 'anime')).toEqual(['Tokyo Ghoul']);
  expect(candidatos(openings[0], 'artista')).toEqual(['LiSA']); expect(candidatos(openings[0], 'cancion')).toEqual(['Gurenge']);
});

// Una acción al azar sobre g; devuelve el nuevo "ahora".
function accionAlAzar(g, azar, ahora) {
  const uid = () => ['u1', 'u2', 'u3'][Math.floor(azar() * 3)];
  const parte = () => PARTES[Math.floor(azar() * PARTES.length)];
  const texto = () => (azar() < 0.5 ? g.actual.cancion : 'algo');
  const n = Math.floor(azar() * 10);
  if (n === 0) pulsar(g, uid(), azar() < 0.1 ? 'x' : ahora - Math.floor(azar() * 500), ahora);
  else if (n === 1) cerrarVentana(g, ahora);
  else if (n === 2) {
    if (g.modo === 'escrita') responder(g, g.ronda.turno?.uid ?? uid(), { cancion: texto(), artista: g.actual.artistas[0] ?? 'x', anime: azar() < 0.5 ? g.actual.anime : '' }, ahora);
    else puntuar(g, { cancion: azar() < 0.5, artista: azar() < 0.5, anime: azar() < 0.5 });
  } else if (n === 3) vencerTurno(g, ahora);
  else if (n === 4) finTiempo(g);
  else if (n === 5) { if (azar() < 0.2) revelar(g); }
  else if (n === 6) siguiente(g);
  else if (n === 7) corregir(g, Math.floor(azar() * 4), parte(), azar() < 0.5);
  else if (n === 8) verRespuesta(g);
  else if (azar() < 0.15) {
    // Expulsar o volver a entrar (R9: expulsar no es vetar).
    const u = uid();
    if (azar() < 0.5) quitarJugador(g, u); else anadirJugador(g, { uid: u, nombre: NOMBRES[u] });
  } else pulsar(g, uid(), ahora, ahora);
}
const NOMBRES = { u1: 'Ana', u2: 'Leo', u3: 'Eva' };

test('1000 partidas al azar: nunca más de 6 puntos por canción, nunca negativos, y todas llegan a final', () => {
  // azar con semilla: mulberry32(semilla), definida en el test; si falla, el mensaje lleva la semilla.
  for (let semilla = 1; semilla <= 1000; semilla++) {
    const azar = mulberry32(semilla);
    const g = crear({ jugadores, modo: azar() < 0.5 ? 'hablada' : 'escrita', openings });
    let ahora = 0;
    for (let paso = 0; paso < 400 && g.fase !== 'final'; paso++) {
      ahora += Math.floor(azar() * 3000);
      accionAlAzar(g, azar, ahora);
      if (g.fase === 'revelada') expect(g.ronda.respuestas.reduce((s, r) => s + r.puntos, 0), `semilla ${semilla}`).toBeLessThanOrEqual(6);
      expect(g.jugadores.every((j) => j.puntos >= 0), `semilla ${semilla}`).toBe(true);
    }
    if (g.fase !== 'final') { revelar(g); while (siguiente(g)) revelar(g); }
    expect(g.fase, `semilla ${semilla}`).toBe('final');
  }
});

// Ruling P4: un opening sin intérprete no juega la parte del artista.
const sinArtista = [
  { ...op(10, 'Ashita no Joe 2', "Tomorrow's Joe 2", 'Kizudarake no Eikou', 'x', 1980), artistas: [] },
  op(11, 'Kimetsu no Yaiba', 'Demon Slayer', 'Gurenge', 'LiSA', 2019),
];

test('sin artista: la parte no existe y el máximo es 5 (hablada)', () => {
  const g = crear({ jugadores, modo: 'hablada', openings: sinArtista });
  expect(g.ronda.pendientes).toEqual(['cancion', 'anime']);
  expect(candidatos(g.actual, 'artista')).toEqual([]);
  turnoDe(g, 'u1', 0);
  expect(puntuar(g, { cancion: true, artista: true, anime: false })).toBe(true);
  expect(g.ronda.respuestas[0]).toEqual({ uid: 'u1', texto: null, marcas: { cancion: true, artista: null, anime: false }, puntos: 2 });
  expect(g.ronda.pendientes).toEqual(['anime']); expect(g.fase).toBe('sonando');
  turnoDe(g, 'u2', 1000);
  expect(puntuar(g, { cancion: true, artista: true, anime: true })).toBe(true);
  expect(g.ronda.respuestas[1].marcas).toEqual({ cancion: null, artista: null, anime: true });
  expect(g.ronda.pendientes).toEqual([]); expect(g.fase).toBe('revelada');
  expect(g.ronda.respuestas.reduce((s, r) => s + r.puntos, 0)).toBe(5);
  expect(corregir(g, 0, 'artista', true)).toBe(false); expect(puntos(g, 'u1')).toBe(2);
  // La siguiente sí tiene artista.
  siguiente(g);
  expect(g.ronda.pendientes).toEqual(['cancion', 'artista', 'anime']);
});

test('sin artista: escrita completa con canción y anime; corregir no toca el artista', () => {
  const g = crear({ jugadores, modo: 'escrita', openings: sinArtista });
  turnoDe(g, 'u1', 0);
  expect(responder(g, 'u1', { cancion: 'kizudarake no eiko', artista: 'alguien', anime: '' }, 1000)).toBe(true);
  expect(g.ronda.respuestas[0]).toEqual({ uid: 'u1', texto: { cancion: 'kizudarake no eiko', artista: 'alguien', anime: '' }, marcas: { cancion: true, artista: null, anime: false }, puntos: 2 });
  expect(g.ronda.pendientes).toEqual(['anime']);
  turnoDe(g, 'u2', 2000);
  expect(vencerTurno(g, 2300 + TIEMPO_ESCRITA_MS + MARGEN_MS + 1)).toBe(true);
  expect(g.ronda.respuestas[1].marcas).toEqual({ cancion: null, artista: null, anime: false });
  expect(corregir(g, 1, 'artista', true)).toBe(false);
  expect(corregir(g, 1, 'anime', true)).toBe(true);
  expect(puntos(g, 'u2')).toBe(PUNTOS.anime); expect(g.ronda.pendientes).toEqual([]); expect(g.fase).toBe('revelada');
});

test('sin artista: 300 partidas al azar nunca dan más de 5 puntos ni marcan el artista', () => {
  const solo = [sinArtista[0], { ...sinArtista[1], artistas: [] }];
  for (let semilla = 1; semilla <= 300; semilla++) {
    const azar = mulberry32(semilla);
    const g = crear({ jugadores, modo: azar() < 0.5 ? 'hablada' : 'escrita', openings: solo });
    let ahora = 0;
    for (let paso = 0; paso < 300 && g.fase !== 'final'; paso++) {
      ahora += Math.floor(azar() * 3000);
      accionAlAzar(g, azar, ahora);
      expect(g.ronda.respuestas.reduce((s, r) => s + r.puntos, 0), `semilla ${semilla}`).toBeLessThanOrEqual(5);
      expect(g.ronda.respuestas.every((r) => r.marcas.artista === null), `semilla ${semilla}`).toBe(true);
      expect(g.ronda.pendientes.includes('artista'), `semilla ${semilla}`).toBe(false);
      expect(g.jugadores.every((j) => j.puntos >= 0), `semilla ${semilla}`).toBe(true);
    }
  }
});

test('g es JSON puro', () => {
  const g = crear({ jugadores, modo: 'escrita', openings });
  turnoDe(g, 'u1', 0); responder(g, 'u1', { cancion: 'Gurenge', artista: '', anime: '' }, 1000);
  pulsar(g, 'u2', 2000, 2000);
  expect(JSON.parse(JSON.stringify(g))).toEqual(g);
});

test('expulsado y vuelto a entrar: corregir no lo deja en negativo (R9)', () => {
  const g = crear({ jugadores, modo: 'hablada', openings });
  turnoDe(g, 'u1', 0); puntuar(g, { cancion: true, artista: false, anime: false });
  expect(puntos(g, 'u1')).toBe(2);
  expect(quitarJugador(g, 'u1')).toBe(true);
  expect(anadirJugador(g, { uid: 'u1', nombre: 'Ana' })).toBe(true); expect(puntos(g, 'u1')).toBe(0);
  expect(corregir(g, 0, 'cancion', false)).toBe(false);
  expect(puntos(g, 'u1')).toBe(0); expect(g.ronda.respuestas[0]).toEqual({ uid: 'u1', texto: null, marcas: { cancion: true, artista: false, anime: false }, puntos: 2 });
  expect(g.ronda.pendientes).toEqual(['artista', 'anime']);
});

test('expulsado y vuelto a entrar: no pulsa otra vez en la misma canción, sí en la siguiente (R9)', () => {
  const g = crear({ jugadores, modo: 'hablada', openings });
  pulsar(g, 'u1', 0, 0);
  expect(quitarJugador(g, 'u1')).toBe(true); expect(g.ronda.bloqueados).toEqual(['u1']); expect(g.fase).toBe('sonando');
  anadirJugador(g, { uid: 'u1', nombre: 'Ana' });
  expect(pulsar(g, 'u1', 1000, 1000)).toBe(false); expect(g.fase).toBe('sonando');
  expect(pulsar(g, 'u2', 1000, 1000)).toBe(true);
  revelar(g); siguiente(g);
  expect(pulsar(g, 'u1', 2000, 2000)).toBe(true);
});

test('el expulsado bloqueado no cuenta como quien puede pulsar', () => {
  const g = crear({ jugadores: jugadores.slice(0, 2), modo: 'hablada', openings });
  turnoDe(g, 'u1', 0); puntuar(g, nada);
  expect(g.fase).toBe('sonando');
  expect(quitarJugador(g, 'u2')).toBe(true);
  expect(g.ronda.bloqueados).toEqual(['u1', 'u2']); expect(g.fase).toBe('revelada');
});

test('escrita: el artista vale con nombre y apellido en cualquier orden; la canción, no', () => {
  const g = crear({ jugadores, modo: 'escrita', openings: [op(20, 'Neon Genesis Evangelion', null, 'Zankoku na Tenshi no These', 'Yoko Takahashi', 1995), ...openings] });
  turnoDe(g, 'u1', 0);
  expect(responder(g, 'u1', { cancion: 'These Tenshi no na Zankoku', artista: 'Takahashi Yoko', anime: '' }, 1000)).toBe(true);
  expect(g.ronda.respuestas[0].marcas).toEqual({ cancion: false, artista: true, anime: false });
});
test('P14: verRespuesta solo con alguien respondiendo, y un rebote vuelve a ocultar la solución', () => {
  const g = crear({ jugadores, modo: 'hablada', openings });
  expect(verRespuesta(g)).toBe(false); expect(g.ronda.solucionVisible).toBe(false); // sonando
  pulsar(g, 'u1', 0, 0);
  expect(verRespuesta(g)).toBe(false); expect(g.ronda.solucionVisible).toBe(false); // pulsado
  cerrarVentana(g, VENTANA_MS);
  expect(verRespuesta(g)).toBe(true); expect(g.ronda.solucionVisible).toBe(true);
  // Ana acierta solo la canción: rebota y los demás aún pueden pulsar.
  expect(puntuar(g, { cancion: true })).toBe(true);
  expect(g.fase).toBe('sonando'); expect(g.ronda.solucionVisible).toBe(false);
  expect(verRespuesta(g)).toBe(false); expect(g.ronda.solucionVisible).toBe(false);
  // En el turno siguiente se puede volver a ver.
  turnoDe(g, 'u2', 1000);
  expect(verRespuesta(g)).toBe(true); expect(g.ronda.solucionVisible).toBe(true);
  revelar(g);
  expect(verRespuesta(g)).toBe(false);
});

test('la saga vale para el anime; otra saga no, y las cifras siguen mandando', () => {
  const jojo = { ...op(1, 'JoJo no Kimyou na Bouken Part 4', null, 'Crazy Noisy Bizarre Town', 'THE DU', 2016), saga: ["JoJo's Bizarre Adventure", 'JoJo'] };
  expect(acierta('JoJo', candidatos(jojo, 'anime'))).toBe(true);
  expect(acierta('jojos bizarre adventure', candidatos(jojo, 'anime'))).toBe(true);
  expect(acierta('Gundam', candidatos(jojo, 'anime'))).toBe(false);
  expect(acierta('JoJo Part 5', candidatos(jojo, 'anime'))).toBe(false);
});
