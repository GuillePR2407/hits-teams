// Piezas de "Adivina el opening" que comparten la pantalla de sala y el móvil.
import { opcionesValidas } from '../juego-opening/reglas.js';
import { esc } from './html.js';

export const NOMBRE_PARTE = { cancion: 'Canción', artista: 'Artista', anime: 'Anime' };
export const NOMBRE_MODO = { hablada: 'Respuesta hablada', escrita: 'Respuesta escrita' };
// Los del formulario de crear sala.
export const NOMBRE_TIPOS = { op: 'Solo openings', 'op-ed': 'Openings y endings', ed: 'Solo endings' };
export const NOMBRE_POPULARIDAD = { conocidos: 'Solo conocidos', todos: 'Todos' };
export const NOMBRE_INICIO = { principio: 'Desde el principio', azar: 'En un punto al azar' };
// Los del resumen de una línea, más cortos.
const RESUMEN_POPULARIDAD = { conocidos: 'Conocidos', todos: 'Todos' };
const RESUMEN_INICIO = { principio: 'Desde el principio', azar: 'Inicio al azar' };

// "2005–2015", o "1995" si es un solo año.
export const textoAnios = (desde, hasta) => (desde === hasta ? `${desde}` : `${desde}–${hasta}`);

// Las opciones de la sala en una línea:
// "15 canciones · Respuesta hablada · 2000–2026 · Solo openings · Conocidos · Desde el principio".
export function textoOpciones(opciones) {
  const { canciones, modo, desde, hasta, tipos, popularidad, inicio } = opcionesValidas(opciones);
  return [`${canciones} canciones`, NOMBRE_MODO[modo], textoAnios(desde, hasta), NOMBRE_TIPOS[tipos],
    RESUMEN_POPULARIDAD[popularidad], RESUMEN_INICIO[inicio]].join(' · ');
}

// La nota del formulario de crear sala: cuántos animes (franquicias) hay con lo elegido y si llegan para la
// partida, que lleva como mucho una canción de cada uno.
export function textoSeleccion(animes, canciones) {
  const cuantos = `${animes} ${animes === 1 ? 'anime' : 'animes'}`;
  if (animes === 0) return { vale: false, texto: 'Con esta selección no hay ningún anime. Amplía los años o los tipos de canción.' };
  if (animes < canciones) {
    return {
      vale: false,
      texto: `Con esta selección hay ${cuantos} y la partida tiene ${canciones} canciones. Amplía los años o los tipos de canción, o elige menos canciones.`,
    };
  }
  return { vale: true, texto: `Hay ${cuantos} con esta selección.` };
}

// Lo que ha sacado una respuesta: "Ana: canción ✓, anime ✓ (+5)" o "Leo: no ha acertado nada".
export function textoResultado(respuesta, nombre) {
  const bien = Object.keys(NOMBRE_PARTE).filter((p) => respuesta.marcas?.[p] === true);
  if (!bien.length) return `${nombre}: no ha acertado nada`;
  return `${nombre}: ${bien.map((p) => `${NOMBRE_PARTE[p].toLowerCase()} ✓`).join(', ')} (+${respuesta.puntos})`;
}

const NOMBRE_TIPO = { OP: 'Opening', ED: 'Ending' };

// La solución: anime, canción, artistas (si los hay, P4), tipo con su número y año ("Ending 1 · 2019").
// Sin tipo, cuenta como opening.
export function htmlSolucion(o) {
  const artistas = (o.artistas ?? []).filter(Boolean);
  const tipo = NOMBRE_TIPO[o.tipo] ?? NOMBRE_TIPO.OP;
  const op = [o.secuencia != null ? `${tipo} ${o.secuencia}` : tipo, o.anio].filter(Boolean).map(esc).join(' · ');
  return `<div class="solucion">
      <p class="anime display-small">${esc(o.anime)}</p>
      <p class="cancion headline-medium">«${esc(o.cancion)}»</p>
      ${artistas.length ? `<p class="artistas title-large">${esc(artistas.join(', '))}</p>` : ''}
      <p class="op nota">${op}</p>
    </div>`;
}
