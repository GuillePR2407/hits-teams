// Pantalla de sala, partida de Adivina el opening: lo que mira todo el grupo. Suena el opening, se ve quién
// ha pulsado y quién responde, la solución y el marcador. Los jugadores pulsan y responden desde el móvil;
// aquí la pantalla (que es el anfitrión) puntúa lo que se dice en voz alta, corrige a mano lo que ha decidido
// la regla y pasa de canción. Nunca pulsa ni responde por nadie.
//
// El audio sale de g (anfitrion.g()), nunca de publico (P11: el nombre del fichero dice el anime). El vídeo
// de fondo al revelar, también.
import {
  FRAGMENTO_MS, PARTES, PUNTOS, TIEMPO_ESCRITA_MS, TIEMPO_HABLADA_MS, candidatos, ranking,
} from '../../juego-opening/reglas.js';
import { esc, crearAviso, enfocar } from '../../ui/html.js';
import { color } from '../../ui/linea.js';
import { crearReproductor, htmlDisco, pintarDisco } from '../../ui/reproductor.js';
import { NOMBRE_PARTE, htmlSolucion, textoResultado } from '../../ui/opening.js';
import { htmlCorregir } from '../movil/opening-estado.js';
import { datosDelBoton, recienPintado } from './partida.js';
import { crearDespues, htmlBotonesFinal } from './final.js';
import { crearVideoFondo, videoQueToca } from './video-fondo.js';

const NO_REVANCHA = {
  'sin-openings': 'No hay bastantes canciones con las opciones de esta sala.',
  'pocos-jugadores': 'Hace falta al menos un jugador en la sala.',
  otro: 'No se ha podido empezar la revancha.',
};
const SIN_AUDIO = 'No se pudo cargar el audio de este opening. Si pasa con todos, prueba la pantalla en Chrome, Edge o Firefox.';
const EN_JUEGO = ['sonando', 'pulsado', 'respondiendo'];
const DE_PARTIDA = new Set(['verRespuesta', 'puntuar', 'revelar', 'siguiente', 'corregir']);
// Quien ya no está en g.jugadores: expulsado (su respuesta y su bloqueo siguen en la ronda).
const SIN_NOMBRE = 'Un jugador que ha salido';

// Lo que cambia la partida y la vista ya ha pintado: las marcas locales se borran y R14 cuenta desde aquí.
export const claveVista = (g) => `${g.fase}|${g.numero}|${g.ronda?.respuestas.length ?? 0}`;

// Las marcas de las respuestas de la canción. Una corrección las cambia sin cambiar claveVista (ni la cuenta
// ni las marcas de Confirmar se reinician), pero la marca tocada ya lleva el valor contrario: el segundo
// toque de un doble clic la desharía. Por eso las de corregir cuentan también desde que cambian estas.
export const claveCorrecciones = (g) => `${g.numero}|${JSON.stringify(g.ronda?.respuestas.map((r) => r.marcas) ?? [])}`;

// Si un toque en la pantalla llega recién repintado lo que toca (vistoDesde: cuándo cambió claveVista;
// corregidoDesde: cuándo cambió claveCorrecciones) y no vale.
export function descartaPantalla(accion, { vistoDesde, corregidoDesde }, ahora) {
  if (accion === 'corregir') return recienPintado(Math.max(vistoDesde, corregidoDesde), ahora);
  return DE_PARTIDA.has(accion) && recienPintado(vistoDesde, ahora);
}

const nombreDe = (g, uid) => g.jugadores.find((j) => j.uid === uid)?.nombre ?? SIN_NOMBRE;
const indiceDe = (g, uid) => g.jugadores.findIndex((j) => j.uid === uid);
// El color de cada jugador (R11); quien ya no está (expulsado), uno neutro en vez del del jugador 0.
const NEUTRO = '--color:var(--md-sys-color-outline)';
const estiloDe = (g, uid) => {
  const i = indiceDe(g, uid);
  return i < 0 ? NEUTRO : color(i);
};
// Las partes que tiene este opening: sin intérprete no hay artista (P4).
const partesDe = (opening) => PARTES.filter((p) => candidatos(opening, p).length > 0);
const conCarta = (g) => `data-carta="${g.actual.id}"`;
// Un <audio> sin fichero: quitar src no basta para cortar la descarga, hace falta load().
function soltarAudio(audio) {
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
}

