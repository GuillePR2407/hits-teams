// Ruta #/sala/CODIGO: comprueba la sala y decide entre pantalla de sala y móvil.
import { esc, crearAviso } from '../ui/html.js';
import { ir, reemplazar } from '../router.js';
import { dejarPestana, jugarEnEstaPestana, uidActual } from './firebase.js';
import { anunciarPantalla, hayOtraPantalla, htmlOtraPestana, pedirPantalla } from './pestanas.js';
import * as repo from './repo.js';
import { ahoraServidor, escucharSala, leerMeta, registrarToken, salir, unirse } from './repo.js';
import { arrancarAnfitrion, relojServidor } from './anfitrion.js';
import { esMando, estadoDeSala, rolEnSala, salaLlena, vistaJugador } from './sala.js';
import { montarUnirse } from './movil/unirse.js';
import { montarEsperaMovil } from './movil/espera.js';
import { montarPartidaMovil } from './movil/partida.js';
import { montarOpeningMovil } from './movil/opening.js';
import { montarEsperaPantalla } from './pantalla/espera.js';
import { montarPartidaPantalla } from './pantalla/partida.js';
import { montarOpeningPantalla } from './pantalla/opening.js';
import './online.css';

const ERRORES = {
  'no-existe': 'Esa sala no existe. Revisa el código.',
  llena: 'La sala está llena. Ya no caben más jugadores.',
  caducada: 'Esta sala ha caducado. Pide un enlace nuevo.',
  fallo: 'No se ha podido abrir la sala. Comprueba la conexión.',
};

const NO_EMPIEZA = {
  'pocos-equipos': 'Hacen falta al menos dos equipos con jugadores.',
  'sin-canciones': 'No hay bastantes canciones con las opciones de esta sala.',
  'pocos-jugadores': 'Hace falta al menos un jugador en la sala.',
  'sin-openings': 'No hay bastantes canciones con las opciones de esta sala.',
  'ya-empezada': 'La partida ya ha empezado en otra pestaña.',
  'juego-desconocido': 'Este juego no está disponible.',
  otro: 'No se ha podido empezar la partida.',
};

// Lo que falla en el bucle del anfitrión (guardar va a la pantalla de error; empezar desde un mando, con su
// motivo, se explica como en NO_EMPIEZA).
const FALLOS = {
  publicar: 'No se ha podido enviar la partida a los móviles. Revisa la conexión.',
  'borrar-accion': 'No se ha podido borrar una jugada ya hecha.',
  estado: 'No se ha podido cambiar el estado de la sala.',
  mando: 'No se ha podido dar el mando.',
  solicitud: 'No se ha podido atender una petición de mando.',
  expulsar: 'No se ha podido sacar al jugador.',
  empezar: 'No se ha podido empezar la partida.',
  aplicar: 'Una jugada ha fallado y se ha descartado.',
  conexion: 'Se ha cortado la conexión. La partida se guardará en cuanto vuelva.',
  otro: 'Algo ha fallado en la sala. Revisa la conexión.',
};

