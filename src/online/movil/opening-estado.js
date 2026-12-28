// Móvil, Adivina el opening: qué ve cada jugador con lo publicado, y su HTML. Lógica pura, sin Firebase ni
// pantalla. La música suena solo en la pantalla de sala; aquí se pulsa y se ve cómo va la canción.
import { TIEMPO_HABLADA_MS } from '../../juego-opening/reglas.js';
import { esc } from '../../ui/html.js';
import { NOMBRE_PARTE, htmlSolucion } from '../../ui/opening.js';

const EN_JUEGO = ['sonando', 'pulsado'];

// p: el publico de la sala (o null). Devuelve { vista, yo, quien }:
// - vista: 'cargando' | 'final' | 'revelada' | 'fuera' | 'bloqueado' | 'pulsado-ya' | 'pulsar' | 'mi-turno'
//   | 'turno-de-otro';
// - yo: mi entrada de p.ranking ({ uid, nombre, puntos, puesto }) o null;
// - quien: el nombre de quien tiene el turno, o null.
// ronda.bloqueados puede tener uids que ya no juegan (expulsados, P9): por eso 'fuera' va antes.
export function queHagoOpening(p, uid) {
  if (!p) return { vista: 'cargando', yo: null, quien: null };
  const yo = p.ranking?.find((j) => j.uid === uid) ?? null;
  const { ronda } = p;
  const turno = ronda?.turno?.uid ?? null;
  const quien = turno ? (p.jugadores.find((j) => j.uid === turno)?.nombre ?? null) : null;
  const con = (vista) => ({ vista, yo, quien });
  if (p.fase === 'final' || p.fase === 'revelada') return con(p.fase);
  if (!p.jugadores.some((j) => j.uid === uid)) return con('fuera');
  if (EN_JUEGO.includes(p.fase)) {
    if (ronda.bloqueados?.includes(uid)) return con('bloqueado');
    if (ronda.ventana?.pulsaciones?.some((x) => x.uid === uid)) return con('pulsado-ya');
    return con('pulsar');
  }
  return con(turno === uid ? 'mi-turno' : 'turno-de-otro');
}

const textoPuntos = (n) => `${n} ${n === 1 ? 'punto' : 'puntos'}`;
export const textoCuenta = (ms) => `${Math.max(0, Math.ceil(ms / 1000))} s`;

const htmlTitulo = (titulo, nota) => `<section class="estado-turno">
    <h1 class="headline-medium" tabindex="-1">${titulo}</h1>${nota ? `<p class="nota">${nota}</p>` : ''}</section>`;

// El pulsador: redondo y grande. Solo se puede tocar en 'pulsar' y sin una pulsación en camino.
function htmlPulsador(p, texto, activo) {
  return `<div class="pulsador-caja">
      <button type="button" class="pulsador" data-a="pulsar" data-carta="${p.actual.id}" ${activo ? '' : 'disabled'}>${texto}</button>
    </div>`;
}

// Lo que he sacado yo en esta canción: mi respuesta, si he respondido.
function htmlMiResultado(p, q) {
  if (!q.yo) return '<p class="nota">Entrarás en la partida en cuanto la pantalla te sume.</p>';
  const mia = p.ronda.respuestas.find((r) => r.uid === q.yo.uid);
  const bien = mia ? Object.keys(NOMBRE_PARTE).filter((x) => mia.marcas?.[x] === true) : [];
  const detalle = bien.length ? ` (${bien.map((x) => `${NOMBRE_PARTE[x].toLowerCase()} ✓`).join(', ')})` : '';
  return `<p class="headline-small ganado">+${mia?.puntos ?? 0} en esta canción${detalle}</p>`;
}

function htmlFinal(p, q) {
  const titulo = q.yo ? `Has quedado ${q.yo.puesto}.º` : 'Fin de la partida';
  return `${htmlTitulo(titulo, 'La revancha o la vuelta a la sala de espera se eligen en la pantalla.')}
    <ol class="ranking ranking-opening">${p.ranking.map((j) => `<li${j.uid === q.yo?.uid ? ' aria-current="true" class="yo"' : ''}>
      <span class="puesto">${j.puesto}.</span><b>${esc(j.nombre)}</b><span class="puntos">${textoPuntos(j.puntos)}</span></li>`).join('')}</ol>`;
}

// Mis puntos y la canción, arriba en todas las vistas con partida.
function htmlCabecera(p, q) {
  return `<header class="mi-marcador">
      <span class="title-medium">Canción ${p.numero} de ${p.total}</span>
      ${q.yo ? `<b class="title-medium">${textoPuntos(q.yo.puntos)}</b>` : ''}
    </header>`;
}

// El HTML de la vista. enviando: hay una pulsación en camino (el candado, cerrado). cuenta: los ms que me
// quedan para responder (mi-turno); sin ella, los de entrada.
export function htmlOpeningMovil(p, q, { enviando = false, cuenta = null } = {}) {
  if (q.vista === 'cargando') return htmlTitulo('Mira la pantalla de la sala');
  const escrita = p.modo === 'escrita';
  const restante = cuenta ?? (escrita ? (p.ronda.turno?.limite ?? 0) - Date.now() : TIEMPO_HABLADA_MS);
  const cuerpo = {
    final: () => htmlFinal(p, q),
    revelada: () => `<section class="revelada-movil">${htmlSolucion(p.actual)}</section>${htmlMiResultado(p, q)}`,
    fuera: () => htmlTitulo('Mira la pantalla de la sala', 'Entrarás en la partida en cuanto la pantalla te sume.'),
    pulsar: () => htmlPulsador(p, '¡Pulsar!', !enviando),
    'pulsado-ya': () => htmlPulsador(p, '¡Pulsado! A ver quién ha sido el primero…', false),
    bloqueado: () => htmlPulsador(p, 'Ya has respondido en esta canción', false),
    'mi-turno': () => `${htmlTitulo('¡Te toca!', escrita ? 'Escribe tu respuesta' : 'Responde en voz alta')}
      <p class="cuenta display-medium" data-cuenta>${textoCuenta(restante)}</p>`,
    'turno-de-otro': () => htmlTitulo(`${esc(q.quien ?? 'Otro jugador')} está respondiendo`),
  }[q.vista]();
  return `${htmlCabecera(p, q)}${cuerpo}`;
}
