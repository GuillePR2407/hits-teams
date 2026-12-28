// La partida tal como la lleva el anfitrión: traduce las acciones de la sala a las reglas.
import * as R from '../juego-anio/reglas.js';

const DE_JUGADOR = ['confirmar', 'retar', 'saltar', 'comprar'];
const DE_MANDO = ['revelar', 'siguiente', 'pasarTurno'];

const sonando = carta => ({ fuente: 'itunes', id: carta?.id ?? null, inicio: null, pausado: true });

export function crearPartida(equipos, { meta }, canciones) {
  const g = R.crear({ equipos, meta, canciones });
  g.reproduciendo = sonando(g.carta);
  return g;
}

const bien = { ok: true };
const mal = motivo => ({ ok: false, motivo });
const resultado = hecho => (hecho ? bien : mal('no-permitido'));

// Las acciones llegan de los móviles: el hueco tiene que existir en la línea del turno.
const huecoValido = (g, pos) => Number.isInteger(pos) && pos >= 0 && pos <= R.activo(g).linea.length;

function deMando(g, tipo, datos) {
  // R13: con el turno que quiere pasar; si ya ha pasado (dos mandos, o mando y pantalla), no se pasa otro.
  if (tipo === 'pasarTurno') return datos.turno === R.numeroTurno(g) ? resultado(R.pasarTurno(g)) : mal('turno-viejo');
  if (tipo === 'siguiente') return resultado(R.siguiente(g, datos.acierto === true));
  // R.revelar no comprueba la fase.
  if (g.fase !== 'retos') return mal('no-permitido');
  R.revelar(g);
  return bien;
}

function deJugador(g, tipo, datos, equipoId) {
  const equipo = R.indiceEquipo(g, equipoId);
  if (tipo === 'retar') {
    if (equipo < 0) return mal('sin-equipo');
    if (!huecoValido(g, datos.pos)) return mal('pos-invalida');
    return resultado(R.retar(g, equipo, datos.pos));
  }
  if (equipo !== g.turno) return mal('no-es-tu-turno');
  // R12: saltar lleva la carta que quiere cambiar. Si ya no es la que suena, ya se cambió (dos toques, dos
  // del mismo equipo a la vez o una escritura que esperaba sin conexión): no se cobra otra ficha.
  if (tipo === 'saltar') return datos.carta === g.carta?.id ? resultado(R.saltar(g)) : mal('carta-vieja');
  if (tipo === 'comprar') return resultado(R.comprar(g));
  if (!huecoValido(g, datos.pos)) return mal('pos-invalida');
  return resultado(R.confirmar(g, datos.pos));
}

// `empezar` y `expulsar` no son de la partida: las maneja anfitrion.js.
export function procesarAccion(g, { uid, tipo, datos }, { equipoDe, esMando }) {
  const d = datos ?? {};
  const esDeMando = DE_MANDO.includes(tipo);
  if (!esDeMando && !DE_JUGADOR.includes(tipo)) return mal('no-aplica');
  if (esDeMando && !esMando) return mal('solo-mando');
  const carta = g.carta;
  const res = esDeMando
    ? deMando(g, tipo, d)
    : deJugador(g, tipo, d, (esMando && d.comoEquipo) || equipoDe(uid));
  if (g.carta !== carta) g.reproduciendo = sonando(g.carta);
  return res;
}

// Lo que ven todos: sin mazo, y sin la respuesta mientras no se revele.
export function aPublico(g) {
  const { mazo, descartes, ...publico } = g;
  publico.mazoRestante = mazo.length;
  if (g.fase !== 'revelada' && g.fase !== 'final' && g.carta) {
    publico.carta = { id: g.carta.id, audio: g.carta.audio };
  }
  return publico;
}

export const serializar = g => JSON.stringify(g);
export const deserializar = texto => JSON.parse(texto);
