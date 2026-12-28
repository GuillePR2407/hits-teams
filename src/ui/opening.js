// Piezas de "Adivina el opening" que comparten la pantalla de sala y el móvil.
import { opcionesValidas } from '../juego-opening/reglas.js';
import { EPOCAS } from '../juego-opening/epocas.js';

export const NOMBRE_PARTE = { cancion: 'Canción', artista: 'Artista', anime: 'Anime' };
export const NOMBRE_MODO = { hablada: 'Respuesta hablada', escrita: 'Respuesta escrita' };

// Las opciones de la sala en una línea: "15 canciones · Respuesta hablada · Todas (2000–hoy)".
export function textoOpciones(opciones) {
  const { canciones, modo, epoca } = opcionesValidas(opciones);
  return `${canciones} canciones · ${NOMBRE_MODO[modo]} · ${EPOCAS[epoca].nombre}`;
}
