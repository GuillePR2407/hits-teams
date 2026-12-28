// Pantalla de sala, partida del juego del año: lo que mira todo el grupo (tele, portátil o la pestaña
// compartida en Discord con audio). Suena la canción, se ve la línea del equipo en turno con su hueco y
// los retos, y la revelación. Los equipos juegan desde el móvil; aquí solo están los botones del mando.
import * as R from '../../juego-anio/reglas.js';
import { esc, crearAviso, enfocar } from '../../ui/html.js';
import { color, htmlLinea, htmlMarcador } from '../../ui/linea.js';
import { crearReproductor, htmlDisco, htmlEscucha, pintarDisco } from '../../ui/reproductor.js';
import {
  cancionQueSuena, htmlGanador, htmlLineaRetos, htmlRanking, htmlRevelada, puedenRetar,
} from '../../ui/anio.js';

const NO_REVANCHA = {
  'sin-canciones': 'No hay bastantes canciones con las opciones de esta sala.',
  otro: 'No se ha podido empezar la revancha.',
};

// Los huecos de la pantalla no se tocan: el hueco lo elige el equipo en su móvil.
const huecoQuieto = () => '<span class="hueco quieto" aria-hidden="true"></span>';

function htmlColocar(g) {
  const e = R.activo(g);
  return `${htmlEscucha(g.turno, `Turno de ${esc(e.nombre)}`, 'Elegid en el móvil dónde va esta canción.')}
    ${htmlLinea(e.linea, huecoQuieto)}
    <div class="acciones"><md-text-button data-a="pasar">Pasar el turno</md-text-button></div>`;
}

function htmlRetos(g) {
  const e = R.activo(g);
  const pueden = puedenRetar(g);
  const retadores = pueden.map((i) => `<li style="${color(i)}"><span class="punto"></span>${esc(g.equipos[i].nombre)}</li>`).join('');
  return `${htmlEscucha(g.turno, `¿Alguien reta a ${esc(e.nombre)}?`, `${esc(e.nombre)}: decid ahora título y artista si los sabéis.`)}
    ${htmlLineaRetos(g, huecoQuieto)}
    <div class="panel">
      ${pueden.length ? `<p class="title-large">Retar cuesta 1 ficha. Se reta desde el móvil:</p><ul class="retadores">${retadores}</ul>` : '<p class="title-large">No quedan más retos posibles.</p>'}
      <div class="acciones"><md-filled-button data-a="revelar">Revelar el año</md-filled-button></div>
    </div>`;
}

function htmlFinal(g, ocupado) {
  const cargando = ocupado === 'revancha';
  return `<div class="final"><header>${htmlGanador(g)}</header>
    <div class="acciones">
      <md-filled-button data-a="revancha" ${ocupado ? 'disabled' : ''}>${cargando ? 'Cargando canciones…' : 'Jugar la revancha'}</md-filled-button>
      <md-outlined-button data-a="espera" ${ocupado ? 'disabled' : ''}>Volver a la sala de espera</md-outlined-button>
    </div>
    ${htmlRanking(g)}</div>`;
}

// Qué se pinta en cada fase.
export function htmlPartida(g, { codigo = '', ocupado = null } = {}) {
  if (g.fase === 'final') return htmlFinal(g, ocupado);
  const cuerpo = { colocar: htmlColocar, retos: htmlRetos, revelada: (x) => htmlRevelada(x, htmlDisco(x.turno)) }[g.fase](g);
  return `${htmlMarcador(g)}
    ${cuerpo}
    <div class="barra"><span>Ronda ${g.ronda}</span>${codigo ? `<span>Sala <b class="codigo">${esc(codigo)}</b></span>` : ''}</div>`;
}

// Devuelve { pintar(g), avisar(texto), desmontar() }. pintar se llama en cada alCambiar del anfitrión.
export function montarPartidaPantalla(contenedor, anfitrion, { codigo } = {}) {
  const app = document.createElement('main');
  app.className = 'pantalla-sala partida-pantalla';
  contenedor.replaceChildren(app);
  const musica = crearReproductor(contenedor, {
    alError: () => avisar('No se pudo reproducir la canción. Revisa la conexión y tocad el disco.'),
  });
  const avisar = crearAviso(contenedor);
  let g = null;
  let ocupado = null; // 'revancha' | 'espera' mientras el anfitrión lo hace
  let sonando = null;
  let montada = true;

  const pintarAudio = () => pintarDisco(app, musica.audio);
  musica.alCambiar(pintarAudio);

  // Cambia de canción solo cuando cambia la carta, y suena sola: aquí nadie toca la pantalla.
  function ajustarAudio() {
    const pista = cancionQueSuena(g);
    if (pista === sonando) return;
    sonando = pista;
    musica.poner(pista);
    if (pista) musica.sonar();
  }

  function pintar(nueva = anfitrion.g()) {
    if (!montada || !nueva) return;
    g = nueva;
    // Al repintar se pierde el foco: se devuelve al mismo control para quien usa teclado.
    const antes = app.contains(document.activeElement) ? document.activeElement.closest('[data-a]')?.dataset : null;
    app.innerHTML = htmlPartida(g, { codigo, ocupado });
    if (antes) enfocar([...app.querySelectorAll(`[data-a="${antes.a}"]`)].find((x) => x.dataset.v === antes.v));
    ajustarAudio();
    pintarAudio();
  }

  async function despues(que, hacer, fallo) {
    ocupado = que;
    pintar();
    try {
      const { ok, motivo } = await hacer();
      if (!ok && motivo !== 'parada' && motivo !== 'otra-pestana') avisar(fallo[motivo] ?? fallo.otro);
    } catch (error) {
      console.error(`No se ha podido: ${que}`, error);
      avisar(fallo.error);
    } finally {
      ocupado = null;
      pintar();
    }
  }

  const acciones = {
    audio: () => musica.alternar(),
    // R13: con el turno que se ve, como el mando.
    pasar: () => anfitrion.accionLocal('pasarTurno', { turno: R.numeroTurno(g) }),
    revelar: () => anfitrion.accionLocal('revelar'),
    siguiente: (d) => anfitrion.accionLocal('siguiente', { acierto: d.v === '1' }),
    revancha: () => despues('revancha', anfitrion.revancha, {
      ...NO_REVANCHA, error: 'No se pudieron cargar las canciones. Revisad la conexión y probad otra vez.',
    }),
    espera: () => despues('espera', anfitrion.volverAEspera, {
      otro: 'No se ha podido volver a la sala de espera.',
      error: 'No se ha podido volver a la sala de espera. Revisa la conexión.',
    }),
  };
  app.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-a]');
    if (!b || b.disabled || !acciones[b.dataset.a]) return;
    acciones[b.dataset.a](b.dataset);
  });

  return {
    pintar,
    avisar,
    desmontar() {
      montada = false;
      musica.parar();
    },
  };
}
