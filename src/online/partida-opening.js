// La partida de opening tal como la lleva el anfitrión: traduce las acciones de la sala a las reglas.
// g es JSON puro: el anfitrión lo guarda tal cual, sin serializar aparte.
import * as R from '../juego-opening/reglas.js';

const DE_JUGADOR = ['pulsar', 'responder'];
const DE_MANDO = ['puntuar', 'verRespuesta', 'revelar', 'siguiente', 'corregir', 'finTiempo'];

const bien = { ok: true };
const mal = motivo => ({ ok: false, motivo });
const resultado = hecho => (hecho ? bien : mal('rechazada'));

// El mazo ya viene elegido.
export function crearPartida(participantes, opciones, openings) {
  return R.crear({
    jugadores: participantes.map(({ id, nombre }) => ({ uid: id, nombre })),
    modo: R.opcionesValidas(opciones).modo,
    openings,
  });
}

// Las fases en las que R.corregir acepta correcciones.
const CORREGIBLE = ['sonando', 'pulsado', 'respondiendo', 'revelada'];

// P9: la regla rechaza quitar una marca si el jugador se quedaría en negativo (expulsado y vuelto con 0).
function quedariaNegativo(g, indice, parte, valor) {
  if (!CORREGIBLE.includes(g.fase)) return false;
  const r = g.ronda.respuestas[indice];
  const j = r && g.jugadores.find(x => x.uid === r.uid);
  return valor === false && r?.marcas[parte] === true && !!j && j.puntos < R.PUNTOS[parte];
}

function corregir(g, { respuesta, parte, valor }) {
  if (!Number.isInteger(respuesta) || !R.PARTES.includes(parte) || typeof valor !== 'boolean') return mal('rechazada');
  if (R.corregir(g, respuesta, parte, valor)) return bien;
  return mal(quedariaNegativo(g, respuesta, parte, valor) ? 'puntos-negativos' : 'rechazada');
}

function deMando(g, tipo, d) {
  if (tipo === 'puntuar') {
    // El turno que veía el mando: si ya se puntuó (dos mandos, o un toque repetido), no se puntúa el siguiente.
    if (d.turno !== g.ronda.respuestas.length) return mal('turno-viejo');
    return resultado(R.puntuar(g, { cancion: d.cancion === true, artista: d.artista === true, anime: d.anime === true }));
  }
  if (tipo === 'corregir') return corregir(g, d);
  // P14: la solución solo se enseña con alguien respondiendo (p. ej. llega justo tras un rebote).
  if (tipo === 'verRespuesta' && g.fase !== 'respondiendo') return mal('no-aplica');
  return resultado(R[tipo](g));
}

function deJugador(g, tipo, uid, d, hora, ahora) {
  if (tipo === 'pulsar') return resultado(R.pulsar(g, uid, hora, ahora));
  return resultado(R.responder(g, uid, { cancion: d.cancion, artista: d.artista, anime: d.anime }, ahora));
}

// `empezar` y `expulsar` no son de la partida: las maneja anfitrion.js.
export function procesarAccion(g, { uid, tipo, datos, hora }, { esMando, ahora }) {
  const d = datos ?? {};
  const esDeMando = DE_MANDO.includes(tipo);
  if (!esDeMando && !DE_JUGADOR.includes(tipo)) return mal('no-aplica');
  if (esDeMando && !esMando) return mal('solo-mando');
  // Cada acción lleva el opening que se veía: si ya cambió, llega tarde y no se aplica al nuevo.
  if (d.carta !== g.actual?.id) return mal('carta-vieja');
  return esDeMando ? deMando(g, tipo, d) : deJugador(g, tipo, uid, d, hora, ahora);
}

// Lo que hace el reloj del anfitrión: cerrar la ventana de pulsaciones o vencer el turno escrito.
export function pasarTiempo(g, ahora) {
  return R.cerrarVentana(g, ahora) || R.vencerTurno(g, ahora);
}

// Lo que ven todos: sin mazo, y sin la respuesta mientras no se revele ni el mando la enseñe a quien responde
// (P14: un rebote la vuelve a ocultar). Nunca el audio (P11): el nombre del fichero dice el anime (p. ej.
// AshitaNoJoe2-OP1.ogg); solo suena en la pantalla, que lo lee de g.
export function aPublico(g) {
  const { mazo, ...publico } = g;
  publico.restantes = mazo.length;
  publico.ranking = R.ranking(g);
  const visible = g.fase === 'revelada' || g.fase === 'final' || (g.fase === 'respondiendo' && g.ronda.solucionVisible);
  if (g.actual) {
    const { audio, video, ...solucion } = g.actual;
    publico.actual = visible ? solucion : { id: g.actual.id };
  }
  return publico;
}
