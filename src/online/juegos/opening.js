// "Adivina el opening" para el bucle del anfitrión: juega cada jugador de la sala, sin equipos.
//
// Contrato con la pantalla (Task 8) y los móviles:
// - Toda acción lleva en datos.carta el id del opening que se veía (si no es el actual, 'carta-vieja'), y
//   puntuar además datos.turno = g.ronda.respuestas.length al pintarlo ('turno-viejo'). También las de la
//   pantalla (accionLocal: puntuar, verRespuesta, revelar, siguiente, corregir y finTiempo al acabar o fallar
//   el audio): sus valores van pintados en el botón (data-carta, data-turno) y se leen con datosDelBoton (R14).
// - La pantalla no pulsa ni responde: sus acciones no tienen uid ni hora (el anfitrión usaría su reloj) y
//   las reglas las rechazan porque no es un jugador.
// - publico nunca lleva actual.audio ni actual.video (P11: el nombre del fichero dice el anime). La pantalla
//   de sala lee el audio de g (anfitrion.g().actual.audio y g.mazo[0]?.audio para precargar), nunca de publico.
// - corregir puede fallar con el motivo 'puntos-negativos' (P9). El anfitrión descarta en silencio las
//   acciones que no se aplican; si una vista quiere explicarlo, ese motivo sale de procesarAccion.
import { cargarCatalogo, elegirMazo, MIN_OPENINGS } from '../../juego-opening/catalogo.js';
import { rangoEpoca } from '../../juego-opening/epocas.js';
import { anadirJugador, opcionesValidas, quitarJugador } from '../../juego-opening/reglas.js';
import { aPublico, crearPartida, pasarTiempo, procesarAccion } from '../partida-opening.js';
import { jugadoresDesdeSala } from '../sala.js';

const terminada = (g) => g.fase === 'final';

export const juegoOpening = {
  // Todos los de la sala, conectados o no, por nombre: el mismo orden (y color) que en la sala de espera.
  participantes: (sala) => jugadoresDesdeSala(sala.jugadores).map(({ uid, nombre }) => ({ id: uid, nombre })),
  // `participantes()` da los de ese momento: mientras carga el catálogo pueden irse todos.
  async crear(participantes, opciones, { cargar = cargarCatalogo } = {}) {
    if (participantes().length === 0) return { error: 'pocos-jugadores' };
    const o = opcionesValidas(opciones);
    const mazo = elegirMazo(await cargar(rangoEpoca(o.epoca)), { epoca: o.epoca, cantidad: o.canciones });
    const lista = participantes();
    if (lista.length === 0) return { error: 'pocos-jugadores' };
    if (mazo.length < MIN_OPENINGS) return { error: 'sin-openings' };
    return { g: crearPartida(lista, o, mazo) };
  },
  procesar: procesarAccion,
  aPublico,
  alPasarTiempo: (g, ahora) => !terminada(g) && pasarTiempo(g, ahora),
  tiene: (g, id) => g.jugadores.some((j) => j.uid === id),
  sumar: (g, { id, nombre }) => anadirJugador(g, { uid: id, nombre }) || 'no-entra',
  // Expulsado: ya no está en la sala. Quien sale con "salir" sigue en jugadores (desconectado) y en la partida.
  quitarSalidos(g, ids) {
    const fuera = g.jugadores.filter((j) => !ids.includes(j.uid));
    fuera.forEach((j) => quitarJugador(g, j.uid));
    return fuera.length > 0;
  },
  terminada,
  participantesDe: (g) => g.jugadores.map(({ uid, nombre }) => ({ id: uid, nombre })),
};