// Devuelve la función que desmonta la vista (suelta las escuchas).
export function montarSala(contenedor, { codigo: c, mando: token = null }) {
  let montada = true;
  let soltar = null;
  let soltarVista = null; // la vista montada dentro (sala de espera), con sus propias escuchas
  let pararAnfitrion = null; // el bucle del anfitrión: uno por visita de la pantalla, en espera y en juego
  let soltarAnuncio = null; // el anuncio de esta pantalla a las otras pestañas del navegador
  let visita = 0; // sube al pintar la pantalla o el aviso: una pantalla que aún arranca sabe si sigue siendo la suya
  let conError = false;
  let alVolver = null; // "Volver a entrar", tras sacarte de la sala
  let juego = null; // el de la sala (meta.juego), para la pantalla: 'anio' | 'opening'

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
      else if (a === 'volver') alVolver?.();
      else if (a === 'jugar') jugarEnEstaPestana(c);
      else if (a === 'usar') {
        pedirPantalla(c); // la otra pestaña lo deja
        pintarPantalla().catch((error) => {
          console.error('No se ha podido recuperar la sala', error);
          if (montada) pintarError('fallo');
        });
      }
    });
    contenedor.replaceChildren(app);
  }

  function pintarError(tipo) {
    soltar?.();
    conError = true;
    dejarDeAnunciar();
    pararAnfitrion?.();
    pintar('sala-mensaje', `
      <h1 class="headline-large">${ERRORES[tipo]}</h1>
      <div class="acciones">
        ${tipo === 'fallo' || tipo === 'llena' ? '<md-filled-button data-a="reintentar">Reintentar</md-filled-button>' : ''}
        <md-filled-tonal-button data-a="inicio">Volver al inicio</md-filled-tonal-button>
      </div>`);
  }

  function dejarDeAnunciar() {
    soltarAnuncio?.();
    soltarAnuncio = null;
  }

  function pintarOtraPestana() {
    visita += 1;
    dejarDeAnunciar();
    pararAnfitrion?.();
    pintar('sala-mensaje', htmlOtraPestana());
  }

  // La pantalla lleva el bucle del anfitrión (uno por visita, o al recuperar la sala de otra pestaña).
  // Sin partida enseña la sala de espera; con ella, la partida, que se repinta en cada cambio.
  async function pintarPantalla() {
    const mia = ++visita;
    const vigente = () => montada && !conError && mia === visita;
    pararAnfitrion?.();
    dejarDeAnunciar();
    soltarAnuncio = anunciarPantalla(c, { alCeder: pintarOtraPestana }); // otra pestaña la pide: se le deja
    let anfitrion = null;
    let avisar = () => {};
    let partida = null; // la vista de la partida, si es la que está montada
    let espera = null; // la sala de espera, si es la que está montada
    let empezandoYa = false; // el anfitrión está cargando la partida (la empiece la pantalla o un mando)

    const alEmpezar = async () => {
      if (!anfitrion) return avisar('Un momento, la sala aún se está preparando.');
      try {
        const { ok, motivo } = await anfitrion.empezar();
        if (!ok) avisar(NO_EMPIEZA[motivo] ?? NO_EMPIEZA.otro);
      } catch (error) {
        console.error('No se ha podido empezar', error);
        avisar('No se pudieron cargar las canciones. Revisad la conexión y probad otra vez.');
      }
    };
    const mostrarEspera = () => {
      partida = null;
      cambiarVista(() => {
        espera = montarEsperaPantalla(contenedor, c, { alEmpezar, alFallar: () => pintarError('fallo') });
        if (empezandoYa) espera.cargando(true);
        return espera;
      });
      avisar = crearAviso(contenedor); // después de montar la vista, que vacía el contenedor
    };
    const mostrarPartida = () => {
      espera = null;
      cambiarVista(() => {
        const montar = juego === 'opening' ? montarOpeningPantalla : montarPartidaPantalla;
        partida = montar(contenedor, anfitrion, { codigo: c });
        return partida.desmontar;
      });
      avisar = partida.avisar;
    };
    // El anfitrión puede avisar mientras arranca (al adoptar una partida guardada): se espera a tenerlo.
    const alCambiar = (g) => {
      if (!vigente() || !anfitrion) return;
      if (!g) {
        if (partida) mostrarEspera();
        return;
      }
      if (!partida) mostrarPartida();
      partida.pintar(g);
    };
    // Un anfitrión de una visita anterior (aún arrancando) no toca la de ahora.
    const alFallar = (error, que) => {
      if (!vigente()) return;
      if (que === 'guardar') pintarError('fallo'); // sin poder guardar, una recarga perdería la partida
      else if (que === 'empezar' && error?.motivo) avisar(NO_EMPIEZA[error.motivo] ?? NO_EMPIEZA.otro);
      else avisar(FALLOS[que] ?? FALLOS.otro);
    };
    const alEmpezando = (si) => {
      empezandoYa = si;
      if (vigente()) espera?.cargando(si);
    };

    mostrarEspera();
    // En la hora del servidor: así turno.limite vale igual en los móviles, que también la cuentan.
    const reloj = relojServidor(await repo.desfaseServidor());
    if (!vigente()) return;
    anfitrion = await arrancarAnfitrion(c, repo, {
      alCambiar, alFallar, alEmpezando, alOtraPestana: () => { if (vigente()) pintarOtraPestana(); }, reloj,
    });
    if (!vigente()) return anfitrion.parar();
    pararAnfitrion = anfitrion.parar;
    if (anfitrion.g()) alCambiar(anfitrion.g()); // recargada con la partida empezada
  }

  // Sin nombre en la sala, se pide; con él (también tras recargar), a la sala de espera o, con la partida
  // empezada o acabada, a la partida. Cambia de una a otra sin recargar cuando cambia meta.estado.
  function seguirMovil(uid) {
    let sala;
    let visto; // vista pintada; null = formulario; '' = sala llena; 'sacado'; si no, 'espera:nombre' o 'partida:nombre'
    let entrando = false;
    let dentro = false; // mi nodo en jugadores estaba en el último cambio
    let sacado = false; // ha desaparecido (expulsar, R9): se avisa hasta que toca "Volver a entrar"
    let elegir = false; // el mando sin equipo ha pedido elegir uno en esta partida
    let pedido = false; // el token de mando ya se ha enviado en esta visita

    // Con ?mando=token (el QR de la pantalla), ya dentro de la sala se pide el mando (R7). Cuando llega, el
    // token sale del enlace: así no queda a la vista ni en el historial.
    function pedirMando() {
      if (!token || !sala.jugadores?.[uid]) return;
      if (esMando(sala.meta, uid)) {
        reemplazar(`#/sala/${c}`);
        token = null;
        return;
      }
      if (pedido) return;
      pedido = true;
      registrarToken(c, token).catch((e) => {
        console.error('No se ha podido pedir el mando', e);
        if (!montada) return;
        pedido = false; // se vuelve a pedir con el siguiente cambio de la sala
        crearAviso(contenedor)('No se ha podido pedir el mando');
      });
    }

    // Mientras se entra no se repinta: Firebase adelanta el nodo antes de que el servidor lo acepte,
    // y si lo rechaza, el formulario tiene que seguir ahí con su aviso.
    function actualizar() {
      if (!montada || entrando) return;
      if (!sala.meta) return pintarError('no-existe');
      pedirMando();
      let nombre = sala.jugadores?.[uid]?.nombre ?? null;
      if (dentro && !nombre) sacado = true;
      dentro = !!nombre;
      if (!nombre && salaLlena(sala.jugadores, uid)) nombre = '';
      if (sala.meta.estado !== 'jugando') elegir = false;
      const modo = vistaJugador(sala, uid, { elegir });
      const vista = nombre ? `${modo}:${nombre}` : sacado ? 'sacado' : nombre;
      if (vista === visto) return;
      visto = vista;
      const alFallar = () => pintarError('fallo');
      if (vista === 'sacado') pintarSacado();
      else if (nombre === '') pintarError('llena');
      else if (nombre && modo === 'espera') cambiarVista(() => montarEsperaMovil(contenedor, c, { alFallar, alVolverAPartida: () => cambiarElegir(false) }));
      else if (nombre && sala.meta.juego === 'opening') cambiarVista(() => montarOpeningMovil(contenedor, c, uid, { alFallar }));
      else if (nombre) cambiarVista(() => montarPartidaMovil(contenedor, c, uid, { alFallar, alElegirEquipo: () => cambiarElegir(true) }));
      else {
        cambiarVista(null);
        montarUnirse(contenedor, c, entrar);
      }
    }

    function cambiarElegir(si) {
      elegir = si;
      actualizar();
    }

    // Expulsar es sacar, no vetar: se puede volver a entrar, como un jugador más.
    function pintarSacado() {
      alVolver = () => {
        sacado = false;
        actualizar();
      };
      pintar('sala-mensaje', `
        <h1 class="headline-large">Te han sacado de la sala</h1>
        <p class="nota">Si ha sido sin querer, puedes volver a entrar.</p>
        <div class="acciones">
          <md-filled-button data-a="volver">Volver a entrar</md-filled-button>
          <md-filled-tonal-button data-a="inicio">Volver al inicio</md-filled-tonal-button>
        </div>`);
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
    juego = meta?.juego ?? null;
    if (estado !== 'abierta') pintarError(estado);
    else if (rolEnSala(meta, uid) !== 'pantalla') seguirMovil(uid);
    // Si ya la lleva otra pestaña de este navegador, se avisa sin arrancar otro anfitrión.
    else if (await hayOtraPantalla(c)) {
      if (montada) pintarOtraPestana();
    } else if (montada) await pintarPantalla();
  }

  pintar('sala-mensaje', `<p class="title-large" role="status">Abriendo la sala ${esc(c)}…</p>`);
  abrir().catch((error) => {
    console.error('No se ha podido abrir la sala', error);
    if (montada) pintarError('fallo');
  });

  return () => {
    montada = false;
    soltar?.();
    dejarDeAnunciar();
    pararAnfitrion?.();
    cambiarVista(null);
    const saliendo = salir(c).catch((e) => console.error('No se ha podido liberar la presencia', e));
    // La pestaña de jugador vuelve a la identidad compartida (la ruta ya es la nueva). Se espera un poco a
    // liberar la presencia; si no llega a tiempo, la quita onDisconnect.
    if (dejarPestana()) {
      Promise.race([saliendo, new Promise((ok) => setTimeout(ok, 500))]).then(() => location.reload());
    }
  };
}
