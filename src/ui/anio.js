// Piezas de "¿De qué año es?" que comparten "Jugar aquí" y la pantalla de sala, para que los dos
// modos se vean como el mismo juego. Lo de arriba es lógica pura (probada); lo de abajo, HTML.
import * as R from '../juego-anio/reglas.js';
import { esc, url } from './html.js';
import { color, decada, htmlLinea, nombreHueco } from './linea.js';

/* ---------- lógica ---------- */

// Lo que dice la pantalla al revelar.
export function veredicto(g) {
  const e = R.activo(g);
  const res = g.resultado;
  if (res.tipo === 'acierto') return `¡Bien colocada! La carta es para ${e.nombre}.`;
  if (res.tipo === 'robo') return `${e.nombre} ha fallado. ¡${g.equipos[res.equipo].nombre} se lleva la carta!`;
  return 'No era ahí. Nadie se lleva la carta.';
}

// Equipo cuya línea se enseña al revelar: quien se lleva la carta o, si nadie, el del turno.
export const duenoCarta = (g) => g.resultado.equipo ?? g.turno;

// Clasificación: el ganador primero y luego por cartas. Cada uno con su índice (su color).
export const ordenFinal = (g) => g.equipos.map((e, i) => ({ e, i }))
  .sort((a, b) => (b.i === g.ganador) - (a.i === g.ganador) || b.e.linea.length - a.e.linea.length);

// En retos, quién ocupa el hueco i: el equipo en turno, un retador o nadie (null).
export function ocupanteHueco(g, i) {
  if (i === g.pos) return { equipo: g.turno, reto: false };
  const r = g.retos.find((x) => x.pos === i);
  return r ? { equipo: r.equipo, reto: true } : null;
}

// Equipos que aún pueden retar (tienen ficha y no han retado), si queda algún hueco libre.
export function puedenRetar(g) {
  const libres = R.activo(g).linea.length - g.retos.length; // huecos: largo + 1, menos el elegido
  if (libres <= 0) return [];
  return g.equipos.map((_, i) => i)
    .filter((i) => i !== g.turno && g.equipos[i].fichas > 0 && !g.retos.some((r) => r.equipo === i));
}

// La canción que tiene que sonar: la carta en juego (también revelada); al acabar, ninguna.
export const cancionQueSuena = (g) => (g && g.fase !== 'final' && g.carta?.audio) || null;

/* ---------- HTML ---------- */

// Línea del turno en retos; libre(i) pinta un hueco que nadie ha cogido.
export function htmlLineaRetos(g, libre) {
  const e = R.activo(g);
  return htmlLinea(e.linea, (i) => {
    const o = ocupanteHueco(g, i);
    if (!o) return libre(i);
    const quien = esc(g.equipos[o.equipo].nombre);
    const que = o.reto ? `reto de ${quien}` : `elegido por ${quien}`;
    return `<button class="hueco elegido reto" style="${color(o.equipo)}" disabled aria-label="${nombreHueco(e.linea, i)}, ${que}">${quien}</button>`;
  });
}

// El año en grande con la portada, el veredicto, la pregunta de título y artista y la línea de quien
// se lleva la carta. disco: el HTML del disco, para seguir escuchando.
export function htmlRevelada(g, disco) {
  const e = R.activo(g);
  const c = g.carta;
  const dueno = g.equipos[duenoCarta(g)];
  return `<section class="revelada">
        <div class="etiqueta" style="${decada(c.year)}">${url(c.portada) ? `<img src="${url(c.portada)}" alt="">` : ''}
          <span class="grande display-large">${c.year}</span></div>
        <div class="texto">
          <p class="tema headline-medium">${esc(c.title)}<br><span class="artista">${esc(c.artist)}</span></p>
          ${url(c.enlace) ? `<p class="nota"><a href="${url(c.enlace)}" target="_blank" rel="noopener">Escuchar entera en Apple Music</a></p>` : ''}
          ${disco}</div></section>
      <h2 class="veredicto headline-large">${esc(veredicto(g))}</h2>
      <div class="panel"><p class="title-large">¿${esc(e.nombre)} dijo bien el título y el artista?</p>
        <div class="acciones"><md-filled-button data-a="siguiente" data-v="1">${e.fichas < R.MAX_FICHAS ? 'Sí, gana una ficha' : 'Sí, pero ya tiene el máximo'}</md-filled-button>
        <md-outlined-button data-a="siguiente" data-v="0">No</md-outlined-button></div></div>
      <h2 class="headline-medium linea-de">Línea de ${esc(dueno.nombre)}</h2>
      ${htmlLinea(dueno.linea, null, g.resultado.tipo === 'fallo' ? null : dueno.linea.find((x) => x.id === c.id))}`;
}

export const htmlGanador = (g) => `<h1 class="display-large">¡Gana ${esc(g.equipos[g.ganador].nombre)}!</h1>`;

export const htmlRanking = (g) => `<ol class="ranking">${ordenFinal(g).map(({ e, i }) => `<li><h3 class="headline-small" style="${color(i)}"><span class="punto"></span>${esc(e.nombre)}: ${e.linea.length} cartas</h3>${htmlLinea(e.linea)}</li>`).join('')}</ol>`;
