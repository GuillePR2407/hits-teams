// Móvil, partida del juego del año: el mando de cada jugador, para usar con una mano. La música suena solo
// en la pantalla de sala; aquí se elige el hueco, se reta, se salta o se compra. Lo que se puede hacer en
// cada momento lo decide jugada.js; aquí solo se pinta y se envía.
import * as R from '../../juego-anio/reglas.js';
import { esc, url, crearAviso, enfocar } from '../../ui/html.js';
import { color, decada, htmlFichas, htmlLinea, huecoTocable, nombreHueco } from '../../ui/linea.js';
import { htmlGanador, htmlLineaRetos, htmlRanking, veredicto } from '../../ui/anio.js';
import { enviarAccion, escucharSala } from '../repo.js';
import { esMando } from '../sala.js';
import { crearCandado, datosJugada, queHago } from './jugada.js';
import { accionesMando, equipoJugadoPor, htmlPanelMando } from './mando.js';

const huecoQuieto = () => '<span class="hueco quieto" aria-hidden="true"></span>';

const desactivado = (si) => (si ? 'disabled' : '');

// Mi equipo, siempre arriba: color, nombre, cartas y fichas. Marcado mientras es su turno.
function htmlMiEquipo(p, q) {
  if (q.mio < 0) return '';
  const e = p.equipos[q.mio];
  const enTurno = q.mio === p.turno && p.fase !== 'final';
  return `<header class="mi-equipo ${enTurno ? 'activo' : ''}" style="${color(q.mio)}">
      <span class="punto" aria-hidden="true"></span><b>${esc(e.nombre)}</b>
      <span class="datos"><span role="img" aria-label="${e.linea.length} de ${p.meta} cartas">${e.linea.length}/${p.meta}</span>${htmlFichas(e.fichas)}</span>
    </header>`;
}

const htmlTitulo = (titulo, nota) => `<section class="estado-turno">
    <h1 class="headline-medium" tabindex="-1">${titulo}</h1>${nota ? `<p class="nota">${nota}</p>` : ''}</section>`;

const htmlMiLinea = (p, q) => (q.mio < 0 ? '' : `<h2 class="title-medium linea-de">Vuestra línea</h2>${htmlLinea(p.equipos[q.mio].linea)}`);

function htmlColocar(p, q, { elegido, enviando }) {
  const { linea } = p.equipos[q.mio];
  const boton = elegido == null ? 'Elegid un hueco' : `Colocar: ${nombreHueco(linea, elegido).toLowerCase()}`;
  return `${htmlTitulo('Vuestro turno', 'Escuchad la canción en la pantalla y tocad el hueco donde encaja su año.')}
    ${htmlLinea(linea, huecoTocable(linea, q.mio, elegido))}
    <div class="acciones">
      <md-filled-button data-a="confirmar" ${desactivado(elegido == null || enviando)}>${boton}</md-filled-button>
      <div class="secundarias">
        <md-filled-tonal-button data-a="saltar" ${desactivado(!q.saltar || enviando)}>Otra canción (1 ficha)</md-filled-tonal-button>
        <md-outlined-button data-a="comprar" ${desactivado(!q.comprar || enviando)}>Comprar carta (${R.PRECIO_CARTA} fichas)</md-outlined-button>
      </div>
    </div>`;
}

function htmlRetar(p, q, { elegido, enviando }) {
  const e = R.activo(p);
  const libre = (i) => (q.huecos.includes(i) ? huecoTocable(e.linea, q.mio, elegido)(i) : huecoQuieto());
  return `${htmlTitulo(`¿Retáis a ${esc(e.nombre)}?`, 'Si creéis que se equivoca, tocad otro hueco. Si falla y acertáis, la carta es vuestra.')}
    ${htmlLineaRetos(p, libre)}
    ${htmlMiLinea(p, q)}
    <div class="acciones">
      <md-filled-button data-a="retar" ${desactivado(elegido == null || enviando)}>${elegido == null ? 'Elegid otro hueco' : 'Retar (1 ficha)'}</md-filled-button>
    </div>`;
}

// Sin equipo en la partida. Quien no tiene equipo, o lo tiene rechazado, elige otro en la vista de la sala de
// espera (vistaJugador); aquí llegan el mando, que la lleva aunque no juegue, y el equipo que aún no ha entrado.
function notaSinEquipo(q) {
  if (q.rechazado) return 'Tu equipo no cabe en esta partida: no quedan canciones para uno más. Podréis jugar la siguiente.';
  if (q.conEquipo) return 'Tu equipo entrará en la partida en cuanto la pantalla lo sume.';
  return 'No tienes equipo en esta partida. Mira la pantalla para seguirla.';
}

