// Móvil con mando de anfitrión: el panel plegable "Anfitrión" con lo que haría la pantalla de sala, para
// llevar la partida sin tocar el portátil. Lo insertan las vistas del móvil cuando esMando(meta, uid).
// "Jugar por" lo lleva la vista de la partida: cambia el equipo con el que se juega y añade comoEquipo.
import * as R from '../../juego-anio/reglas.js';
import { esc } from '../../ui/html.js';
import { enviarAccion } from '../repo.js';
import { equiposDesdeSala, puedeEmpezar } from '../sala.js';
import { accionesMandoOpening, htmlCuerpoMandoOpening } from './mando-opening.js';

const desactivado = (si) => (si ? 'disabled' : '');

function htmlEspera(sala, enviando) {
  const listo = puedeEmpezar(equiposDesdeSala(sala.equipos, sala.jugadores));
  return `<div class="botones-mando">
      <md-filled-button data-a="m-empezar" ${desactivado(!listo || enviando)}>Empezar la partida</md-filled-button>
    </div>
    ${listo ? '' : '<p class="nota">Hacen falta al menos dos equipos con jugadores.</p>'}`;
}

function htmlFase(p, enviando) {
  const e = R.activo(p);
  if (p.fase === 'retos') {
    return `<div class="botones-mando"><md-filled-button data-a="m-revelar" ${desactivado(enviando)}>Revelar el año</md-filled-button></div>`;
  }
  if (p.fase === 'revelada') {
    return `<p class="title-medium">¿${esc(e.nombre)} dijo bien el título y el artista?</p>
      <div class="botones-mando">
        <md-filled-button data-a="m-acierto" data-v="1" ${desactivado(enviando)}>${e.fichas < R.MAX_FICHAS ? 'Sí, gana una ficha' : 'Sí, pero ya tiene el máximo'}</md-filled-button>
        <md-outlined-button data-a="m-acierto" data-v="0" ${desactivado(enviando)}>No</md-outlined-button>
      </div>`;
  }
  return '';
}

// Jugar por un equipo que no tiene a nadie con el móvil a mano.
function htmlJugarPor(p, equipo, jugandoPor, enviando) {
  const por = p.equipos.find((e) => e.id === jugandoPor);
  const otros = p.equipos.filter((e) => e.id !== equipo && e.id !== jugandoPor);
  return `<h3 class="title-small">Jugar por otro equipo</h3>
    ${por ? `<p class="nota">Juegas por <b>${esc(por.nombre)}</b>: lo que toques arriba cuenta para ellos.</p>` : ''}
    <div class="botones-mando">
      ${otros.map((e) => `<md-outlined-button data-a="m-jugar-por" data-v="${esc(e.id)}" ${desactivado(enviando)}>Jugar por ${esc(e.nombre)}</md-outlined-button>`).join('')}
      ${por ? `<md-text-button data-a="m-jugar-por" data-v="" ${desactivado(enviando)}>${equipo ? 'Volver a mi equipo' : `Dejar de jugar por ${esc(por.nombre)}`}</md-text-button>` : ''}
    </div>`;
}

function htmlJugadores(sala, uid) {
  const otros = Object.entries(sala.jugadores ?? {})
    .filter(([id, j]) => id !== uid && j?.nombre)
    .sort(([, a], [, b]) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
  if (!otros.length) return '';
  return `<h3 class="title-small">Jugadores</h3>
    <ul class="jugadores-mando">${otros.map(([id, j]) => `<li><span>${esc(j.nombre)}</span>
      <md-text-button data-a="m-expulsar" data-v="${esc(id)}" aria-label="Expulsar a ${esc(j.nombre)}">Expulsar</md-text-button></li>`).join('')}</ul>`;
}

// p: el publico (o null); sala: la de escucharSala. Opciones: uid (no se expulsa a sí mismo), equipo (el
// suyo, no se ofrece jugar por él), jugandoPor (id del equipo por el que juega ahora, o null), abierto (el
// panel desplegado), enviando (candado cerrado: no se manda otra acción de partida) y jugarPor (false en la
// vista de elegir equipo, donde no se juega). En el opening, marcas: las partes marcadas en el móvil.
export function htmlPanelMando(p, sala, {
  uid = null, equipo = null, jugandoPor = null, abierto = true, enviando = false, jugarPor = true, marcas = [],
} = {}) {
  let cuerpo;
  // El opening no tiene equipos: ni "Pasar el turno" ni "Jugar por".
  if (sala.meta?.juego === 'opening') {
    cuerpo = htmlCuerpoMandoOpening(p, sala, { enviando, marcas });
  } else if (!p) {
    cuerpo = (sala.meta?.estado ?? 'espera') === 'espera' ? htmlEspera(sala, enviando) : '<p class="nota">Preparando la partida…</p>';
  } else if (p.fase === 'final') {
    cuerpo = '<p class="nota">La revancha o la vuelta a la sala de espera se eligen en la pantalla.</p>';
  } else {
    // R.pasarTurno solo vale mientras se coloca.
    cuerpo = `${htmlFase(p, enviando)}
      <div class="botones-mando"><md-outlined-button data-a="m-pasar" ${desactivado(enviando || p.fase !== 'colocar')}>Pasar el turno</md-outlined-button></div>
      ${jugarPor ? htmlJugarPor(p, equipo, jugandoPor, enviando) : ''}`;
  }
  return `<details class="panel-mando" ${abierto ? 'open' : ''}>
      <summary class="title-medium">Anfitrión</summary>
      <div class="cuerpo-mando">${cuerpo}${htmlJugadores(sala, uid)}</div>
    </details>`;
}

// Los botones del panel, por su data-a; cada uno recibe el dataset del botón y el publico que se ve, y
// devuelve la promesa del envío. enviar(tipo, datos) es enviarAccion, o el de la vista (con su candado).
export function accionesMando(c, enviar = (tipo, datos) => enviarAccion(c, tipo, datos)) {
  return {
    'm-empezar': () => enviar('empezar', {}),
    'm-revelar': () => enviar('revelar', {}),
    'm-acierto': (d) => enviar('siguiente', { acierto: d.v === '1' }),
    // R13: con el turno que se ve; si ya ha pasado, el anfitrión no pasa otro.
    'm-pasar': (_, p) => enviar('pasarTurno', { turno: R.numeroTurno(p) }),
    'm-expulsar': (d) => enviar('expulsar', { uid: d.v }),
    ...accionesMandoOpening(enviar),
  };
}

// El equipo por el que sigue jugando el mando: solo mientras está en la partida y no ha terminado.
export const equipoJugadoPor = (p, id) => (id && p && p.fase !== 'final' && p.equipos.some((e) => e.id === id) ? id : null);
