import * as R from '../juego-anio/reglas.js';
import { CANCIONES } from '../juego-anio/canciones.js';
import { esc, url, crearAviso, enviarConEnter, enfocar } from '../ui/html.js';
import { intentarReproducir } from '../ui/audio.js';
import { color, decada, htmlLinea, htmlMarcador, nombreHueco } from '../ui/linea.js';
import { ir } from '../router.js';
import './aqui.css';

// "Jugar aquí": un solo dispositivo que todos miran (portátil, tele o un móvil que se pasa).
// Devuelve la función que la desmonta (para el audio al salir de la vista).
export function montarAqui(contenedor) {
  const app = document.createElement('main');
  app.className = 'pantalla-sala aqui';
  const audio = document.createElement('audio');
  audio.preload = 'auto';
  // Si el navegador bloquea el sonido, una capa a pantalla completa pide un toque.
  const capa = document.createElement('button');
  capa.className = 'activar-sonido';
  capa.hidden = true;
  capa.innerHTML = '<span class="headline-large">Toca para activar el sonido</span>';
  contenedor.replaceChildren(app, audio, capa);
  const avisar = crearAviso(contenedor);

  const GUARDADO = 'hits-por-equipos';
  const MIN_EQUIPOS = 2;
  const MAX_EQUIPOS = 6;

  let config = { nombres: ['Equipo 1', 'Equipo 2'], meta: 10, musica: 'todo', epoca: '0' };
  let g = null;          // partida
  let elegido = null;    // hueco elegido sin confirmar
  let retador = null;    // equipo que está eligiendo hueco para retar
  let cargando = false;

  /* ---------- utilidades ---------- */
  function guardar() {
    try {
      localStorage.setItem(GUARDADO, JSON.stringify({ config, g }));
    } catch { /* sin almacenamiento se puede jugar igual */ }
  }
  function leer() {
    try { return JSON.parse(localStorage.getItem(GUARDADO)) || {}; } catch { return {}; }
  }

  /* ---------- música ---------- */
  // JSONP: así se evita el bloqueo CORS de la API de iTunes.
  function pedirLote(ids) {
    return new Promise((ok, mal) => {
      const nombre = `cb${Date.now()}${Math.floor(Math.random() * 1e6)}`;
      const s = document.createElement('script');
      const fin = (f, v) => { clearTimeout(t); window[nombre] = () => {}; s.remove(); f(v); };
      const t = setTimeout(() => fin(mal, new Error('tiempo agotado')), 15000);
      window[nombre] = d => fin(ok, d.results || []);
      s.onerror = () => fin(mal, new Error('sin conexión'));
      s.src = `https://itunes.apple.com/lookup?id=${ids.join(',')}&country=ES&callback=${nombre}`;
      document.head.append(s);
    });
  }
  async function cargarCanciones(lista) {
    const lotes = [];
    for (let i = 0; i < lista.length; i += 100) lotes.push(lista.slice(i, i + 100).map(c => c.id));
    const datos = new Map((await Promise.all(lotes.map(pedirLote))).flat().map(r => [r.trackId, r]));
    return lista.filter(c => datos.get(c.id)?.previewUrl).map(c => {
      const r = datos.get(c.id);
      return {
        id: c.id, year: c.year, title: c.title, artist: c.artist, audio: r.previewUrl,
        portada: (r.artworkUrl100 || '').replace('100x100', '400x400'), enlace: r.trackViewUrl,
      };
    });
  }
  function prepararAudio() {
    audio.pause();
    if (g?.carta) audio.src = g.carta.audio;
    else audio.removeAttribute('src');
  }
  const sonar = () => intentarReproducir(audio,
    () => { capa.hidden = false; },
    () => avisar('No se pudo reproducir. Revisa la conexión y vuelve a intentarlo.'));
  function alternarAudio() {
    if (!audio.paused) return audio.pause();
    sonar();
  }
  capa.addEventListener('click', () => { capa.hidden = true; sonar(); });
  function pintarAudio() {
    const d = app.querySelector('.disco');
    if (!d) return;
    const suena = !audio.paused;
    d.classList.toggle('suena', suena);
    d.setAttribute('aria-label', suena ? 'Pausar canción' : 'Reproducir canción');
    d.querySelector('path').setAttribute('d', suena ? 'M5 3h5v18H5zM14 3h5v18h-5z' : 'M6 3l15 9-15 9z');
    const p = app.querySelector('.progreso i');
    if (p) p.style.width = `${audio.duration ? (audio.currentTime / audio.duration) * 100 : 0}%`;
  }
  ['play', 'pause', 'ended', 'timeupdate', 'emptied'].forEach(ev => audio.addEventListener(ev, pintarAudio));

  /* ---------- trozos de pantalla ---------- */
  const htmlDisco = () => `<button class="disco" data-a="audio" style="${color(g.turno)}"><span><svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg></span></button>`;
  const htmlEscucha = (titulo, nota) => `<section class="escucha">${htmlDisco()}<div class="texto">
      <h2 class="headline-large">${titulo}</h2>
      <div class="progreso"><i></i></div>
      <p class="nota">${nota}</p></div></section>`;

  /* ---------- pantallas ---------- */
  function pantallaInicio() {
    const n = config.nombres.length;
    const op = (v, actual, t) => `<md-select-option value="${v}" ${String(v) === String(actual) ? 'selected' : ''}><div slot="headline">${t}</div></md-select-option>`;
    app.innerHTML = `<div class="config">
      <md-text-button class="volver" data-a="volver">Volver al inicio</md-text-button>
      <header><h1 class="display-large">¿De qué año es?</h1>
      <p class="entrada title-large">Escuchad la canción y colocadla en vuestra línea de tiempo. Gana el primer equipo que complete la suya.</p></header>
      ${g ? '<div class="acciones"><md-filled-button data-a="continuar">Continuar la partida guardada</md-filled-button></div>' : ''}
      <form>
        <h2 class="headline-medium">Equipos</h2>
        <div class="filas">${config.nombres.map((x, i) => `<div class="fila" style="${color(i)}"><span class="punto"></span>
          <md-outlined-text-field data-i="${i}" value="${esc(x)}" maxlength="24" aria-label="Nombre del equipo ${i + 1}" autocomplete="off"></md-outlined-text-field>
          ${n > MIN_EQUIPOS ? `<md-text-button type="button" data-a="quitar" data-i="${i}" aria-label="Quitar ${esc(x)}">Quitar</md-text-button>` : ''}</div>`).join('')}</div>
        ${n < MAX_EQUIPOS ? '<md-outlined-button type="button" data-a="anadir">Añadir equipo</md-outlined-button>' : ''}
        <div class="opciones">
          <md-outlined-select name="musica" label="Música">${op('todo', config.musica, 'Todo mezclado')}${op('int', config.musica, 'Internacional')}${op('es', config.musica, 'En español y latina')}</md-outlined-select>
          <md-outlined-select name="epoca" label="Época">${op(0, config.epoca, 'Todas')}${op(1980, config.epoca, 'Desde los 80')}${op(2000, config.epoca, 'Desde el 2000')}</md-outlined-select>
          <md-outlined-select name="meta" label="Cartas para ganar">${op(5, config.meta, '5, partida corta')}${op(7, config.meta, '7')}${op(10, config.meta, '10, partida normal')}</md-outlined-select>
        </div>
        <md-filled-button type="submit" class="empezar" ${cargando ? 'disabled' : ''}>${cargando ? 'Cargando canciones…' : 'Empezar partida'}</md-filled-button>
      </form>
      <details><summary class="title-medium">Cómo se juega</summary><ul>
        <li><strong>En vuestro turno</strong>, escuchad la canción y elegid el hueco de la línea donde encaja su año. Si acertáis, os quedáis la carta.</li>
        <li><strong>Decid título y artista</strong> en voz alta antes de revelar. Si acertáis los dos, ganáis una ficha (máximo ${R.MAX_FICHAS}).</li>
        <li><strong>Retar cuesta una ficha.</strong> Si creéis que el otro equipo se equivoca, elegid otro hueco. Si falla y vosotros acertáis, la carta es vuestra.</li>
        <li><strong>Más usos de las fichas:</strong> con 1 cambiáis de canción y con ${R.PRECIO_CARTA} compráis una carta que se coloca sola.</li>
        <li>Si dos canciones son del mismo año, vale cualquiera de los dos lados.</li>
      </ul></details></div>`;
  }

  function pantallaColocar() {
    const e = R.activo(g);
    const hueco = i => `<button class="hueco ${i === elegido ? 'elegido' : ''}" style="${color(g.turno)}" data-a="hueco" data-i="${i}" aria-pressed="${i === elegido}" aria-label="${nombreHueco(e.linea, i)}">${i === elegido ? '?' : '+'}</button>`;
    app.innerHTML = `${htmlMarcador(g)}
      ${htmlEscucha(`Turno de ${esc(e.nombre)}`, 'Tocad el disco para escuchar.')}
      <h2 class="headline-medium">¿Dónde va esta canción?</h2>
      ${htmlLinea(e.linea, hueco)}
      <div class="acciones"><md-filled-button data-a="confirmar" ${elegido == null ? 'disabled' : ''}>${elegido == null ? 'Elegid un hueco' : `Colocar: ${nombreHueco(e.linea, elegido).toLowerCase()}`}</md-filled-button>
        <md-outlined-button data-a="saltar" ${e.fichas < 1 ? 'disabled' : ''}>Otra canción (1 ficha)</md-outlined-button>
        <md-outlined-button data-a="comprar" ${e.fichas < R.PRECIO_CARTA ? 'disabled' : ''}>Comprar carta (${R.PRECIO_CARTA} fichas)</md-outlined-button></div>
      ${htmlBarra()}`;
  }

  function pantallaRetos() {
    const e = R.activo(g);
    const hueco = i => {
      if (i === g.pos) return `<button class="hueco elegido reto" style="${color(g.turno)}" disabled aria-label="${nombreHueco(e.linea, i)}, elegido por ${esc(e.nombre)}">${esc(e.nombre)}</button>`;
      const r = g.retos.find(x => x.pos === i);
      if (r) return `<button class="hueco elegido reto" style="${color(r.equipo)}" disabled aria-label="${nombreHueco(e.linea, i)}, reto de ${esc(g.equipos[r.equipo].nombre)}">${esc(g.equipos[r.equipo].nombre)}</button>`;
      return `<button class="hueco" data-a="hueco-reto" data-i="${i}" ${retador == null ? 'disabled' : ''} aria-label="${nombreHueco(e.linea, i)}">+</button>`;
    };
    const pueden = g.equipos.map((x, i) => i).filter(i => i !== g.turno && g.equipos[i].fichas > 0 && !g.retos.some(r => r.equipo === i));
    const libres = e.linea.length + 1 - 1 - g.retos.length;
    app.innerHTML = `${htmlMarcador(g)}
      ${htmlEscucha(`¿Alguien reta a ${esc(e.nombre)}?`, `${esc(e.nombre)}: decid ahora título y artista si los sabéis.`)}
      ${htmlLinea(e.linea, hueco)}
      <div class="panel">
        ${pueden.length && libres > 0 ? `<p class="title-large">${retador == null ? 'Retar cuesta 1 ficha. ¿Qué equipo reta?' : `${esc(g.equipos[retador].nombre)}: elegid otro hueco en la línea.`}</p>
        <div class="acciones">${pueden.map(i => `<button class="equipo" style="${color(i)}" data-a="retador" data-i="${i}" aria-pressed="${i === retador}"><span class="punto"></span>${esc(g.equipos[i].nombre)}</button>`).join('')}</div>` : '<p class="title-large">No quedan más retos posibles.</p>'}
        <div class="acciones"><md-filled-button data-a="revelar">Revelar el año</md-filled-button></div>
      </div>${htmlBarra()}`;
  }

  function pantallaRevelada() {
    const e = R.activo(g);
    const c = g.carta;
    const res = g.resultado;
    const texto = {
      acierto: `¡Bien colocada! La carta es para ${e.nombre}.`,
      robo: `${e.nombre} ha fallado. ¡${g.equipos[res.equipo ?? 0].nombre} se lleva la carta!`,
      fallo: 'No era ahí. Nadie se lleva la carta.',
    }[res.tipo];
    const dueno = g.equipos[res.equipo ?? g.turno];
    app.innerHTML = `${htmlMarcador(g)}
      <section class="revelada">
        <div class="etiqueta" style="${decada(c.year)}">${url(c.portada) ? `<img src="${url(c.portada)}" alt="">` : ''}
          <span class="grande display-large">${c.year}</span></div>
        <div class="texto">
          <p class="tema headline-medium">${esc(c.title)}<br><span class="artista">${esc(c.artist)}</span></p>
          ${url(c.enlace) ? `<p class="nota"><a href="${url(c.enlace)}" target="_blank" rel="noopener">Escuchar entera en Apple Music</a></p>` : ''}
          ${htmlDisco()}</div></section>
      <h2 class="veredicto headline-large">${esc(texto)}</h2>
      <div class="panel"><p class="title-large">¿${esc(e.nombre)} dijo bien el título y el artista?</p>
        <div class="acciones"><md-filled-button data-a="siguiente" data-v="1">${e.fichas < R.MAX_FICHAS ? 'Sí, gana una ficha' : 'Sí, pero ya tiene el máximo'}</md-filled-button>
        <md-outlined-button data-a="siguiente" data-v="0">No</md-outlined-button></div></div>
      <h2 class="headline-medium linea-de">Línea de ${esc(dueno.nombre)}</h2>
      ${htmlLinea(dueno.linea, null, res.tipo === 'fallo' ? null : dueno.linea.find(x => x.id === c.id))}
      ${htmlBarra()}`;
  }

  function pantallaFinal() {
    const orden = g.equipos.map((e, i) => ({ e, i })).sort((a, b) => (b.i === g.ganador) - (a.i === g.ganador) || b.e.linea.length - a.e.linea.length);
    app.innerHTML = `<div class="final"><header><h1 class="display-large">¡Gana ${esc(g.equipos[g.ganador].nombre)}!</h1></header>
      <div class="acciones"><md-filled-button data-a="revancha" ${cargando ? 'disabled' : ''}>${cargando ? 'Cargando canciones…' : 'Jugar la revancha'}</md-filled-button><md-outlined-button data-a="nueva">Cambiar equipos</md-outlined-button></div>
      <ol>${orden.map(({ e, i }) => `<li><h3 class="headline-small" style="${color(i)}"><span class="punto"></span>${esc(e.nombre)}: ${e.linea.length} cartas</h3>${htmlLinea(e.linea)}</li>`).join('')}</ol></div>`;
  }

  const htmlBarra = () => `<div class="barra"><span>Ronda ${g.ronda}</span><md-text-button data-a="salir">Salir al inicio</md-text-button></div>`;

  let enInicio = true;
  function pintar() {
    if (enInicio || !g) pantallaInicio();
    else ({ colocar: pantallaColocar, retos: pantallaRetos, revelada: pantallaRevelada, final: pantallaFinal })[g.fase]();
    pintarAudio();
  }

  /* ---------- acciones ---------- */
  async function empezar() {
    if (cargando) return;
    const nombres = config.nombres.map((n, i) => n.trim() || `Equipo ${i + 1}`);
    const lista = CANCIONES.filter(c => (config.musica === 'todo' || c.lang === config.musica) && c.year >= Number(config.epoca));
    const hacenFalta = R.cartasNecesarias(nombres.length, config.meta);
    const faltan = n => avisar(`Con esos filtros hay ${n} canciones y hacen falta ${hacenFalta}. Elegid más música o menos cartas para ganar.`);
    if (lista.length < hacenFalta) return faltan(lista.length);
    cargando = true;
    pintar();
    try {
      const canciones = await cargarCanciones(lista);
      if (canciones.length < hacenFalta) return faltan(canciones.length);
      config.nombres = nombres;
      g = R.crear({ equipos: nombres.map((nombre, i) => ({ id: `e${i}`, nombre })), meta: config.meta, canciones });
      elegido = retador = null;
      enInicio = false;
      prepararAudio();
      guardar();
      scrollTo(0, 0);
    } catch {
      avisar('No se pudieron cargar las canciones. Revisad la conexión y probad otra vez.');
    } finally {
      cargando = false;
      pintar();
    }
  }

  const acciones = {
    audio: alternarAudio,
    volver() { ir('#/'); },
    anadir() {
      let k = config.nombres.length + 1;
      while (config.nombres.includes(`Equipo ${k}`)) k++;
      config.nombres.push(`Equipo ${k}`);
    },
    quitar(d) { config.nombres.splice(Number(d.i), 1); },
    continuar() { enInicio = false; prepararAudio(); },
    salir() { audio.pause(); enInicio = true; },
    nueva() { audio.pause(); g = null; enInicio = true; },
    revancha: empezar,
    hueco(d) { elegido = Number(d.i); },
    saltar() { if (R.saltar(g)) { elegido = null; prepararAudio(); alternarAudio(); } },
    comprar() {
      const c = R.comprar(g);
      if (!c) return;
      elegido = null;
      if (g.fase === 'final') audio.pause();
      avisar(`Carta comprada: ${c.title}, ${c.artist} (${c.year})`);
    },
    confirmar() { if (R.confirmar(g, elegido)) { elegido = retador = null; } },
    retador(d) { retador = retador === Number(d.i) ? null : Number(d.i); },
    'hueco-reto'(d) { if (R.retar(g, retador, Number(d.i))) retador = null; },
    revelar() { retador = null; R.revelar(g); scrollTo(0, 0); },
    siguiente(d) { if (R.siguiente(g, d.v === '1')) { elegido = null; prepararAudio(); scrollTo(0, 0); } },
  };

  app.addEventListener('click', ev => {
    const b = ev.target.closest('[data-a]');
    if (!b || b.disabled) return;
    const { a, i } = b.dataset;
    acciones[a](b.dataset);
    if (a === 'audio' || a === 'revancha' || a === 'volver') return;
    guardar();
    pintar();
    // Al repintar se pierde el foco: se devuelve al mismo control para quien usa teclado.
    enfocar([...app.querySelectorAll(`[data-a="${a}"]`)].find(x => x.dataset.i === i));
  });
  app.addEventListener('input', ev => {
    const t = ev.target;
    if (t.dataset.i != null) config.nombres[t.dataset.i] = t.value;
    else if (t.name) config[t.name] = t.name === 'meta' ? Number(t.value) : t.value;
    guardar();
  });
  app.addEventListener('submit', ev => { ev.preventDefault(); empezar(); });
  enviarConEnter(app);

  /* ---------- arranque ---------- */
  const previo = leer();
  if (previo.config) config = { ...config, ...previo.config };
  if (previo.g && previo.g.fase !== 'final') g = previo.g;
  pintar();

  return () => { audio.pause(); capa.hidden = true; };
}
