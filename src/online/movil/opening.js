// Móvil, partida de Adivina el opening: el pulsador de cada jugador. Qué se ve en cada momento lo decide
// opening-estado.js; aquí se pinta, se envía y se lleva el panel del mando, como en movil/partida.js.
import { TIEMPO_HABLADA_MS } from '../../juego-opening/reglas.js';
import { crearAviso, enfocar } from '../../ui/html.js';
import { enviarAccion, escucharSala } from '../repo.js';
import { esMando } from '../sala.js';
import { claveVista } from '../pantalla/opening.js';
import { recienPintado } from '../pantalla/partida.js';
import { crearCandado } from './jugada.js';
import { accionesMando, htmlPanelMando } from './mando.js';
import { htmlOpeningMovil, queHagoOpening, textoCuenta } from './opening-estado.js';

// Las del mando que cambian la partida: todas salvo expulsar.
const DE_PARTIDA = new Set(Object.keys(accionesMando(null, () => {})).filter((a) => a !== 'm-expulsar'));

// Si un toque llega recién repintada la vista (desde: cuándo cambió; antes: la vista de antes del cambio) y
// es el segundo de un doble clic, que no vale: nadie ha visto aún lo nuevo. Las del mando, siempre. El
// pulsador, solo si antes no se veía el pulsador (canción nueva, o vuelve tras un rebote: el segundo toque
// de "Siguiente" caería en él); si se seguía viendo y ha cambiado porque ha pulsado otro, es una carrera y
// la pulsación vale.
export function descartaToque(accion, antes, desde, ahora) {
  if (accion === 'pulsar') return antes !== 'pulsar' && recienPintado(desde, ahora);
  return DE_PARTIDA.has(accion) && recienPintado(desde, ahora);
}

// Devuelve la función que desmonta la vista.
export function montarOpeningMovil(contenedor, c, uid, { alFallar } = {}) {
  let montada = true;
  let p = null;
  let sala = null;
  let q = queHagoOpening(null, uid);
  let mando = false; // este móvil lleva el mando de anfitrión: se pinta su panel
  let abierto = true; // el panel del mando, desplegado
  let visto = '';
  let vistoDesde = 0; // cuándo cambió la partida (el turno local de la hablada y el toque recién pintado)
  let pintada = null; // la vista pintada (q.vista)
  let antes = null; // y la que había antes del último cambio
  let marcas = []; // las partes marcadas en el mando antes de "Confirmar"
  let claveMarcas = ''; // la claveVista de esas marcas: al cambiar, se borran

  const app = document.createElement('main');
  app.className = 'pantalla-movil partida-movil opening-movil';
  contenedor.replaceChildren(app);
  const avisar = crearAviso(contenedor);
  const candado = crearCandado({
    alCaducar: () => {
      if (!montada) return;
      avisar('No ha llegado respuesta de la pantalla. Comprueba la conexión y que la pantalla sigue abierta.');
      pintar();
    },
  });

  // Lo que me queda para responder: en escrita, hasta el límite del anfitrión; en hablada, 10 s contados aquí.
  const restante = () => {
    if (q.vista !== 'mi-turno') return 0;
    if (p.modo === 'escrita') return (p.ronda.turno?.limite ?? 0) - Date.now();
    return TIEMPO_HABLADA_MS - (performance.now() - vistoDesde);
  };
  const reloj = setInterval(() => {
    const el = app.querySelector('[data-cuenta]');
    if (!el) return;
    const texto = textoCuenta(restante());
    if (el.textContent !== texto) el.textContent = texto;
  }, 250);

  function pintar() {
    if (!montada) return;
    q = queHagoOpening(p, uid);
    const ahora = p ? `${claveVista(p)}|${q.vista}` : '';
    if (ahora !== visto) {
      visto = ahora;
      vistoDesde = performance.now();
      antes = pintada;
    }
    pintada = q.vista;
    const clave = p ? claveVista(p) : '';
    if (clave !== claveMarcas) {
      claveMarcas = clave;
      marcas = [];
    }
    // Al repintar se pierde el foco: se devuelve al mismo control o, si ya no está o se ha desactivado
    // (al enviar), al título de la vista, para que no caiga al principio de la página.
    const habia = app.contains(document.activeElement);
    const foco = habia ? document.activeElement.closest('[data-a]')?.dataset : null;
    const enviando = candado.cerrado();
    app.innerHTML = htmlOpeningMovil(p, q, { enviando, cuenta: restante() })
      + (mando && sala ? htmlPanelMando(p, sala, { uid, abierto, enviando, marcas }) : '');
    if (!habia) return;
    const mismo = foco && [...app.querySelectorAll(`[data-a="${foco.a}"]`)].find((x) => x.dataset.v === foco.v);
    enfocar(mismo && !mismo.disabled ? mismo : app.querySelector('h1[tabindex]'));
  }

  // Una acción cada vez: hasta que llegue un publico nuevo (o pasen unos segundos) no se envía otra.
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

  // Expulsar no cambia la partida (no llega publico nuevo): va sin candado.
  function expulsar(d) {
    enviarAccion(c, 'expulsar', { uid: d.v }).catch((error) => {
      console.error('No se ha podido enviar: expulsar', error);
      if (montada) avisar('No se ha podido enviar. Comprueba la conexión y vuelve a intentarlo.');
    });
  }

  const acciones = {
    // La carta que dice el botón: la que se veía al pintarlo.
    pulsar: (d) => {
      if (q.vista !== 'pulsar') return;
      navigator.vibrate?.(50);
      enviar('pulsar', { carta: Number(d.carta) });
    },
    ...accionesMando(c, enviar),
    'm-expulsar': expulsar,
    // Las marcas son de este móvil: no se envían hasta "Confirmar".
    'm-marca': (d) => {
      marcas = marcas.includes(d.v) ? marcas.filter((x) => x !== d.v) : [...marcas, d.v];
      pintar();
    },
  };
  app.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-a]');
    if (!b || b.disabled || !acciones[b.dataset.a]) return;
    if (descartaToque(b.dataset.a, antes, vistoDesde, performance.now())) return;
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
    const conMando = esMando(nueva.meta, uid);
    // La sala avisa también cuando cambia quién está conectado: sin cambios en lo mío, no se repinta.
    const igual = nueva.publico === p && conMando === mando && (!mando || jugadores(nueva) === jugadores(sala));
    sala = nueva;
    if (igual) return;
    candado.llega(nueva.publico);
    p = nueva.publico;
    mando = conMando;
    pintar();
  }, (error) => { if (montada) alFallar?.(error); });

  return () => {
    montada = false;
    clearInterval(reloj);
    candado.soltar();
    soltar();
  };
}