// Lo que envía "Confirmar": la carta, el turno y las marcas que tenía al pintarlo.
export function datosPuntuar(d) {
  const marcas = (d.marcas ?? '').split(',');
  return {
    ...datosDelBoton(d),
    cancion: marcas.includes('cancion'),
    artista: marcas.includes('artista'),
    anime: marcas.includes('anime'),
  };
}

// Lo que envía tocar una marca de las respuestas: la carta, la respuesta, la parte y el valor nuevo que tenía
// al pintarla.
export function datosCorregir(d) {
  return { ...datosDelBoton(d), respuesta: Number(d.respuesta), parte: d.parte, valor: d.valor === '1' };
}

// Por puntos, con el color de cada uno por su orden en g.jugadores (R11). Los bloqueados en esta canción,
// atenuados; quien responde, resaltado.
function htmlMarcador(g) {
  const { bloqueados = [], turno } = g.ronda;
  return `<ul class="marcador marcador-opening" aria-label="Marcador">${ranking(g).map((j) => {
    const clases = [bloqueados.includes(j.uid) && 'bloqueado', turno?.uid === j.uid && 'activo'].filter(Boolean).join(' ');
    return `<li class="${clases}" style="${estiloDe(g, j.uid)}"${turno?.uid === j.uid ? ' aria-current="true"' : ''}>
      <b>${esc(j.nombre)}</b><span class="datos">${j.puntos} ${j.puntos === 1 ? 'punto' : 'puntos'}</span></li>`;
  }).join('')}</ul>`;
}

// Las partes que quedan por acertar, sin decir cuáles son: marcadas las que ya ha acertado alguien.
function htmlPartes(g) {
  return `<ul class="partes" aria-label="Partes de la canción">${partesDe(g.actual).map((p) => {
    const hecha = !g.ronda.pendientes.includes(p);
    return `<li class="${hecha ? 'hecha' : ''}">${hecha ? '✓ ' : ''}${NOMBRE_PARTE[p]}${hecha ? '<span class="visualmente-oculto"> (acertada)</span>' : ''}</li>`;
  }).join('')}</ul>`;
}

// El mismo control tras repintar: por data-v o, en las marcas de corregir, por respuesta y parte.
export const mismoControl = (d, antes) => d.v === antes.v && d.respuesta === antes.respuesta && d.parte === antes.parte;

const textoCuenta = (ms) => `${Math.max(0, Math.ceil(ms / 1000))} s`;

const FRAGMENTO_S = FRAGMENTO_MS / 1000;
// Dónde empieza a sonar la canción, en segundos: inicio (en [0, 1), de g.actual) a lo largo de lo que deja
// sitio para un fragmento entero. 0 si no se sabe la duración o inicio no es un número.
export function puntoDeInicio(inicio, duracion) {
  if (!Number.isFinite(inicio) || !Number.isFinite(duracion) || duracion <= 0) return 0;
  return inicio * Math.max(0, duracion - FRAGMENTO_S);
}
// Dónde se corta: un fragmento después de donde empieza.
export const finDelFragmento = (inicio, duracion) => puntoDeInicio(inicio, duracion) + FRAGMENTO_S;
// Dónde empieza sin esperar a la duración: desde el principio (o una partida sin inicio), en 0; al azar, null
// (hay que saber la duración para saber dónde).
export const arranqueInmediato = (inicio) => (inicio > 0 ? null : 0);
// Cuánto se espera la duración (inicio al azar) antes de intentar sonar igualmente. iOS no carga nada sin un
// toque: así sale la capa "Toca para activar el sonido" y, con el toque, carga y salta al punto sorteado.
export const ESPERA_DURACION_MS = 1500;

