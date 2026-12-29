// Móvil, partida de Adivina el opening: el pulsador de cada jugador. Qué se ve en cada momento lo decide
// opening-estado.js; aquí se pinta, se envía y se lleva el panel del mando, como en movil/partida.js. En modo
// escrita, quien tiene el turno escribe la respuesta en un formulario con sugerencias del catálogo.
import { cargarCatalogo, sugerenciasDe } from '../../juego-opening/catalogo.js';
import { sugerir } from '../../juego-opening/comparar.js';
import { opcionesValidas, PARTES, TIEMPO_HABLADA_MS } from '../../juego-opening/reglas.js';
import { crearAviso, enfocar, enviarConEnter } from '../../ui/html.js';
import { desfaseServidor, enviarAccion, escucharSala } from '../repo.js';
import { esMando } from '../sala.js';
import { claveCorrecciones, claveVista, mismoControl } from '../pantalla/opening.js';
import { recienPintado } from '../pantalla/partida.js';
import { crearCandado } from './jugada.js';
import { accionesMando, htmlPanelMando } from './mando.js';
import {
  CATEGORIA, YA_ACERTADA, datosRespuesta, debeEnviarSolo, estadoParte, htmlFormularioEscrita, htmlOpeningMovil,
  htmlSugerencias, queHagoOpening, textoCuenta,
} from './opening-estado.js';

// Las del mando que cambian la partida: todas salvo expulsar.
const DE_PARTIDA = new Set(Object.keys(accionesMando(null, () => {})).filter((a) => a !== 'm-expulsar'));

// Si un toque llega recién repintada la vista (desde: cuándo cambió; antes: la vista de antes del cambio) y
// es el segundo de un doble clic, que no vale: nadie ha visto aún lo nuevo. Las del mando, siempre. El
// pulsador, solo si antes no se veía el pulsador (canción nueva, o vuelve tras un rebote: el segundo toque
// de "Siguiente" caería en él); si se seguía viendo y ha cambiado porque ha pulsado otro, es una carrera y
// la pulsación vale. Las marcas de corregir, también si acaban de cambiar las marcas de las respuestas
// (corregidoDesde): la marca tocada ya lleva el valor contrario y el segundo toque la desharía. otraCancion: el
// último cambio ha traído otra canción; si este móvil no llegó a ver revelada (pulsar → pulsar), el pulsador
// de antes era el de la canción anterior y el toque tampoco vale.
export function descartaToque(accion, antes, desde, ahora, corregidoDesde = desde, otraCancion = false) {
  if (accion === 'pulsar') return (antes !== 'pulsar' || otraCancion) && recienPintado(desde, ahora);
  if (accion === 'm-corregir') return recienPintado(Math.max(desde, corregidoDesde), ahora);
  return DE_PARTIDA.has(accion) && recienPintado(desde, ahora);
}