// El mando sin equipo en la partida (o con uno que no cabe) puede ir a elegir uno; el panel sigue abajo.
const htmlElegirEquipo = (q, mando) => (mando && (!q.conEquipo || q.rechazado)
  ? '<div class="acciones"><md-outlined-button data-a="elegir-equipo">Unirme a un equipo</md-outlined-button></div>' : '');

function htmlEsperar(p, q, mando) {
  const e = R.activo(p);
  const nombre = esc(e.nombre);
  if (q.mio < 0) {
    return `${htmlTitulo(`Turno de ${nombre}`, notaSinEquipo(q))}${htmlElegirEquipo(q, mando)}`;
  }
  const mia = p.equipos[q.mio];
  if (p.fase === 'colocar') {
    return `${htmlTitulo(`Turno de ${nombre}`, 'Están eligiendo dónde va la canción.')}${htmlMiLinea(p, q)}`;
  }
  // retos
  if (q.mio === p.turno) {
    const titulo = p.retos.length ? 'Os han retado' : '¿Os retan?';
    return `${htmlTitulo(titulo, 'Los demás pueden retar. Decid ahora en voz alta el título y el artista si los sabéis.')}
      ${htmlLineaRetos(p, huecoQuieto)}`;
  }
  const porque = mia.fichas < 1 ? 'Sin fichas no podéis retar.'
    : p.retos.some((r) => r.equipo === q.mio) ? 'Ya habéis retado. Ahora, a esperar el año.'
      : 'No quedan huecos para retar.';
  return `${htmlTitulo(`Turno de ${nombre}`, porque)}
    ${htmlLineaRetos(p, huecoQuieto)}
    ${htmlMiLinea(p, q)}`;
}

// Con el mando, el acierto de título y artista se marca en su panel, más abajo.
function htmlRevelada(p, q, mando) {
  const c = p.carta;
  const mia = q.mio >= 0 ? p.equipos[q.mio] : null;
  const portada = url(c.portada);
  return `<section class="revelada">
      <div class="etiqueta" style="${decada(c.year)}">${portada ? `<img src="${portada}" alt="">` : ''}
        <span class="grande display-large">${c.year}</span></div>
      <p class="tema title-large">${esc(c.title)}<br><span class="artista">${esc(c.artist)}</span></p>
    </section>
    ${htmlTitulo(esc(veredicto(p)), mando
    ? `Márcalo abajo, en Anfitrión: ¿${esc(R.activo(p).nombre)} dijo bien el título y el artista?`
    : `En la pantalla se marca si ${esc(R.activo(p).nombre)} dijo bien el título y el artista.`)}
    ${mia ? `<h2 class="title-medium linea-de">Vuestra línea</h2>${htmlLinea(mia.linea, null, mia.linea.find((x) => x.id === c.id))}`
      : `<p class="nota">${notaSinEquipo(q)}</p>${htmlElegirEquipo(q, mando)}`}`;
}

const htmlFinal = (p) => `<section class="final">${htmlGanador(p)}
    <p class="nota">La revancha o la vuelta a la sala de espera se eligen en la pantalla.</p></section>
    ${htmlRanking(p)}`;

// El HTML de la vista. estado: { elegido (hueco de este móvil o null), enviando (candado cerrado), mando
// (este móvil lleva el panel del anfitrión) }.
export function htmlPartidaMovil(p, q, estado = {}) {
  const { elegido = null, enviando = false, mando = false } = estado;
  const cuerpo = {
    // Sin publico: la partida está empezando o volviendo a la sala de espera.
    cargando: () => htmlTitulo('Mira la pantalla de la sala'),
    colocar: () => htmlColocar(p, q, { elegido, enviando }),
    retar: () => htmlRetar(p, q, { elegido, enviando }),
    esperar: () => htmlEsperar(p, q, mando),
    revelada: () => htmlRevelada(p, q, mando),
    final: () => htmlFinal(p),
  }[q.vista]();
  return `${q.vista === 'cargando' ? '' : htmlMiEquipo(p, q)}${cuerpo}`;
}

// El momento de la partida: si cambia, el hueco elegido ya no vale.
const momento = (p, q) => (p ? `${q.vista}|${p.ronda}|${p.turno}|${p.carta?.id}|${q.mio}` : '');