function htmlResponder(g, { marcas, cuenta }) {
  const { turno, pendientes, respuestas, solucionVisible } = g.ronda;
  const nombre = esc(nombreDe(g, turno?.uid));
  const hablada = g.modo === 'hablada';
  const marcadas = marcas.filter((p) => pendientes.includes(p));
  return `<section class="responde">
      <h2 class="display-medium">Responde: ${nombre}</h2>
      <p class="cuenta display-small" data-cuenta>${textoCuenta(cuenta ?? (hablada ? TIEMPO_HABLADA_MS : TIEMPO_ESCRITA_MS))}</p>
      ${hablada ? `
        ${solucionVisible ? htmlSolucion(g.actual) : `<div class="acciones"><md-outlined-button data-a="verRespuesta" ${conCarta(g)}>Ver respuesta</md-outlined-button></div>`}
        <p class="title-large">¿Qué ha acertado?</p>
        <md-chip-set class="marcas">${pendientes.map((p) => `<md-filter-chip data-a="marca" data-v="${p}" label="${NOMBRE_PARTE[p]} +${PUNTOS[p]}" ${marcas.includes(p) ? 'selected' : ''}></md-filter-chip>`).join('')}</md-chip-set>
        <div class="acciones"><md-filled-button data-a="puntuar" ${conCarta(g)} data-turno="${respuestas.length}" data-marcas="${marcadas.join(',')}">Confirmar</md-filled-button></div>`
    : `<p class="headline-small">${nombre} está escribiendo…</p>`}
    </section>`;
}

// Las respuestas de la canción, con lo escrito y sus marcas, que se tocan para corregirlas. En revelada,
// aunque no haya ninguna; mientras suena, solo las que ya hay. Lo escrito en una parte acertada no se ve
// hasta revelada (P16): «Gurenge» ✓ en la tele daría la respuesta a quien rebota.
function htmlRespuestas(g) {
  if (!g.ronda.respuestas.length) return g.fase === 'revelada' ? '<p class="title-large">Nadie ha respondido.</p>' : '';
  return htmlCorregir(g, { accion: 'corregir', estilo: (uid) => estiloDe(g, uid), conTextoAcertado: g.fase === 'revelada' });
}

function htmlFinal(g, ocupado) {
  const lista = ranking(g);
  const ganadores = lista.filter((j) => j.puesto === 1 && j.puntos > 0).map((j) => esc(j.nombre));
  const titulo = ganadores.length === 1 ? `¡Gana ${ganadores[0]}!`
    : ganadores.length ? `¡Empate entre ${ganadores.slice(0, -1).join(', ')} y ${ganadores.at(-1)}!` : 'Nadie ha sumado puntos';
  return `<div class="final"><header><h1 class="display-large">${titulo}</h1></header>
    ${htmlBotonesFinal(ocupado, { cargando: 'Preparando los openings…' })}
    <ol class="ranking ranking-opening">${lista.map((j) => `<li style="${estiloDe(g, j.uid)}">
      <span class="puesto">${j.puesto}.</span><span class="punto"></span><b>${esc(j.nombre)}</b><span class="puntos">${j.puntos} ${j.puntos === 1 ? 'punto' : 'puntos'}</span></li>`).join('')}</ol></div>`;
}

