// Móvil, Adivina el opening: qué ve cada jugador con lo publicado, y su HTML. Lógica pura, sin Firebase ni
// pantalla. La música suena solo en la pantalla de sala; aquí se pulsa y se ve cómo va la canción.
import {
  MAX_RESPUESTA, PARTES, PUNTOS, TIEMPO_ESCRITA_MS, TIEMPO_HABLADA_MS,
} from '../../juego-opening/reglas.js';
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

// El pulsador: redondo y grande. Solo se puede tocar en 'pulsar' y sin una pulsación en camino. El título,
// oculto: es adonde vuelve el foco cuando el pulsador se desactiva al tocarlo.
function htmlPulsador(p, texto, activo) {
  return `<h1 class="visualmente-oculto" tabindex="-1">Pulsador</h1>
    <div class="pulsador-caja">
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
// quedan para responder (mi-turno), contados en este móvil; sin ella, los de entrada.
export function htmlOpeningMovil(p, q, { enviando = false, cuenta = null } = {}) {
  if (q.vista === 'cargando') return htmlTitulo('Mira la pantalla de la sala');
  const escrita = p.modo === 'escrita';
  const restante = cuenta ?? (escrita ? TIEMPO_ESCRITA_MS : TIEMPO_HABLADA_MS);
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

// Si otra respuesta de la ronda (no la indice) tiene esa parte acertada.
export const parteDeOtro = (ronda, indice, parte) => ronda.respuestas.some((r, i) => i !== indice && r.marcas?.[parte] === true);

// Lo que envía responder: lo escrito, cortado a MAX_RESPUESTA; '' (nunca undefined) en las partes que ya no
// están en pendientes, que no se juegan.
export function datosRespuesta(p, campos) {
  const datos = { carta: p.actual.id };
  for (const parte of PARTES) {
    datos[parte] = p.ronda.pendientes.includes(parte) ? String(campos[parte] ?? '').slice(0, MAX_RESPUESTA) : '';
  }
  return datos;
}

// La respuesta escrita se envía sola cuando quedan estos ms: así llega antes del límite (con MARGEN_MS de
// sobra para el viaje).
export const ENVIO_SOLO_MS = 500;

// Si toca enviar sola la respuesta escrita: se acaba el tiempo, aún no se ha enviado y hay algo escrito
// (con todo vacío no se envía nada: cuenta como fallo al vencer el turno).
export function debeEnviarSolo({ restante, campos, enviada }) {
  return restante <= ENVIO_SOLO_MS && !enviada && Object.values(campos).some((v) => String(v ?? '').trim() !== '');
}

// Cómo sale cada campo: 'libre' (pendiente), 'acertada' (ya la tiene alguien) u 'oculta' (no se juega: un
// opening sin intérprete no tiene artista, P4, y en publico no se ve actual.artistas antes de revelar).
export function estadoParte(ronda, parte) {
  if (ronda.pendientes.includes(parte)) return 'libre';
  return ronda.respuestas.some((r) => r.marcas?.[parte] === true) ? 'acertada' : 'oculta';
}

export const CATEGORIA = { cancion: 'canciones', artista: 'artistas', anime: 'animes' };
export const YA_ACERTADA = '✓ ya acertada';

// Las sugerencias de un campo: botones que lo rellenan al tocarlos (data-v, el nombre entero).
export function htmlSugerencias(parte, lista) {
  return lista.map((nombre) => `<button type="button" class="sugerencia" data-a="sugerencia" data-parte="${parte}" data-v="${esc(nombre)}">${esc(nombre)}</button>`).join('');
}

// El formulario de la respuesta escrita, vacío. Se pinta una vez por turno; luego, la vista solo cambia en
// su sitio lo desactivado y las sugerencias, para no perder lo escrito.
export function htmlFormularioEscrita(p) {
  const campos = PARTES.map((parte) => {
    const estado = estadoParte(p.ronda, parte);
    return `<div class="campo-escrita" data-parte="${parte}"${estado === 'oculta' ? ' hidden' : ''}>
      <md-outlined-text-field name="${parte}" label="${NOMBRE_PARTE[parte]}" maxlength="${MAX_RESPUESTA}" autocomplete="off"
        autocapitalize="off" spellcheck="false"${estado === 'acertada' ? ` disabled supporting-text="${YA_ACERTADA}"` : ''}></md-outlined-text-field>
      <div class="sugerencias" data-sugerencias="${parte}"></div>
    </div>`;
  }).join('');
  return `<form class="respuesta-escrita" novalidate>${campos}
      <div class="acciones"><md-filled-button type="submit">Enviar</md-filled-button></div>
    </form>`;
}

const SIN_NOMBRE = 'Un jugador que ha salido';

// Por qué no se puede corregir la parte de la respuesta indice (lo que el anfitrión rechazaría sin decir
// nada), o null si se puede. g: el publico o la partida.
export function motivoNoCorregir(g, indice, parte) {
  const { ronda } = g;
  const r = ronda.respuestas[indice];
  const valor = r?.marcas?.[parte];
  if (valor !== true && valor !== false) return 'No se jugaba';
  const j = g.jugadores.find((x) => x.uid === r.uid);
  if (!j) return 'Ya no está en la partida';
  if (!valor && parteDeOtro(ronda, indice, parte)) return 'Esa parte ya la acertó otro jugador';
  if (valor && j.puntos < PUNTOS[parte]) return 'Se quedaría con puntos negativos';
  return null;
}

// Las respuestas de la ronda con lo escrito y una marca por parte jugada, que se toca para cambiarla (de ✗
// a ✓ o al revés). accion: el data-a de las marcas ('corregir' en la pantalla, 'm-corregir' en el mando);
// estilo(uid): el style de cada fila (el color del jugador en la pantalla). Cada marca lleva lo que se veía
// al pintarla (P12): la carta, la respuesta, la parte y el valor nuevo. Lo que el anfitrión rechazaría sale
// desactivado y dice por qué; una marca null (la parte no se jugaba) no sale. conTextoAcertado: si se ve lo
// escrito en las partes acertadas; la pantalla, que la mira todo el grupo, no lo enseña hasta revelada (P16:
// «Gurenge» ✓ daría la respuesta a quien rebota). Lo escrito en una ✗ se ve siempre: hace falta para corregir.
export function htmlCorregir(g, { accion, enviando = false, estilo = () => '', conTextoAcertado = true } = {}) {
  return `<ul class="respuestas corregir">${g.ronda.respuestas.map((r, i) => {
    const j = g.jugadores.find((x) => x.uid === r.uid);
    const marcas = PARTES.filter((parte) => r.marcas?.[parte] === true || r.marcas?.[parte] === false).map((parte) => {
      const valor = r.marcas[parte];
      const escrito = typeof r.texto?.[parte] === 'string' && r.texto[parte] && (!valor || conTextoAcertado);
      const dicho = escrito ? ` «${esc(r.texto[parte])}»` : '';
      const motivo = motivoNoCorregir(g, i, parte);
      const nota = motivo && j ? `<span class="nota">${motivo}</span>` : '';
      return `<span class="marca-caja"><button type="button" class="marca-corregir ${valor ? 'bien' : 'mal'}" data-a="${accion}" data-carta="${g.actual.id}"
        data-respuesta="${i}" data-parte="${parte}" data-valor="${valor ? 0 : 1}" aria-pressed="${valor}"${motivo || enviando ? ' disabled' : ''}>${NOMBRE_PARTE[parte]}${dicho} ${valor ? '✓' : '✗'}</button>${nota}</span>`;
    }).join('');
    const css = estilo(r.uid);
    return `<li${css ? ` style="${css}"` : ''}><span class="quien"><b>${esc(j?.nombre ?? SIN_NOMBRE)}</b> <span class="puntos">(+${r.puntos})</span></span>
      <span class="marcas-corregir">${marcas}</span></li>`;
  }).join('')}</ul>`;
}
