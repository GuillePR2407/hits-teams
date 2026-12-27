import * as R from '../juego-anio/reglas.js';
import { CANCIONES } from '../juego-anio/canciones.js';
import './estilo.css';

export function montarAqui(contenedor) {
  const app = document.createElement('main');
  const aviso = document.createElement('div');
  aviso.id = 'aviso';
  aviso.setAttribute('role', 'status');
  aviso.setAttribute('aria-live', 'polite');
  const audio = document.createElement('audio');
  audio.preload = 'auto';
  contenedor.replaceChildren(app, aviso, audio);

  const GUARDADO = 'hits-por-equipos';
  const COLORES = ['#ff8a5c', '#5fd6b4', '#ff9fd0', '#8fd0ff', '#d6e35a', '#cfa8ff'];
  const DECADAS = { 1950: '#e8c39e', 1960: '#ffb05c', 1970: '#f7d154', 1980: '#ff93b8', 1990: '#7fdcc0', 2000: '#8cc8ff', 2010: '#c5b0ff', 2020: '#c9e265' };
  const MIN_EQUIPOS = 2;
  const MAX_EQUIPOS = 6;

  let config = { nombres: ['Equipo 1', 'Equipo 2'], meta: 10, musica: 'todo', epoca: '0' };
  let g = null;          // partida
  let elegido = null;    // hueco elegido sin confirmar
  let retador = null;    // equipo que está eligiendo hueco para retar
  let cargando = false;

  /* ---------- utilidades ---------- */
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const url = s => /^https:\/\//.test(s || '') ? esc(s) : '';
  const color = i => `--color:${COLORES[i]}`;
  const decada = y => `--decada:${DECADAS[Math.floor(y / 10) * 10] || '#fff'}`;
  let avisoT;
  function avisar(texto) {
    aviso.textContent = texto;
    aviso.classList.add('visible');
    clearTimeout(avisoT);
    avisoT = setTimeout(() => aviso.classList.remove('visible'), 4000);
  }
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
  function alternarAudio() {
    if (!audio.paused) return audio.pause();
    audio.play().catch(e => {
      if (e.name !== 'AbortError') avisar('No se pudo reproducir. Revisa la conexión y vuelve a intentarlo.');
    });
  }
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
  const htmlFichas = n => `<span class="fichas" role="img" aria-label="${n} fichas">${Array.from({ length: R.MAX_FICHAS }, (_, i) => `<i class="ficha ${i < n ? 'llena' : ''}"></i>`).join('')}</span>`;

  const htmlMarcador = () => `<ul class="marcador" aria-label="Marcador">${g.equipos.map((e, i) => `
    <li class="${i === g.turno ? 'activo' : ''}" style="${color(i)}" ${i === g.turno ? 'aria-current="true"' : ''}>
      <b>${esc(e.nombre)}</b><span class="datos"><span>${e.linea.length}/${g.meta}</span>${htmlFichas(e.fichas)}</span></li>`).join('')}</ul>`;

  const htmlCarta = (c, nueva) => `<div class="carta ${nueva ? 'nueva' : ''}" style="${decada(c.year)}">
    <span class="anio">${c.year}</span><small><b>${esc(c.title)}</b>${esc(c.artist)}</small></div>`;

  const htmlDisco = () => `<button class="disco" data-a="audio" style="${color(g.turno)}"><span><svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg></span></button>`;

  function nombreHueco(linea, i) {
    if (i === 0) return `Antes de ${linea[0].year}`;
    if (i === linea.length) return `Después de ${linea[i - 1].year}`;
    return `Entre ${linea[i - 1].year} y ${linea[i].year}`;
  }

  // hueco(i) devuelve el HTML del hueco i; sin ella solo se ven las cartas.
  function htmlLinea(linea, hueco, nueva) {
    const items = [];
    linea.forEach((c, i) => {
      if (hueco) items.push(hueco(i));
      items.push(htmlCarta(c, c === nueva));
    });
    if (hueco) items.push(hueco(linea.length));
    return `<ol class="linea">${items.map(x => `<li>${x}</li>`).join('')}</ol>`;
  }

  /* ---------- pantallas ---------- */
  function pantallaInicio() {
    const n = config.nombres.length;
    const op = (v, actual, t) => `<option value="${v}" ${String(v) === String(actual) ? 'selected' : ''}>${t}</option>`;
    app.innerHTML = `<div class="inicio">
      <header><h1>¿De qué año es?</h1>
      <p class="entrada">Escuchad la canción y colocadla en vuestra línea de tiempo. Gana el primer equipo que complete la suya.</p></header>
      ${g ? '<div class="acciones"><button class="btn principal" data-a="continuar">Continuar la partida guardada</button></div>' : ''}
      <form>
        <h2>Equipos</h2>
        <div class="filas">${config.nombres.map((x, i) => `<div class="fila" style="${color(i)}"><span class="punto"></span>
          <input data-i="${i}" value="${esc(x)}" maxlength="24" aria-label="Nombre del equipo ${i + 1}" autocomplete="off">
          ${n > MIN_EQUIPOS ? `<button type="button" class="btn enlace" data-a="quitar" data-i="${i}" aria-label="Quitar ${esc(x)}">Quitar</button>` : ''}</div>`).join('')}</div>
        ${n < MAX_EQUIPOS ? '<button type="button" class="btn" data-a="anadir">Añadir equipo</button>' : ''}
        <div class="opciones" style="margin:28px 0">
          <label>Música<select name="musica">${op('todo', config.musica, 'Todo mezclado')}${op('int', config.musica, 'Internacional')}${op('es', config.musica, 'En español y latina')}</select></label>
          <label>Época<select name="epoca">${op(0, config.epoca, 'Todas')}${op(1980, config.epoca, 'Desde los 80')}${op(2000, config.epoca, 'Desde el 2000')}</select></label>
          <label>Cartas para ganar<select name="meta">${op(5, config.meta, '5, partida corta')}${op(7, config.meta, '7')}${op(10, config.meta, '10, partida normal')}</select></label>
        </div>
        <button class="btn principal" ${cargando ? 'disabled' : ''}>${cargando ? 'Cargando canciones…' : 'Empezar partida'}</button>
      </form>
      <details><summary>Cómo se juega</summary><ul>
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
    app.innerHTML = `${htmlMarcador()}
      <section class="escucha">${htmlDisco()}<div class="texto"><h2>Turno de ${esc(e.nombre)}</h2>
        <div class="progreso"><i></i></div>
        <p class="nota">Tocad el disco para escuchar.</p></div></section>
      <h2>¿Dónde va esta canción?</h2>
      ${htmlLinea(e.linea, hueco)}
      <div class="acciones"><button class="btn principal" data-a="confirmar" ${elegido == null ? 'disabled' : ''}>${elegido == null ? 'Elegid un hueco' : `Colocar: ${nombreHueco(e.linea, elegido).toLowerCase()}`}</button>
        <button class="btn" data-a="saltar" ${e.fichas < 1 ? 'disabled' : ''}>Otra canción (1 ficha)</button>
        <button class="btn" data-a="comprar" ${e.fichas < R.PRECIO_CARTA ? 'disabled' : ''}>Comprar carta (${R.PRECIO_CARTA} fichas)</button></div>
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
    app.innerHTML = `${htmlMarcador()}
      <section class="escucha">${htmlDisco()}<div class="texto"><h2>¿Alguien reta a ${esc(e.nombre)}?</h2>
        <div class="progreso"><i></i></div>
        <p class="nota">${esc(e.nombre)}: decid ahora título y artista si los sabéis.</p></div></section>
      ${htmlLinea(e.linea, hueco)}
      <div class="panel">
        ${pueden.length && libres > 0 ? `<p>${retador == null ? 'Retar cuesta 1 ficha. ¿Qué equipo reta?' : `${esc(g.equipos[retador].nombre)}: elegid otro hueco en la línea.`}</p>
        <div class="acciones">${pueden.map(i => `<button class="btn equipo" style="${color(i)}" data-a="retador" data-i="${i}" aria-pressed="${i === retador}">${esc(g.equipos[i].nombre)}</button>`).join('')}</div>` : '<p>No quedan más retos posibles.</p>'}
        <div class="acciones"><button class="btn principal" data-a="revelar">Revelar el año</button></div>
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
    app.innerHTML = `${htmlMarcador()}
      <section class="revelada">${url(c.portada) ? `<img src="${url(c.portada)}" alt="">` : ''}
        <div class="texto"><span class="grande" style="${decada(c.year)}">${c.year}</span>
          <p class="tema">${esc(c.title)}<br>${esc(c.artist)}</p>
          ${url(c.enlace) ? `<p class="nota"><a href="${url(c.enlace)}" target="_blank" rel="noopener">Escuchar entera en Apple Music</a></p>` : ''}</div>
        ${htmlDisco()}</section>
      <h2 class="veredicto">${esc(texto)}</h2>
      <div class="panel"><p>¿${esc(e.nombre)} dijo bien el título y el artista?</p>
        <div class="acciones"><button class="btn principal" data-a="siguiente" data-v="1">${e.fichas < R.MAX_FICHAS ? 'Sí, gana una ficha' : 'Sí, pero ya tiene el máximo'}</button>
        <button class="btn" data-a="siguiente" data-v="0">No</button></div></div>
      <h2 style="margin-top:28px">Línea de ${esc(dueno.nombre)}</h2>
      ${htmlLinea(dueno.linea, null, res.tipo === 'fallo' ? null : dueno.linea.find(x => x.id === c.id))}
      ${htmlBarra()}`;
  }

  function pantallaFinal() {
    const orden = g.equipos.map((e, i) => ({ e, i })).sort((a, b) => (b.i === g.ganador) - (a.i === g.ganador) || b.e.linea.length - a.e.linea.length);
    app.innerHTML = `<div class="final"><header><h1>¡Gana ${esc(g.equipos[g.ganador].nombre)}!</h1></header>
      <div class="acciones"><button class="btn principal" data-a="revancha" ${cargando ? 'disabled' : ''}>${cargando ? 'Cargando canciones…' : 'Jugar la revancha'}</button><button class="btn" data-a="nueva">Cambiar equipos</button></div>
      <ol>${orden.map(({ e, i }) => `<li><h3 style="${color(i)}"><span class="punto"></span>${esc(e.nombre)}: ${e.linea.length} cartas</h3>${htmlLinea(e.linea)}</li>`).join('')}</ol></div>`;
  }

  const htmlBarra = () => `<div class="barra"><span>Ronda ${g.ronda}</span><button class="btn enlace" data-a="salir">Salir al inicio</button></div>`;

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
    if (a === 'audio' || a === 'revancha') return;
    guardar();
    pintar();
    // Al repintar se pierde el foco: se devuelve al mismo control para quien usa teclado.
    [...app.querySelectorAll(`[data-a="${a}"]`)].find(x => x.dataset.i === i)?.focus({ preventScroll: true });
  });
  app.addEventListener('input', ev => {
    const t = ev.target;
    if (t.dataset.i != null) config.nombres[t.dataset.i] = t.value;
    else if (t.name) config[t.name] = t.name === 'meta' ? Number(t.value) : t.value;
    guardar();
  });
  app.addEventListener('submit', ev => { ev.preventDefault(); empezar(); });

  /* ---------- arranque ---------- */
  const previo = leer();
  if (previo.config) config = { ...config, ...previo.config };
  if (previo.g && previo.g.fase !== 'final') g = previo.g;
  pintar();
}
