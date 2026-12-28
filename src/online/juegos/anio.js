// "¿De qué año es?" para el bucle del anfitrión: cómo se crea, cómo se juega y qué se publica.
import * as R from '../../juego-anio/reglas.js';
import { CANCIONES } from '../../juego-anio/canciones.js';
import { cargarCanciones, filtrarCanciones } from '../../juego-anio/musica.js';
import { aPublico, crearPartida, procesarAccion } from '../partida-anio.js';
import { equiposDesdeSala } from '../sala.js';

const MIN_EQUIPOS = 2;

// Juegan los equipos: los participantes son los que tienen algún jugador, en el orden de la sala de espera
// (por nombre), así los colores no cambian al empezar.
export const juegoAnio = {
  participantes: (sala) => equiposDesdeSala(sala.equipos, sala.jugadores)
    .filter((e) => e.jugadores.length > 0)
    .map(({ id, nombre }) => ({ id, nombre })),
  // `equipos()` da los equipos con jugadores en ese momento: mientras cargan las canciones pueden cambiar.
  async crear(equipos, opciones, { cargar = cargarCanciones } = {}) {
    if (equipos().length < MIN_EQUIPOS) return { error: 'pocos-equipos' };
    const canciones = await cargar(filtrarCanciones(CANCIONES, opciones));
    const lista = equipos();
    if (lista.length < MIN_EQUIPOS) return { error: 'pocos-equipos' };
    if (canciones.length < R.cartasNecesarias(lista.length, opciones.meta)) return { error: 'sin-canciones' };
    // Todas las canciones: así caben más equipos que lleguen tarde.
    return { g: crearPartida(lista, { meta: opciones.meta }, canciones) };
  },
  procesar: procesarAccion,
  aPublico,
  tiene: (g, id) => R.indiceEquipo(g, id) >= 0,
  // true, o el motivo por el que no entra.
  sumar: (g, equipo) => R.anadirEquipo(g, equipo) || 'sin-cartas',
  terminada: (g) => g.fase === 'final',
  // Los equipos de una partida, en su orden (su color), para la revancha.
  participantesDe: (g) => g.equipos.map(({ id, nombre }) => ({ id, nombre })),
};