// El formulario escrito es de un turno: el de esta canción, tras estas respuestas, para este jugador.
const claveTurno = (p) => `${p.numero}|${p.ronda.respuestas.length}|${p.ronda.turno?.uid}`;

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
  let corregido = ''; // claveCorrecciones de lo pintado
  let corregidoDesde = 0; // y cuándo cambió
  let pintada = null; // la vista pintada (q.vista)
  let antes = null; // y la que había antes del último cambio
  let numeroPintado = null; // la canción pintada (p.numero)
  let otraCancion = false; // y si el último cambio la ha cambiado
  let marcas = []; // las partes marcadas en el mando antes de "Confirmar"
  let claveMarcas = ''; // la claveVista de esas marcas: al cambiar, se borran
  let claveForm = ''; // la claveTurno del formulario escrito que se ve ('' sin formulario)
  let enviada = ''; // la claveTurno de la respuesta ya enviada: una sola vez por turno
  let sugerencias = null; // las del catálogo (sugerenciasDe), cuando cargue
  let pidiendo = false;
  const sugeridas = {}; // lo pintado en cada caja de sugerencias, para no repintarla si no cambia
  let pintado = { estado: '', mando: '' };
  let desfase = 0; // lo que va adelantado el servidor (desfaseServidor), para contar en su hora; 0 hasta que llegue

  const app = document.createElement('main');
  app.className = 'pantalla-movil partida-movil opening-movil';
  // Tres sitios fijos (F32): el estado, que se repinta entero; el formulario escrito, que se crea una vez por
  // turno y no se repinta, para no perder lo escrito; y el panel del mando.
  const estado = document.createElement('div');
  estado.className = 'estado-opening';
  const sitioForm = document.createElement('div');
  sitioForm.className = 'sitio-respuesta';
  const sitioMando = document.createElement('div');
  sitioMando.className = 'sitio-mando';
  app.append(estado, sitioForm, sitioMando);
  contenedor.replaceChildren(app);
  enviarConEnter(app);
  const avisar = crearAviso(contenedor);
  const candado = crearCandado({
    alCaducar: () => {
      if (!montada) return;
      avisar('No ha llegado respuesta de la pantalla. Comprueba la conexión y que la pantalla sigue abierta.');
      pintar();
    },
  });

  // Lo que me queda para responder: en escrita, hasta turno.limite, en la hora del servidor (la del anfitrión);
  // en hablada, 10 s desde que me toca, contados en este móvil.
  const restante = () => {
    if (q.vista !== 'mi-turno') return 0;
    if (p.modo === 'escrita') return (p.ronda.turno?.limite ?? 0) - (Date.now() + desfase);
    return TIEMPO_HABLADA_MS - (performance.now() - vistoDesde);
  };
  const escribiendo = () => q.vista === 'mi-turno' && p.modo === 'escrita';
  const campos = () => Object.fromEntries(PARTES.map((parte) => [parte, campo(parte)?.value ?? '']));
  const reloj = setInterval(() => {
    // Lo escrito sin enviar se envía solo al acabarse el tiempo.
    if (escribiendo() && debeEnviarSolo({ restante: restante(), campos: campos(), enviada: enviada === claveForm })) enviarRespuesta();
    const el = app.querySelector('[data-cuenta]');
    if (!el) return;
    const texto = textoCuenta(restante());
    if (el.textContent !== texto) el.textContent = texto;
  }, 250);
  desfaseServidor().then((d) => { desfase = d; }).catch((error) => console.error('No se ha podido leer la hora del servidor', error));

  // El catálogo, una vez y solo si se juega en escrita (es un trozo aparte). Si no carga, sin sugerencias.
  function cargarSugerencias() {
    if (pidiendo) return;
    pidiendo = true;
    const { desde, hasta } = opcionesValidas(sala?.meta?.opciones);
    cargarCatalogo({ desde, hasta }).then((catalogo) => {
      if (!montada) return;
      sugerencias = sugerenciasDe(catalogo);
      for (const parte of PARTES) pintarSugerencias(parte);
    }).catch((error) => console.error('No se ha podido cargar el catálogo para las sugerencias', error));
  }

  const campo = (parte) => sitioForm.querySelector(`[name="${parte}"]`);

  // Hasta 6 nombres del catálogo para lo escrito en el campo; ninguno si está desactivado o ya es ese.
  function pintarSugerencias(parte) {
    const el = campo(parte);
    const caja = sitioForm.querySelector(`[data-sugerencias="${parte}"]`);
    if (!el || !caja) return;
    const lista = sugerencias && !el.disabled
      ? sugerir(el.value ?? '', sugerencias[CATEGORIA[parte]]).filter((x) => x !== el.value) : [];
    const html = htmlSugerencias(parte, lista);
    if (sugeridas[parte] === html) return;
    sugeridas[parte] = html;
    caja.innerHTML = html;
  }

  // Con el formulario ya puesto, un publico nuevo solo cambia lo desactivado (otro ha acertado una parte, o
  // el mando la ha corregido) y las sugerencias. Lo escrito se queda.
  function ajustarFormulario() {
    for (const parte of PARTES) {
      const el = campo(parte);
      if (!el) continue;
      const como = estadoParte(p.ronda, parte);
      el.closest('.campo-escrita').hidden = como === 'oculta';
      el.disabled = como !== 'libre' || enviada === claveForm;
      el.supportingText = como === 'acertada' ? YA_ACERTADA : '';
      pintarSugerencias(parte);
    }
    const boton = sitioForm.querySelector('[type="submit"]');
    if (boton) boton.disabled = candado.cerrado() || enviada === claveForm;
  }

  function pintar() {
    if (!montada) return;
    q = queHagoOpening(p, uid);
    const ahora = p ? `${claveVista(p)}|${q.vista}` : '';
    if (ahora !== visto) {
      visto = ahora;
      vistoDesde = performance.now();
      antes = pintada;
      otraCancion = (p?.numero ?? null) !== numeroPintado;
    }
    numeroPintado = p?.numero ?? null;
    const correcciones = p ? claveCorrecciones(p) : '';
    if (correcciones !== corregido) {
      corregido = correcciones;
      corregidoDesde = performance.now();
    }
    pintada = q.vista;
    const clave = p ? claveVista(p) : '';
    if (clave !== claveMarcas) {
      claveMarcas = clave;
      marcas = [];
    }
    if (p?.modo === 'escrita') cargarSugerencias();
    // Al repintar se pierde el foco: se devuelve al mismo control o, si ya no está o se ha desactivado
    // (al enviar), al título de la vista, para que no caiga al principio de la página. En el formulario, que
    // no se repinta, se queda donde está.
    const activo = document.activeElement;
    const habia = app.contains(activo);
    const foco = habia ? activo.closest('[data-a]')?.dataset : null;

    const escribir = q.vista === 'mi-turno' && p.modo === 'escrita';
    const turno = escribir ? claveTurno(p) : '';
    const nuevo = turno !== claveForm;
    if (nuevo) {
      claveForm = turno;
      for (const parte of PARTES) delete sugeridas[parte];
      sitioForm.innerHTML = escribir ? htmlFormularioEscrita(p) : '';
    }
    if (escribir) ajustarFormulario();

    const enviando = candado.cerrado();
    const html = {
      estado: htmlOpeningMovil(p, q, { enviando, cuenta: restante() }),
      mando: mando && sala ? htmlPanelMando(p, sala, { uid, abierto, enviando, marcas }) : '',
    };
    // Solo lo que cambia: repintar el panel sin necesidad perdería un toque a medias.
    if (html.estado !== pintado.estado) estado.innerHTML = html.estado;
    if (html.mando !== pintado.mando) sitioMando.innerHTML = html.mando;
    pintado = html;

    if (nuevo && escribir) {
      enfocar(PARTES.map(campo).find((el) => el && !el.disabled && !el.closest('[hidden]')));
      return;
    }
    if (!habia || (app.contains(activo) && !activo.disabled)) return;
    const mismo = foco && [...app.querySelectorAll(`[data-a="${foco.a}"]`)].find((x) => mismoControl(x.dataset, foco));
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
      if (tipo === 'responder') enviada = ''; // no ha salido: se puede volver a enviar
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
    // Rellena el campo con la sugerencia tocada.
    sugerencia: (d) => {
      const el = campo(d.parte);
      if (!el || el.disabled) return;
      el.value = d.v;
      pintarSugerencias(d.parte);
      enfocar(el);
    },
    // Las marcas son de este móvil: no se envían hasta "Confirmar".
    'm-marca': (d) => {
      marcas = marcas.includes(d.v) ? marcas.filter((x) => x !== d.v) : [...marcas, d.v];
      pintar();
    },
  };
  app.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-a]');
    if (!b || b.disabled || !acciones[b.dataset.a]) return;
    if (descartaToque(b.dataset.a, antes, vistoDesde, performance.now(), corregidoDesde, otraCancion)) return;
    acciones[b.dataset.a](b.dataset, p);
  });
  sitioForm.addEventListener('input', (ev) => {
    if (ev.target?.localName === 'md-outlined-text-field') pintarSugerencias(ev.target.name);
  });
  // Lo escrito, una sola vez por turno: con "Enviar", Enter o solo al acabarse el tiempo (el reloj).
  function enviarRespuesta() {
    if (!p || !escribiendo() || enviada === claveForm || candado.cerrado()) return;
    enviada = claveForm;
    enviar('responder', datosRespuesta(p, campos()));
  }
  sitioForm.addEventListener('submit', (ev) => {
    ev.preventDefault();
    enviarRespuesta();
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
