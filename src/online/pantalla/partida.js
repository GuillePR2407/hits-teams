// Pantalla de sala, partida del juego del año: lo que mira todo el grupo (tele, portátil o la pestaña
// compartida en Discord con audio). Suena la canción, se ve la línea del equipo en turno con su hueco y
// los retos, y la revelación. Los equipos juegan desde el móvil; aquí solo están los botones del mando y,
// si el equipo en turno no tiene a nadie conectado, pasar su turno o jugar por él tocando aquí los huecos.
import * as R from '../../juego-anio/reglas.js';
import { esc, crearAviso, enfocar } from '../../ui/html.js';
import { color, htmlLinea, htmlMarcador, huecoTocable, nombreHueco } from '../../ui/linea.js';
import { crearReproductor, htmlDisco, htmlEscucha, pintarDisco } from '../../ui/reproductor.js';
import {
  cancionQueSuena, htmlGanador, htmlLineaRetos, htmlRanking, htmlRevelada, puedenRetar,
} from '../../ui/anio.js';
import { escucharSala } from '../repo.js';
import { equiposDesdeSala } from '../sala.js';
import { datosJugada, queHago } from '../movil/jugada.js';

const NO_REVANCHA = {
  'sin-canciones': 'No hay bastantes canciones con las opciones de esta sala.',
  otro: 'No se ha podido empezar la revancha.',
};

// Los huecos de la pantalla no se tocan: el hueco lo elige el equipo en su móvil.
const huecoQuieto = () => '<span class="hueco quieto" aria-hidden="true"></span>';
const desactivado = (si) => (si ? 'disabled' : '');

// R12/R13: pasar y saltar llevan en el botón el turno y la carta que había al pintarlo, y se envían esos:
// accionLocal aplica y repinta al momento, así que leerlos de la partida al tocar daría ya los nuevos.
const conTurno = (g) => `data-turno="${R.numeroTurno(g)}"`;
export function datosDelBoton(d) {
  const datos = {};
  if (d.turno != null) datos.turno = Number(d.turno);
  if (d.carta != null) datos.carta = Number(d.carta);
  return datos;
}

// El segundo toque de un doble clic cae ya en el botón repintado, que lleva el turno o la carta nuevos: un
// toque que cambia la partida y llega antes de MIRAR_MS desde que cambiaron no vale, nadie los ha visto aún.
export const MIRAR_MS = 600;
export const recienPintado = (desde, ahora) => ahora - desde < MIRAR_MS;
const DE_PARTIDA = new Set(['confirmar', 'saltar', 'comprar', 'pasar', 'revelar', 'siguiente']);

// El equipo en turno tiene que elegir el hueco y no tiene a nadie conectado (sala: la de escucharSala; sin
// ella todavía, no se avisa). En retos y revelada no tiene que hacer nada: la partida sigue sin él.
export function nadieConectado(g, sala) {
  if (!sala || g.fase !== 'colocar') return false;
  const { id } = R.activo(g);
  return !equiposDesdeSala(sala.equipos, sala.jugadores).some((e) => e.id === id && e.conectados > 0);
}

// Lo que se anuncia (lector de pantalla) cuando un equipo se queda sin nadie: el aviso se repinta con la
// partida, así que no es una región viva; esto va en una aparte y solo cambia si cambia el equipo ausente.
export const anuncioAusente = (g, ausente) => (ausente ? `Nadie de ${R.activo(g).nombre} está conectado` : '');

// La pantalla juega por el equipo en turno: los huecos se tocan aquí, como en su móvil.
function htmlJugarPor(g, elegido) {
  const e = R.activo(g);
  const q = queHago(g, e.id);
  const boton = elegido == null ? 'Elegid un hueco' : `Colocar: ${nombreHueco(e.linea, elegido).toLowerCase()}`;
  return `${htmlEscucha(g.turno, `Juegas por ${esc(e.nombre)}`, 'Toca aquí el hueco donde va esta canción.')}
    ${htmlLinea(e.linea, huecoTocable(e.linea, g.turno, elegido))}
    <div class="acciones">
      <md-filled-button data-a="confirmar" ${desactivado(elegido == null)}>${boton}</md-filled-button>
      <md-filled-tonal-button data-a="saltar" data-carta="${g.carta.id}" ${desactivado(!q.saltar)}>Otra canción (1 ficha)</md-filled-tonal-button>
      <md-outlined-button data-a="comprar" ${desactivado(!q.comprar)}>Comprar carta (${R.PRECIO_CARTA} fichas)</md-outlined-button>
      <md-text-button data-a="dejar">Dejar de jugar por ${esc(e.nombre)}</md-text-button>
      <md-text-button data-a="pasar" ${conTurno(g)}>Pasar el turno</md-text-button>
    </div>`;
}