// Devuelve la función que desmonta la vista.
// alElegirEquipo(): el mando sin equipo pide ir a elegir uno.
export function montarPartidaMovil(contenedor, c, uid, { alFallar, alElegirEquipo } = {}) {
  let montada = true;
  let p = null;
  let sala = null;
  let equipoId = null;
  let elegido = null;
  let visto = '';
  let q = queHago(null, null);
  let mando = false; // este móvil lleva el mando de anfitrión: se pinta su panel
  let jugandoPor = null; // con el mando, el equipo por el que se juega (null: el mío)
  let abierto = true; // el panel del mando, desplegado

  const app = document.createElement('main');
  app.className = 'pantalla-movil partida-movil';
  contenedor.replaceChildren(app);
  const avisar = crearAviso(contenedor);
  const candado = crearCandado({
    alCaducar: () => {
      if (!montada) return;
      avisar('No ha llegado respuesta de la pantalla. Comprueba la conexión y que la pantalla sigue abierta.');
      pintar();
    },
  });

  function pintar() {
    if (!montada) return;
    jugandoPor = mando ? equipoJugadoPor(p, jugandoPor) : null;
    q = queHago(p, jugandoPor ?? equipoId);
    const ahora = momento(p, q);
    if (ahora !== visto) elegido = null;
    visto = ahora;
    if (!q.huecos.includes(elegido)) elegido = null;
    // Al repintar se pierde el foco: se devuelve al mismo control o, si ya no está o se ha desactivado
    // (al enviar), al título de la vista, para que no caiga al principio de la página.
    const habia = app.contains(document.activeElement);
    const antes = habia ? document.activeElement.closest('[data-a]')?.dataset : null;
    const enviando = candado.cerrado();
    app.innerHTML = htmlPartidaMovil(p, q, { elegido, enviando, mando })
      + (mando ? htmlPanelMando(p, sala, { uid, equipo: equipoId, jugandoPor, abierto, enviando }) : '');
    if (!habia) return;
    const mismo = antes && [...app.querySelectorAll(`[data-a="${antes.a}"]`)].find((x) => x.dataset.v === antes.v);
    enfocar(mismo && !mismo.disabled ? mismo : app.querySelector('h1[tabindex]'));
  }

  // Una jugada cada vez: hasta que llegue un publico nuevo (o pasen unos segundos) no se envía otra.
  function enviar(tipo, datos) {
    if (candado.cerrado()) return;
    candado.cerrar(p);
    pintar();
    enviarAccion(c, tipo, datos).catch((error) => {
      console.error(`No se ha podido enviar: ${tipo}`, error);
      if (!montada) return;
      candado.abrir();
      avisar('No se ha podido enviar. Comprueba la conexión y vuelve a intentarlo.');
      pintar();
    });
  }

  const jugar = (tipo) => enviar(tipo, datosJugada(tipo, p, { pos: elegido, jugandoPor }));

  // Expulsar no cambia la partida (no llega publico nuevo): va sin candado.
  function expulsar(d) {
    enviarAccion(c, 'expulsar', { uid: d.v }).catch((error) => {
      console.error('No se ha podido enviar: expulsar', error);
      if (montada) avisar('No se ha podido enviar. Comprueba la conexión y vuelve a intentarlo.');
    });
  }

  const acciones = {
    hueco: (d) => { elegido = Number(d.v); pintar(); },
    confirmar: () => elegido != null && jugar('confirmar'),
    retar: () => elegido != null && jugar('retar'),
    saltar: () => q.saltar && jugar('saltar'),
    comprar: () => q.comprar && jugar('comprar'),
    // El mando: lo que haría la pantalla, con el mismo candado que las jugadas.
    ...accionesMando(c, enviar),
    'm-expulsar': expulsar,
    'm-jugar-por': (d) => { jugandoPor = d.v || null; pintar(); },
    'elegir-equipo': () => alElegirEquipo?.(),
  };
  app.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-a]');
    if (!b || b.disabled || !acciones[b.dataset.a]) return;
    acciones[b.dataset.a](b.dataset, p);
  });
  // Plegar el panel no repinta; el siguiente repintado lo deja igual. toggle no burbujea: en captura.
  app.addEventListener('toggle', (ev) => {
    if (ev.target.classList?.contains('panel-mando')) abierto = ev.target.open;
  }, true);

  // Con el mando, también se repinta si cambian los jugadores (la lista para expulsar).
  const jugadores = (s) => JSON.stringify(Object.entries(s?.jugadores ?? {}).map(([id, j]) => [id, j?.nombre]));

  pintar();
  const soltar = escucharSala(c, (nueva) => {
    if (!montada) return;
    const equipo = nueva.jugadores?.[uid]?.equipo ?? null;
    const conMando = esMando(nueva.meta, uid);
    // La sala avisa también cuando cambia quién está conectado: sin cambios en lo mío, no se repinta.
    const igual = nueva.publico === p && equipo === equipoId && conMando === mando
      && (!mando || jugadores(nueva) === jugadores(sala));
    sala = nueva;
    if (igual) return;
    candado.llega(nueva.publico);
    p = nueva.publico;
    equipoId = equipo;
    mando = conMando;
    pintar();
  }, (error) => { if (montada) alFallar?.(error); });

  return () => {
    montada = false;
    candado.soltar();
    soltar();
  };
}