// Qué se pinta en cada fase. marcas: las partes que ha marcado la pantalla (hablada); cuenta: los ms que
// le quedan a quien responde (si no, los de entrada); ocupado: 'revancha' | 'espera'.
export function htmlOpening(g, { codigo = '', ocupado = null, marcas = [], cuenta = null } = {}) {
  if (g.fase === 'final') return htmlFinal(g, ocupado);
  const { fase } = g;
  const saltar = EN_JUEGO.includes(fase) ? `<md-text-button data-a="revelar" ${conCarta(g)}>Saltar canción</md-text-button>` : '';
  const quien = Math.max(0, g.ronda.turno ? indiceDe(g, g.ronda.turno.uid) : 0);
  let cuerpo;
  if (fase === 'revelada') {
    cuerpo = `<section class="revelada-opening">${htmlDisco(quien)}${htmlSolucion(g.actual)}</section>
      ${htmlRespuestas(g)}
      <div class="acciones"><md-filled-button data-a="siguiente" ${conCarta(g)}>Siguiente</md-filled-button></div>`;
  } else {
    const titulo = { sonando: '¡Pulsa en tu móvil!', pulsado: '¡Han pulsado!' }[fase];
    // La solución de "Ver respuesta" sale solo en htmlResponder (hablada): tras un rebote ya no se ve (P14).
    cuerpo = `<section class="escucha">${htmlDisco(quien)}<div class="texto">
        ${titulo ? `<h2 class="display-medium">${titulo}</h2>` : ''}
        <div class="progreso"><i></i></div>
        ${htmlPartes(g)}
      </div></section>
      ${fase === 'respondiendo' ? htmlResponder(g, { marcas, cuenta }) : ''}
      ${htmlRespuestas(g)}
      <div class="acciones">${saltar}</div>`;
  }
  return `<p class="headline-small numero">Canción ${g.numero} de ${g.total}</p>
    ${htmlMarcador(g)}
    ${cuerpo}
    <div class="barra"><span>Adivina el opening</span>${codigo ? `<span>Sala <b class="codigo">${esc(codigo)}</b></span>` : ''}</div>`;
}

