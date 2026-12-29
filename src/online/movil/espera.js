// Móvil, sala de espera: unirse a un equipo, crear uno (también para jugar en solitario) o cambiar de equipo.
// También la ve, con la partida empezada, quien llega tarde o se ha quedado sin equipo en ella (vistaJugador):
// se une a uno de los que juegan o crea otro, que entra en la partida con 1 carta y 2 fichas.
// En Adivina el opening no hay equipos: solo dice que ya está dentro y espera a que empiece.
import { esc, crearAviso, enviarConEnter } from '../../ui/html.js';
import { color } from '../../ui/linea.js';
import { textoOpciones } from '../../ui/opening.js';
import { ir } from '../../router.js';
import { uidActual } from '../firebase.js';
import { crearEquipo, elegirEquipo, escucharSala } from '../repo.js';
import { equiposParaElegir, esMando, nombreEquipoSugerido, repartoEspera } from '../sala.js';
import { ESPERA_MS } from './jugada.js';
import { accionesMando, htmlPanelMando } from './mando.js';

// Devuelve la función que desmonta la vista.
// alVolverAPartida(): el mando, con la partida empezada, vuelve a ella sin elegir equipo.
export function montarEsperaMovil(contenedor, c, { alFallar, alVolverAPartida } = {}) {
  let montada = true;
  let soltar = null;
  let ocupado = false; // una petición cada vez: dos toques seguidos no crean dos equipos
  let editado = false; // si el jugador ha tocado el nombre, ya no se le cambia la sugerencia
  let ultima = null;
  let abierto = true; // el panel del mando, desplegado
  let mandando = false; // una acción del mando cada vez
  let panelPintado = ''; // el HTML del panel del mando que hay ahora
  let publico = null; // la partida, si ha empezado: el mando la lleva también desde aquí

  const app = document.createElement('main');
  app.className = 'pantalla-movil espera-movil';
  app.innerHTML = `
    <header>
      <p class="title-medium quien">Sala <strong class="codigo">${esc(c)}</strong></p>
      <h1 class="headline-large estado-equipo"></h1>
      <p class="nota nota-equipo"></p>
      <p class="title-medium opciones-sala" hidden></p>
    </header>
    <div class="sitio-mando"></div>
    <div class="acciones volver-partida" hidden><md-outlined-button data-a="a-partida">Volver a la partida</md-outlined-button></div>
    <ul class="opciones-equipo" aria-label="Equipos"></ul>
    <form class="crear-equipo" novalidate>
      <h2 class="title-medium">Crear equipo</h2>
      <md-outlined-text-field name="equipo" label="Nombre del equipo" maxlength="24" autocomplete="off"
        supporting-text="¿En solitario? Crea un equipo solo para ti."></md-outlined-text-field>
      <p class="fallo" role="alert"></p>
      <div class="acciones">
        <md-filled-button type="submit">Crear equipo</md-filled-button>
        <md-text-button type="button" data-a="inicio">Volver al inicio</md-text-button>
      </div>
    </form>`;
  contenedor.replaceChildren(app);

  const estado = app.querySelector('.estado-equipo');
  const quien = app.querySelector('.quien');
  const nota = app.querySelector('.nota-equipo');
  const opcionesSala = app.querySelector('.opciones-sala');
  const formulario = app.querySelector('.crear-equipo');
  const opciones = app.querySelector('.opciones-equipo');
  const campo = app.querySelector('[name="equipo"]');
  const fallo = app.querySelector('.fallo');
  const sitioMando = app.querySelector('.sitio-mando');
  const volverPartida = app.querySelector('.volver-partida');
  const avisar = crearAviso(app);
  const mandoActual = accionesMando(c);
  campo.addEventListener('input', () => { editado = true; campo.error = false; });
  enviarConEnter(app);

  function pintar({ equipos, sinEquipo }, uid, sala) {
    // Solo si cambia: la sala avisa en cada cambio de conexión, y repintar el panel perdería un toque.
    const empezada = (sala.meta?.estado ?? 'espera') !== 'espera';
    const mando = esMando(sala.meta, uid);
    publico = empezada ? sala.publico : null;
    const panel = mando ? htmlPanelMando(publico, sala, { uid, abierto, enviando: mandando, jugarPor: false }) : '';
    if (panel !== panelPintado) sitioMando.innerHTML = panel;
    panelPintado = panel;
    volverPartida.hidden = !(mando && empezada);
    const mio = equipos.find((e) => e.miembros.some((m) => m.uid === uid));
    const yo = [...equipos.flatMap((e) => e.miembros), ...sinEquipo].find((m) => m.uid === uid);
    const { lista, cabenMas } = equiposParaElegir(equipos, empezada ? sala.publico : null);
    const rechazado = !!mio && !!sala.publico?.rechazados?.includes(mio.id);
    const opening = sala.meta?.juego === 'opening';
    opciones.hidden = opening;
    formulario.classList.toggle('sin-equipos', opening); // solo queda "Volver al inicio"
    opcionesSala.hidden = !opening;
    opcionesSala.textContent = opening ? textoOpciones(sala.meta.opciones) : '';
    if (opening) {
      estado.textContent = 'Estás dentro';
      nota.textContent = 'Espera a que empiece la partida.';
    } else if (!empezada) {
      estado.textContent = mio ? `Juegas en ${mio.nombre}` : 'Elige tu equipo';
      nota.textContent = 'Puedes cambiar de equipo hasta que empiece la partida.';
    } else if (rechazado) {
      estado.textContent = `${mio.nombre} no cabe en la partida`;
      nota.textContent = 'No quedan canciones para un equipo más. Únete a uno de los que juegan.';
    } else {
      estado.textContent = 'La partida ya ha empezado';
      nota.textContent = cabenMas ? 'Únete a un equipo o crea uno: un equipo nuevo entra con 1 carta y 2 fichas.'
        : 'Ya no caben más equipos: únete a uno de los que juegan.';
    }
    formulario.classList.toggle('lleno', !cabenMas); // sin sitio para otro equipo, solo queda "Volver al inicio"
    if (yo) quien.innerHTML = `Eres <strong>${esc(yo.nombre)}</strong>, en la sala <strong class="codigo">${esc(c)}</strong>`;
    opciones.innerHTML = lista.map((e) => {
      const esMio = e.id === mio?.id;
      const otros = e.miembros.filter((m) => m.uid !== uid).map((m) => m.nombre);
      const quienes = esMio ? ['Tú', ...otros] : otros;
      return `<li><button type="button" class="opcion-equipo" style="${color(e.color)}" data-a="unirme" data-id="${esc(e.id)}"
          aria-pressed="${esMio}" ${ocupado ? 'disabled' : ''}>
        <span class="punto" aria-hidden="true"></span>
        <span class="texto"><b>${esc(e.nombre)}</b><small>${quienes.length ? esc(quienes.join(', ')) : 'Nadie todavía'}</small></span>
        <span class="accion label-large">${esMio ? 'Tu equipo' : mio ? 'Cambiarme' : 'Unirme'}</span>
      </button></li>`;
    }).join('') || '<li class="nota sin-equipos">Aún no hay equipos. Crea el primero.</li>';
    if (!editado) campo.value = nombreEquipoSugerido(yo?.nombre ?? '', equipos.map((e) => e.nombre));
  }

  async function hacer(accion) {
    if (ocupado) return;
    ocupado = true;
    fallo.textContent = '';
    app.querySelectorAll('.opciones-equipo button, .crear-equipo md-filled-button').forEach((b) => { b.disabled = true; });
    try {
      await accion();
    } catch (error) {
      console.error('No se ha podido cambiar de equipo', error);
      if (montada) fallo.textContent = 'No se ha podido guardar. Comprueba la conexión y vuelve a intentarlo.';
    } finally {
      ocupado = false;
      if (montada) {
        app.querySelector('.crear-equipo md-filled-button').disabled = false;
        if (ultima) ultima();
      }
    }
  }

  app.querySelector('form').addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (formulario.classList.contains('lleno') || formulario.classList.contains('sin-equipos')) return;
    const nombre = campo.value.trim();
    if (!nombre) {
      campo.errorText = 'Escribe un nombre para el equipo.';
      campo.error = true;
      campo.focus();
      return;
    }
    hacer(async () => {
      await elegirEquipo(c, await crearEquipo(c, nombre));
      editado = false;
    });
  });

  // Empezar puede tardar (la pantalla carga las canciones): el botón espera unos segundos a que cambie la
  // vista antes de dejar repetirlo. Si la pantalla no puede empezar, solo lo apunta ella.
  function mandar(a, datos) {
    if (mandando) return;
    mandando = true;
    ultima?.();
    const soltar = () => {
      mandando = false;
      if (montada) ultima?.();
    };
    mandoActual[a](datos, publico).then(() => {
      if (a === 'm-empezar') setTimeout(soltar, ESPERA_MS);
      else soltar();
    }, (error) => {
      console.error(`No se ha podido enviar: ${a}`, error);
      if (montada) avisar('No se ha podido enviar. Comprueba la conexión y vuelve a intentarlo.');
      soltar();
    });
  }

  // Plegar el panel no repinta; el siguiente repintado lo deja igual. toggle no burbujea: en captura.
  app.addEventListener('toggle', (ev) => {
    if (ev.target.classList?.contains('panel-mando')) abierto = ev.target.open;
  }, true);

  app.addEventListener('click', (ev) => {
    const boton = ev.target.closest('[data-a]');
    const a = boton?.dataset.a;
    if (a === 'inicio') ir('#/');
    else if (a === 'a-partida') alVolverAPartida?.();
    else if (mandoActual[a] && !boton.disabled) mandar(a, boton.dataset);
    else if (a === 'unirme' && boton.getAttribute('aria-pressed') !== 'true') {
      hacer(() => elegirEquipo(c, boton.dataset.id));
    }
  });

  uidActual().then((uid) => {
    if (!montada) return;
    soltar = escucharSala(c, (sala) => {
      if (!montada) return;
      const reparto = repartoEspera(sala.equipos, sala.jugadores);
      ultima = () => pintar(reparto, uid, sala);
      ultima();
    }, (error) => { if (montada) alFallar?.(error); });
  }).catch((error) => { if (montada) alFallar?.(error); });

  return () => {
    montada = false;
    soltar?.();
  };
}