function htmlColocar(g, { ausente, jugandoPor, elegido }) {
  if (jugandoPor) return htmlJugarPor(g, elegido);
  const e = R.activo(g);
  const nombre = esc(e.nombre);
  const nota = ausente ? 'Su móvil no está conectado.' : 'Elegid en el móvil dónde va esta canción.';
  return `${htmlEscucha(g.turno, `Turno de ${nombre}`, nota)}
    ${htmlLinea(e.linea, huecoQuieto)}
    ${ausente ? `<div class="panel aviso-ausente">
        <p class="title-large">Nadie de ${nombre} está conectado</p>
        <p class="nota">Podéis pasar su turno o jugar por ellos tocando los huecos en esta pantalla.</p>
        <div class="acciones">
          <md-filled-button data-a="pasar" ${conTurno(g)}>Pasar turno</md-filled-button>
          <md-outlined-button data-a="jugar-por">Jugar por ${nombre}</md-outlined-button>
        </div>
      </div>` : `<div class="acciones"><md-text-button data-a="pasar" ${conTurno(g)}>Pasar el turno</md-text-button></div>`}`;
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

// Qué se pinta en cada fase. ausente: el equipo en turno no tiene a nadie conectado (nadieConectado);
// jugandoPor: la pantalla juega por él, con el hueco elegido (o null).
export function htmlPartida(g, { codigo = '', ocupado = null, ausente = false, jugandoPor = false, elegido = null } = {}) {
  if (g.fase === 'final') return htmlFinal(g, ocupado);
  const cuerpo = {
    colocar: (x) => htmlColocar(x, { ausente, jugandoPor, elegido }),
    retos: htmlRetos,
    revelada: (x) => htmlRevelada(x, htmlDisco(x.turno)),
  }[g.fase](g);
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
  const anuncio = document.createElement('p');
  anuncio.className = 'visualmente-oculto';
  anuncio.setAttribute('role', 'status');
  contenedor.append(anuncio);
  let g = null;
  let ocupado = null; // 'revancha' | 'espera' mientras el anfitrión lo hace
  let sonando = null;
  let montada = true;
  let sala = null; // para saber quién está conectado
  let ausente = false;
  let por = null; // { id, turno }: la pantalla juega por ese equipo durante ese turno
  let elegido = null; // el hueco que ha tocado la pantalla jugando por él
  let visto = '';
  let vistoDesde = 0; // cuándo se pintó por primera vez lo que dice visto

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
    ausente = nadieConectado(g, sala);
    const texto = anuncioAusente(g, ausente);
    if (anuncio.textContent !== texto) anuncio.textContent = texto;
    // Jugar por un equipo dura su turno y mientras siga sin nadie: si vuelve alguien, juega desde su móvil.
    if (por && (!ausente || por.turno !== R.numeroTurno(g) || por.id !== R.activo(g).id)) por = null;
    const ahora = `${g.fase}|${R.numeroTurno(g)}|${g.carta?.id}`;
    if (ahora !== visto || !por) elegido = null;
    if (ahora !== visto) vistoDesde = performance.now();
    visto = ahora;
    // Al repintar se pierde el foco: se devuelve al mismo control para quien usa teclado.
    const antes = app.contains(document.activeElement) ? document.activeElement.closest('[data-a]')?.dataset : null;
    app.innerHTML = htmlPartida(g, { codigo, ocupado, ausente, jugandoPor: !!por, elegido });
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

  // Jugando por el equipo en turno: lo mismo que su móvil, con comoEquipo (la pantalla es mando).
  const jugarPor = (tipo, extra = {}) => por && anfitrion.accionLocal(tipo, datosJugada(tipo, g, { pos: elegido, jugandoPor: por.id, ...extra }));

  const acciones = {
    audio: () => musica.alternar(),
    'jugar-por': () => {
      por = { id: R.activo(g).id, turno: R.numeroTurno(g) };
      pintar();
    },
    dejar: () => {
      por = null;
      pintar();
    },
    hueco: (d) => {
      elegido = Number(d.v);
      pintar();
    },
    confirmar: () => elegido != null && jugarPor('confirmar'),
    saltar: (d) => jugarPor('saltar', datosDelBoton(d)),
    comprar: () => jugarPor('comprar'),
    // R13: con el turno que se ve, como el mando.
    pasar: (d) => anfitrion.accionLocal('pasarTurno', datosDelBoton(d)),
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
    if (DE_PARTIDA.has(b.dataset.a) && recienPintado(vistoDesde, performance.now())) return;
    acciones[b.dataset.a](b.dataset);
  });

  // Los cambios de conexión no cambian la partida: solo se repinta si cambia el aviso.
  const soltarSala = escucharSala(codigo, (nueva) => {
    sala = nueva;
    if (montada && g && nadieConectado(g, sala) !== ausente) pintar();
  }, (error) => console.error('La pantalla no puede seguir quién está conectado', error));

  return {
    pintar,
    avisar,
    desmontar() {
      montada = false;
      soltarSala();
      musica.parar();
    },
  };
}
