// Panel del mando en Adivina el opening: lo que va en el cuerpo de htmlPanelMando (mando.js). Sin equipos:
// para empezar basta con un jugador en la sala. Con la partida empezada, lo que la pantalla hace en modo
// hablada (ver la respuesta, puntuar por partes, saltar y pasar de canción), para llevarla desde el móvil,
// y corregir a mano lo que ha decidido la regla (o un ✓ dado por error en hablada).
import { PARTES, PUNTOS } from '../../juego-opening/reglas.js';
import { esc } from '../../ui/html.js';
import { NOMBRE_PARTE, htmlSolucion } from '../../ui/opening.js';
import { jugadoresDesdeSala } from '../sala.js';
import { htmlCorregir } from './opening-estado.js';

const desactivado = (si) => (si ? 'disabled' : '');
const EN_JUEGO = ['sonando', 'pulsado', 'respondiendo'];

// Las marcas de "Confirmar" ('cancion,anime') como las espera puntuar.
export function marcasDe(texto) {
  const marcas = (texto ?? '').split(',');
  return Object.fromEntries(PARTES.map((p) => [p, marcas.includes(p)]));
}

// Cada botón lleva la carta (y "Confirmar", el turno) que se veía al pintarlo: si la partida ya ha cambiado
// (la pantalla ha puntuado o pasado de canción), el anfitrión lo descarta en vez de aplicarlo a la nueva.
const conCarta = (p) => `data-carta="${p.actual.id}"`;

function htmlEspera(sala, enviando) {
  if ((sala.meta?.estado ?? 'espera') !== 'espera') return '<p class="nota">Preparando la partida…</p>';
  const listo = jugadoresDesdeSala(sala.jugadores).length > 0;
  return `<div class="botones-mando">
      <md-filled-button data-a="m-empezar" ${desactivado(!listo || enviando)}>Empezar la partida</md-filled-button>
    </div>
    ${listo ? '' : '<p class="nota">Hace falta al menos un jugador en la sala.</p>'}`;
}

// Hablada: la solución (o el botón para verla), una marca por parte pendiente (P4: sin intérprete no hay
// artista) y "Confirmar" con las marcas que se ven. marcas: las que lleva este móvil, sin enviar.
function htmlPuntuar(p, marcas, enviando) {
  const { pendientes, respuestas, solucionVisible, turno } = p.ronda;
  const nombre = p.jugadores?.find((j) => j.uid === turno?.uid)?.nombre;
  const marcadas = marcas.filter((x) => pendientes.includes(x));
  return `${solucionVisible ? htmlSolucion(p.actual)
    : `<div class="botones-mando"><md-outlined-button data-a="m-ver" ${conCarta(p)} ${desactivado(enviando)}>Ver respuesta</md-outlined-button></div>`}
    <p class="title-medium">${nombre ? `¿Qué ha acertado ${esc(nombre)}?` : '¿Qué ha acertado?'}</p>
    <div class="marcas-mando">${pendientes.map((x) => {
      const si = marcadas.includes(x);
      return `<button type="button" class="marca-mando" data-a="m-marca" data-v="${x}" aria-pressed="${si}">${si ? '<span aria-hidden="true">✓ </span>' : ''}${NOMBRE_PARTE[x]} +${PUNTOS[x]}</button>`;
    }).join('')}</div>
    <div class="botones-mando"><md-filled-button data-a="m-puntuar" ${conCarta(p)} data-turno="${respuestas.length}" data-marcas="${marcadas.join(',')}" ${desactivado(enviando)}>Confirmar</md-filled-button></div>`;
}

// Las respuestas ya dadas en esta canción, para corregirlas tocando cada marca.
function htmlCorregirMando(p, enviando) {
  if (!p.ronda.respuestas.length) return '';
  return `<h3 class="title-small">Corregir respuestas</h3>${htmlCorregir(p, { accion: 'm-corregir', enviando })}`;
}

// p: el publico (o null); sala: la de escucharSala; enviando: el candado, cerrado; marcas: las partes marcadas
// en este móvil antes de "Confirmar".
export function htmlCuerpoMandoOpening(p, sala, { enviando = false, marcas = [] } = {}) {
  if (!p) return htmlEspera(sala, enviando);
  if (p.fase === 'final') return '<p class="nota">La revancha o la vuelta a la sala de espera se eligen en la pantalla.</p>';
  if (p.fase === 'revelada') {
    return `${htmlCorregirMando(p, enviando)}<div class="botones-mando"><md-filled-button data-a="m-siguiente-op" ${conCarta(p)} ${desactivado(enviando)}>Siguiente</md-filled-button></div>`;
  }
  const puntuar = p.fase === 'respondiendo' && p.modo === 'hablada' ? htmlPuntuar(p, marcas, enviando) : '';
  // Como en la pantalla, solo mientras está en juego: en revelada la regla ya no revela.
  const saltar = EN_JUEGO.includes(p.fase)
    ? `<div class="botones-mando"><md-text-button data-a="m-saltar" ${conCarta(p)} ${desactivado(enviando)}>Saltar canción</md-text-button></div>` : '';
  return `${puntuar}${htmlCorregirMando(p, enviando)}${saltar}`;
}

// Los botones del opening en accionesMando (mando.js). La carta y el turno, los pintados en el botón; sin
// ellos (p. ej. en las pruebas), los de p.
const carta = (d, p) => (d.carta != null ? Number(d.carta) : p.actual.id);
const turno = (d, p) => (d.turno != null ? Number(d.turno) : p.ronda.respuestas.length);
export const accionesMandoOpening = (enviar) => ({
  'm-ver': (d, p) => enviar('verRespuesta', { carta: carta(d, p) }),
  'm-puntuar': (d, p) => enviar('puntuar', { carta: carta(d, p), turno: turno(d, p), ...marcasDe(d.marcas) }),
  'm-saltar': (d, p) => enviar('revelar', { carta: carta(d, p) }),
  'm-siguiente-op': (d, p) => enviar('siguiente', { carta: carta(d, p) }),
  // data-valor: el valor nuevo de la marca (el contrario del que se veía).
  'm-corregir': (d, p) => enviar('corregir', { carta: carta(d, p), respuesta: Number(d.respuesta), parte: d.parte, valor: d.valor === '1' }),
});
