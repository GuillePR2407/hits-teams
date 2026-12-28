// Ruta #/sala/CODIGO: comprueba la sala y decide entre pantalla de sala y móvil.
import { esc, crearAviso } from '../ui/html.js';
import { ir } from '../router.js';
import { uidActual } from './firebase.js';
import * as repo from './repo.js';
import { ahoraServidor, escucharSala, leerMeta, salir, unirse } from './repo.js';
import { arrancarAnfitrion } from './anfitrion.js';
import { estadoDeSala, rolEnSala, salaLlena } from './sala.js';
import { montarUnirse } from './movil/unirse.js';
import { montarEsperaMovil } from './movil/espera.js';
import { montarEsperaPantalla } from './pantalla/espera.js';
import './online.css';

const ERRORES = {
  'no-existe': 'Esa sala no existe. Revisa el código.',
  llena: 'La sala está llena. Ya no caben más jugadores.',
  caducada: 'Esta sala ha caducado. Pide un enlace nuevo.',
  fallo: 'No se ha podido abrir la sala. Comprueba la conexión.',
};

// Devuelve la función que desmonta la vista (suelta las escuchas).
export function montarSala(contenedor, { codigo: c }) {
  let montada = true;
  let soltar = null;
  let soltarVista = null; // la vista montada dentro (sala de espera), con sus propias escuchas
  let pararAnfitrion = null; // el bucle del anfitrión: uno por visita de la pantalla, en espera y en juego
  let conError = false;

  function cambiarVista(montar) {
    soltarVista?.();
    soltarVista = montar?.() ?? null;
  }

  function pintar(clase, html) {
    cambiarVista(null);
    const app = document.createElement('main');
    app.className = clase;
    app.innerHTML = html;
    app.addEventListener('click', (ev) => {
      const a = ev.target.closest('[data-a]')?.dataset.a;
      if (a === 'inicio') ir('#/');
      else if (a === 'reintentar') location.reload();
    });
    contenedor.replaceChildren(app);
  }

  function pintarError(tipo) {
    soltar?.();
    conError = true;
    pararAnfitrion?.();
    pintar('sala-mensaje', `
      <h1 class="headline-large">${ERRORES[tipo]}</h1>
      <div class="acciones">
        ${tipo === 'fallo' || tipo === 'llena' ? '<md-filled-button data-a="reintentar">Reintentar</md-filled-button>' : ''}
        <md-filled-tonal-button data-a="inicio">Volver al inicio</md-filled-tonal-button>
      </div>`);
  }

  async function pintarPantalla() {
    let enJuego = false;
    // La pantalla de la partida llega en la Task 10.
    const mostrarPartida = () => {
      if (enJuego || !montada) return;
      enJuego = true;
      pintar('sala-mensaje', '<h1 class="headline-large">Partida en marcha</h1><p class="nota">La pantalla de la partida llega en la Task 10.</p>');
    };
    let anfitrion = null;
    cambiarVista(() => montarEsperaPantalla(contenedor, c, {
      alEmpezar: async () => {
        if (!anfitrion) return avisar('Un momento, la sala aún se está preparando.');
        try {
          if (!(await anfitrion.empezar())) avisar('No hay bastantes canciones con las opciones de esta sala.');
        } catch (error) {
          console.error('No se ha podido empezar', error);
          avisar('No se pudieron cargar las canciones. Revisad la conexión y probad otra vez.');
        }
      },
      alFallar: () => pintarError('fallo'),
    }));
    const avisar = crearAviso(contenedor); // después de montar la vista, que vacía el contenedor
    anfitrion = await arrancarAnfitrion(c, repo, { alCambiar: mostrarPartida });
    if (!montada || conError) return anfitrion.parar();
    pararAnfitrion = anfitrion.parar;
    if (anfitrion.g()) mostrarPartida(); // recargada con la partida empezada
  }

  // Sin nombre en la sala, se pide; con él (también tras recargar), directo a esperar.
  function seguirMovil(uid) {
    let sala;
    let visto; // nombre pintado; null = formulario; '' = sala llena
    let entrando = false;

    // Mientras se entra no se repinta: Firebase adelanta el nodo antes de que el servidor lo acepte,
    // y si lo rechaza, el formulario tiene que seguir ahí con su aviso.
    function actualizar() {
      if (!montada || entrando) return;
      if (!sala.meta) return pintarError('no-existe');
      let nombre = sala.jugadores?.[uid]?.nombre ?? null;
      if (!nombre && salaLlena(sala.jugadores, uid)) nombre = '';
      if (nombre === visto) return;
      visto = nombre;
      if (nombre === '') pintarError('llena');
      else if (nombre) cambiarVista(() => montarEsperaMovil(contenedor, c, { alFallar: () => pintarError('fallo') }));
      else {
        cambiarVista(null);
        montarUnirse(contenedor, c, entrar);
      }
    }

    async function entrar(nombre) {
      if (salaLlena(sala.jugadores, uid)) return actualizar(); // se ha llenado mientras escribía
      entrando = true;
      try {
        await unirse(c, nombre);
      } finally {
        entrando = false;
        actualizar();
      }
    }

    soltar = escucharSala(c, (datos) => {
      // Tras recargar hay que volver a marcar la presencia; unirse conserva el nombre.
      const nombre = !sala && datos.jugadores?.[uid]?.nombre;
      if (nombre) unirse(c, nombre).catch((e) => console.error('No se ha podido marcar la presencia', e));
      sala = datos;
      actualizar();
    }, () => { if (montada) pintarError('fallo'); });
  }

  async function abrir() {
    const uid = await uidActual();
    const meta = await leerMeta(c);
    const estado = estadoDeSala(meta, await ahoraServidor());
    if (!montada) return;
    if (estado !== 'abierta') pintarError(estado);
    else if (rolEnSala(meta, uid) === 'pantalla') await pintarPantalla();
    else seguirMovil(uid);
  }

  pintar('sala-mensaje', `<p class="title-large" role="status">Abriendo la sala ${esc(c)}…</p>`);
  abrir().catch((error) => {
    console.error('No se ha podido abrir la sala', error);
    if (montada) pintarError('fallo');
  });

  return () => {
    montada = false;
    soltar?.();
    pararAnfitrion?.();
    cambiarVista(null);
    salir(c).catch((e) => console.error('No se ha podido liberar la presencia', e));
  };
}