// Devuelve { pintar(g), avisar(texto), desmontar() }, como montarPartidaPantalla.
export function montarOpeningPantalla(contenedor, anfitrion, { codigo } = {}) {
  const app = document.createElement('main');
  app.className = 'pantalla-sala partida-pantalla opening-pantalla';
  contenedor.replaceChildren(app);
  const musica = crearReproductor(contenedor, { alError: () => avisar(SIN_AUDIO), conVolumen: true });
  // El siguiente opening, cargándose ya: así empieza sin esperar.
  const proxima = document.createElement('audio');
  proxima.preload = 'auto';
  contenedor.append(proxima);
  // Al revelar, el vídeo de fondo, al compás del audio.
  const video = crearVideoFondo(contenedor, musica.audio);
  const avisar = crearAviso(contenedor);

  let g = null;
  let montada = true;
  let ocupado = null; // 'revancha' | 'espera' mientras el anfitrión lo hace
  let marcas = []; // las partes marcadas aquí antes de "Confirmar"
  let visto = '';
  let vistoDesde = 0; // cuándo cambió lo que dice visto (R14 y la cuenta de la hablada)
  let corregido = ''; // claveCorrecciones de lo pintado
  let corregidoDesde = 0; // y cuándo cambió
  let tramo = 0; // cuántas veces ha cambiado visto: finTiempo se envía una vez por tramo
  let finEnviado = -1;
  let contadas = null; // { numero, n }: las respuestas ya avisadas
  let sonando = null; // `${numero}|${id}` del opening puesto en el <audio>
  let sonandoId = null; // y su id, que es la carta de finTiempo
  let fallado = null; // el id cuyo audio no ha cargado
  let inicioSonando = 0; // el inicio sorteado del opening puesto en el <audio>
  let arranque = null; // dónde empieza (s); al azar, null hasta que se sabe la duración: hasta entonces no suena
  let corte = null; // y dónde se acaba el fragmento (s)
  let espera = null; // el temporizador de ESPERA_DURACION_MS
  let esperaVencida = false; // ya ha pasado sin la duración: seguir (tras pulsar) suena aunque no se sepa
  let pausadoVisto = null;
  let precarga = null;

  const pintarAudio = () => pintarDisco(app, musica.audio);
  musica.alCambiar(pintarAudio);

  // Se acaba el fragmento (o el audio) del opening id: se revela, una vez por tramo y solo en sonando.
  function acabar(id) {
    if (!montada || !g || g.fase !== 'sonando' || id == null || id !== g.actual?.id || finEnviado === tramo) return;
    finEnviado = tramo;
    anfitrion.accionLocal('finTiempo', { carta: id });
  }
  // El fragmento cuenta desde donde ha empezado: sin arranque todavía, no se ha acabado.
  const cortado = () => corte !== null && musica.audio.currentTime >= corte;
  const pasado = () => musica.audio.ended || cortado() || fallado === sonandoId;
  musica.audio.addEventListener('timeupdate', () => { if (cortado()) acabar(sonandoId); });
  // Con la duración ya se sabe dónde empieza: se salta ahí y, si no está en pausa, suena. Solo una vez por
  // opening puesto: pausar y seguir (al pulsar) no vuelve a saltar. Al recargar, inicio sigue en g y vuelve
  // al mismo punto.
  musica.audio.addEventListener('loadedmetadata', () => {
    if (!montada || arranque !== null || !musica.audio.getAttribute('src')) return;
    arranque = puntoDeInicio(inicioSonando, musica.audio.duration);
    corte = finDelFragmento(inicioSonando, musica.audio.duration);
    musica.audio.currentTime = arranque;
    if (g?.reproduciendo?.pausado === false) musica.sonar();
  });
  musica.audio.addEventListener('ended', () => acabar(sonandoId));
  musica.audio.addEventListener('error', () => {
    if (!musica.audio.getAttribute('src')) return;
    fallado = sonandoId;
    avisar(SIN_AUDIO);
    acabar(sonandoId);
  });

  // Al azar, la duración no ha llegado a tiempo: se intenta sonar desde donde esté. Si el navegador lo
  // bloquea sale la capa; con el toque carga, y loadedmetadata salta al punto sorteado.
  function sinDuracion(clave) {
    espera = null;
    if (!montada || clave !== sonando || arranque !== null) return;
    esperaVencida = true;
    if (g?.reproduciendo?.pausado === false) musica.sonar();
  }

  // Cambia de opening solo cuando cambia, y suena o se pausa según g.reproduciendo.pausado (al pulsar).
  function ajustarAudio() {
    const clave = `${g.numero}|${g.actual?.id}`;
    if (clave !== sonando) {
      sonando = clave;
      sonandoId = g.actual?.id ?? null;
      fallado = null; // el mismo opening otra vez (revancha) se vuelve a intentar
      pausadoVisto = null;
      inicioSonando = g.actual?.inicio ?? 0;
      // Desde el principio no hace falta la duración: suena ya. Si se espera a loadedmetadata, en iOS no
      // llega nunca (no carga sin un toque) y ni siquiera sale la capa.
      arranque = arranqueInmediato(inicioSonando);
      corte = arranque === null ? null : FRAGMENTO_S;
      esperaVencida = false;
      clearTimeout(espera);
      espera = arranque === null && g.actual?.audio ? setTimeout(() => sinDuracion(clave), ESPERA_DURACION_MS) : null;
      musica.poner(g.actual?.audio);
    }
    const pausado = g.reproduciendo?.pausado !== false;
    if (pausado !== pausadoVisto) {
      pausadoVisto = pausado;
      if (pausado) musica.audio.pause();
      // Al azar, sin arranque suena loadedmetadata: así no se oye el principio ni un instante (salvo si ya
      // ha vencido la espera).
      else if (g.actual?.audio && (arranque !== null || esperaVencida)) musica.sonar();
    }
    // En final no hay siguiente: no se descarga uno que no va a sonar.
    const siguiente = g.fase === 'final' ? null : (g.mazo?.[0]?.audio ?? null);
    if (siguiente !== precarga) {
      precarga = siguiente;
      if (siguiente) proxima.src = siguiente;
      else soltarAudio(proxima);
    }
  }

  const restante = () => {
    if (g?.fase !== 'respondiendo') return 0;
    if (g.modo === 'escrita') return (g.ronda.turno?.limite ?? 0) - (anfitrion.ahora?.() ?? Date.now());
    return TIEMPO_HABLADA_MS - (performance.now() - vistoDesde);
  };
  const reloj = setInterval(() => {
    const el = app.querySelector('[data-cuenta]');
    if (!el) return;
    const texto = textoCuenta(restante());
    if (el.textContent !== texto) el.textContent = texto;
  }, 250);

  function pintar(nueva = anfitrion.g()) {
    if (!montada || !nueva) return;
    g = nueva;
    const clave = claveVista(g);
    if (clave !== visto) {
      visto = clave;
      vistoDesde = performance.now();
      tramo += 1;
      marcas = [];
    }
    const correcciones = claveCorrecciones(g);
    if (correcciones !== corregido) {
      corregido = correcciones;
      corregidoDesde = performance.now();
    }
    // Una respuesta nueva en esta canción (puntuada aquí, escrita en un móvil o vencida): se dice cómo ha ido.
    const n = g.ronda?.respuestas.length ?? 0;
    if (contadas?.numero === g.numero && n > contadas.n) {
      const r = g.ronda.respuestas[n - 1];
      avisar(textoResultado(r, nombreDe(g, r.uid)));
    }
    contadas = { numero: g.numero, n };
    // Al repintar se pierde el foco: se devuelve al mismo control para quien usa teclado.
    const antes = app.contains(document.activeElement) ? document.activeElement.closest('[data-a]')?.dataset : null;
    app.innerHTML = htmlOpening(g, { codigo, ocupado, marcas, cuenta: restante() });
    if (antes) enfocar([...app.querySelectorAll(`[data-a="${antes.a}"]`)].find((x) => !x.disabled && mismoControl(x.dataset, antes)));
    ajustarAudio();
    // Solo en revelada: al pasar a la siguiente o a final, se quita y se corta su descarga.
    video.mostrar(videoQueToca(g));
    pintarAudio();
    if (g.fase === 'sonando' && pasado()) acabar(sonandoId); // p. ej. vuelve a sonar tras una respuesta, ya al final
  }

  const despues = crearDespues({
    alOcupado: (que) => {
      ocupado = que;
      pintar();
    },
    avisar,
  });

  const acciones = {
    audio: () => musica.alternar(),
    marca: (d) => {
      marcas = marcas.includes(d.v) ? marcas.filter((p) => p !== d.v) : [...marcas, d.v];
      pintar();
    },
    // R12–R14: la carta (y el turno) que dice el botón tocado, no la de la partida al tocarlo.
    verRespuesta: (d) => anfitrion.accionLocal('verRespuesta', datosDelBoton(d)),
    puntuar: (d) => anfitrion.accionLocal('puntuar', datosPuntuar(d)),
    revelar: (d) => anfitrion.accionLocal('revelar', datosDelBoton(d)),
    siguiente: (d) => anfitrion.accionLocal('siguiente', datosDelBoton(d)),
    corregir: (d) => anfitrion.accionLocal('corregir', datosCorregir(d)),
    revancha: () => despues('revancha', anfitrion.revancha, {
      ...NO_REVANCHA, error: 'No se pudieron cargar los openings. Revisad la conexión y probad otra vez.',
    }),
    espera: () => despues('espera', anfitrion.volverAEspera, {
      otro: 'No se ha podido volver a la sala de espera.',
      error: 'No se ha podido volver a la sala de espera. Revisa la conexión.',
    }),
  };
  app.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-a]');
    if (!b || b.disabled || !acciones[b.dataset.a]) return;
    if (descartaPantalla(b.dataset.a, { vistoDesde, corregidoDesde }, performance.now())) return;
    acciones[b.dataset.a](b.dataset);
  });

  return {
    pintar,
    avisar,
    desmontar() {
      montada = false;
      clearInterval(reloj);
      clearTimeout(espera);
      musica.parar();
      video.soltar();
      // Pausar no corta la descarga: sin src y con load(), sí.
      soltarAudio(musica.audio);
      soltarAudio(proxima);
    },
  };
}
