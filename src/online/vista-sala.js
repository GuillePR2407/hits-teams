// Ruta #/sala/CODIGO: comprueba la sala y decide entre pantalla de sala y móvil.
import { esc } from '../ui/html.js';
import { ir } from '../router.js';
import { uidActual } from './firebase.js';
import { ahoraServidor, escucharSala, leerMeta, salir, unirse } from './repo.js';
import { estadoDeSala, rolEnSala } from './sala.js';
import { montarUnirse } from './movil/unirse.js';
import './online.css';

const ERRORES = {
  'no-existe': 'Esa sala no existe. Revisa el código.',
  caducada: 'Esta sala ha caducado. Pide un enlace nuevo.',
  fallo: 'No se ha podido abrir la sala. Comprueba la conexión.',
};

// Devuelve la función que desmonta la vista (suelta las escuchas).
export function montarSala(contenedor, { codigo: c }) {
  let montada = true;
  let soltar = null;

  function pintar(clase, html) {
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
    pintar('sala-mensaje', `
      <h1 class="headline-large">${ERRORES[tipo]}</h1>
      <div class="acciones">
        ${tipo === 'fallo' ? '<md-filled-button data-a="reintentar">Reintentar</md-filled-button>' : ''}
        <md-filled-tonal-button data-a="inicio">Volver al inicio</md-filled-tonal-button>
      </div>`);
  }

  function pintarPantalla() {
    const enlace = `${location.origin}${location.pathname}#/sala/${c}`;
    pintar('pantalla-sala sala-espera', `
      <h1 class="headline-medium">Sala de espera</h1>
      <p class="codigo-grande display-large" aria-label="Código de sala: ${[...c].join(' ')}">${[...c].map((l) => `<span aria-hidden="true">${esc(l)}</span>`).join('')}</p>
      <p class="title-large">Para entrar, escribid el código en el móvil o abrid este enlace:</p>
      <p class="enlace"><a href="${esc(enlace)}">${esc(enlace)}</a></p>
      <md-text-button data-a="inicio">Volver al inicio</md-text-button>`);
  }

  function pintarEsperando(nombre) {
    pintar('pantalla-movil esperando', `
      <h1 class="display-small">Esperando…</h1>
      <p class="title-large">Estás en la sala <strong class="codigo">${esc(c)}</strong> como <strong>${esc(nombre)}</strong>.</p>
      <p class="nota">La partida se ve en la pantalla de la sala.</p>
      <div class="acciones"><md-text-button data-a="inicio">Volver al inicio</md-text-button></div>`);
  }

  // Sin nombre en la sala, se pide; con él (también tras recargar), directo a esperar.
  function seguirMovil(uid) {
    let sala;
    let visto; // nombre pintado; null = formulario
    let entrando = false;

    // Mientras se entra no se repinta: Firebase adelanta el nodo antes de que el servidor lo acepte,
    // y si lo rechaza, el formulario tiene que seguir ahí con su aviso.
    function actualizar() {
      if (!montada || entrando) return;
      if (!sala.meta) return pintarError('no-existe');
      const nombre = sala.jugadores?.[uid]?.nombre ?? null;
      if (nombre === visto) return;
      visto = nombre;
      if (nombre) pintarEsperando(nombre);
      else montarUnirse(contenedor, c, entrar);
    }

    async function entrar(nombre) {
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
    else if (rolEnSala(meta, uid) === 'pantalla') pintarPantalla();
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
    salir(c).catch((e) => console.error('No se ha podido liberar la presencia', e));
  };
}
