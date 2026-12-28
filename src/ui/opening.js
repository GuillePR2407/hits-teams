// Piezas de "Adivina el opening" que comparten la pantalla de sala y el móvil.
import { opcionesValidas } from '../juego-opening/reglas.js';
import { EPOCAS } from '../juego-opening/epocas.js';
import { esc } from './html.js';

export const NOMBRE_PARTE = { cancion: 'Canción', artista: 'Artista', anime: 'Anime' };
export const NOMBRE_MODO = { hablada: 'Respuesta hablada', escrita: 'Respuesta escrita' };

// Las opciones de la sala en una línea: "15 canciones · Respuesta hablada · Todas (2000–hoy)".
export function textoOpciones(opciones) {
  const { canciones, modo, epoca } = opcionesValidas(opciones);
  return `${canciones} canciones · ${NOMBRE_MODO[modo]} · ${EPOCAS[epoca].nombre}`;
}

// Lo que ha sacado una respuesta: "Ana: canción ✓, anime ✓ (+5)" o "Leo: no ha acertado nada".
export function textoResultado(respuesta, nombre) {
  const bien = Object.keys(NOMBRE_PARTE).filter((p) => respuesta.marcas?.[p] === true);
  if (!bien.length) return `${nombre}: no ha acertado nada`;
  return `${nombre}: ${bien.map((p) => `${NOMBRE_PARTE[p].toLowerCase()} ✓`).join(', ')} (+${respuesta.puntos})`;
}

// La solución: anime, canción, artistas (si los hay, P4), OP y año.
export function htmlSolucion(o) {
  const artistas = (o.artistas ?? []).filter(Boolean);
  const op = [o.secuencia != null ? `OP${o.secuencia}` : 'OP', o.anio].filter(Boolean).map(esc).join(' · ');
  return `<div class="solucion">
      <p class="anime display-small">${esc(o.anime)}</p>
      <p class="cancion headline-medium">«${esc(o.cancion)}»</p>
      ${artistas.length ? `<p class="artistas title-large">${esc(artistas.join(', '))}</p>` : ''}
      <p class="op nota">${op}</p>
    </div>`;
}
