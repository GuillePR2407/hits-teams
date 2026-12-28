// Pantalla de sala, sala de espera: cómo entrar (código, QR y enlace) y los equipos que se van formando.
import QRCode from 'qrcode';
import { esc, crearAviso } from '../../ui/html.js';
import { color } from '../../ui/linea.js';
import { ir } from '../../router.js';
import { escucharSala, leerPrivado } from '../repo.js';
import { puedeEmpezar, repartoEspera } from '../sala.js';

const enlaceSala = (c, extra = '') => `${location.origin}${location.pathname}#/sala/${c}${extra}`;
// Negro sobre blanco en los dos temas: es lo que mejor leen las cámaras.
const qr = (texto) => QRCode.toString(texto, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } });

function miembroHtml({ nombre, conectado }) {
  return `<li class="${conectado ? '' : 'desconectado'}"><span class="conexion" aria-hidden="true"></span>${esc(nombre)}${conectado ? '' : '<span class="visualmente-oculto"> (sin conexión)</span>'}</li>`;
}

// Devuelve la función que desmonta la vista; con ella va cargando(si), para cuando la partida la empieza
// otro (un mando): la sala de espera dice igual que se están cargando las canciones.
export function montarEsperaPantalla(contenedor, c, { alEmpezar, alFallar } = {}) {
  let montada = true;
  const enlace = enlaceSala(c);
  const app = document.createElement('main');
  app.className = 'pantalla-sala espera-pantalla';
  app.innerHTML = `
    <section class="entrar" aria-labelledby="t-entrar">
      <h1 id="t-entrar" class="headline-medium">Entrad con el móvil</h1>
      <p class="codigo-grande display-large" aria-label="Código de sala: ${[...c].join(' ')}">${[...c].map((l) => `<span aria-hidden="true">${esc(l)}</span>`).join('')}</p>
      <div class="qr qr-sala" role="img" aria-label="Código QR del enlace de la sala"></div>
      <div class="enlace">
        <a class="title-large" href="${esc(enlace)}">${esc(enlace.replace(/^https?:\/\//, ''))}</a>
        <md-outlined-button data-a="copiar">Copiar enlace</md-outlined-button>
      </div>
    </section>
    <section class="equipos-sala" aria-labelledby="t-equipos">
      <h2 id="t-equipos" class="headline-large">Equipos</h2>
      <div class="lista" aria-live="polite"></div>
      <div class="empezar">
        <md-filled-button data-a="empezar" disabled>Empezar</md-filled-button>
        <p class="nota estado-empezar"></p>
      </div>
    </section>
    <footer class="pie">
      <div class="mando">
        <md-outlined-button data-a="mando" aria-expanded="false" aria-controls="qr-mando">Llevar desde el móvil</md-outlined-button>
        <div class="mando-qr" id="qr-mando" hidden>
          <div class="qr qr-mando" role="img" aria-label="Código QR para llevar la sala desde el móvil"></div>
          <p>Escanea este código para llevar la sala desde el móvil: empezar, revelar el año, pasar el turno o jugar por un equipo, sin tocar esta pantalla.<br>Quien lo escanee manda en la sala: no lo enseñes si estáis compartiendo la pantalla.</p>
        </div>
      </div>
      <md-text-button data-a="inicio">Volver al inicio</md-text-button>
    </footer>`;
  contenedor.replaceChildren(app);
  const avisar = crearAviso(app);
  const lista = app.querySelector('.lista');
  const empezar = app.querySelector('[data-a="empezar"]');
  const estadoEmpezar = app.querySelector('.estado-empezar');

  qr(enlace).then((svg) => { if (montada) app.querySelector('.qr-sala').innerHTML = svg; })
    .catch((e) => console.error('No se ha podido dibujar el QR', e));
  // El token del mando solo lo puede leer el anfitrión, que es esta pantalla.
  leerPrivado(c)
    .then(({ tokenMando }) => (tokenMando ? qr(enlaceSala(c, `?mando=${encodeURIComponent(tokenMando)}`)) : ''))
    .then((svg) => {
      if (!montada) return;
      if (svg) app.querySelector('.qr-mando').innerHTML = svg;
      else app.querySelector('.mando').hidden = true;
    })
    .catch((e) => {
      console.error('No se ha podido leer el mando de la sala', e);
      if (montada) app.querySelector('.mando').hidden = true;
    });

  let cargando = false; // la ha empezado esta pantalla
  let cargandoFuera = false; // el anfitrión la está empezando, la empiece quien la empiece
  function pintar(sala) {
    const { equipos, sinEquipo } = repartoEspera(sala.equipos, sala.jugadores);
    const listo = puedeEmpezar(equipos);
    const html = equipos.map((e, i) => `
      <article class="equipo${e.miembros.length ? '' : ' vacio'}" style="${color(i)}">
        <h3 class="headline-medium">${esc(e.nombre)}</h3>
        ${e.miembros.length ? `<ul class="miembros">${e.miembros.map(miembroHtml).join('')}</ul>` : '<p class="nota">Sin jugadores todavía</p>'}
      </article>`).join('');
    lista.innerHTML = `
      ${html || '<p class="title-large vacio-sala">Todavía no hay equipos. Cread uno desde el móvil, o uno para cada uno si jugáis en solitario.</p>'}
      ${sinEquipo.length ? `<div class="sin-equipo"><h3 class="title-large">Eligiendo equipo</h3><ul class="miembros">${sinEquipo.map(miembroHtml).join('')}</ul></div>` : ''}`;
    const carga = cargando || cargandoFuera;
    empezar.disabled = !listo || carga;
    estadoEmpezar.textContent = carga ? 'Cargando canciones…' : listo ? '' : 'Hacen falta al menos dos equipos con jugadores.';
  }

  let ultima = null;
  const soltar = escucharSala(c, (sala) => {
    ultima = sala;
    if (montada) pintar(sala);
  }, (error) => { if (montada) alFallar?.(error); });

  app.addEventListener('click', async (ev) => {
    const a = ev.target.closest('[data-a]')?.dataset.a;
    if (a === 'inicio') ir('#/');
    else if (a === 'empezar' && !empezar.disabled) {
      cargando = true;
      if (ultima) pintar(ultima);
      try {
        await alEmpezar?.();
      } finally {
        cargando = false;
        if (montada && ultima) pintar(ultima);
      }
    }
    else if (a === 'mando') {
      // El QR del mando da el control de la sala: solo se enseña al pedirlo (la pantalla puede estar en un
      // directo de Discord).
      const boton = app.querySelector('[data-a="mando"]');
      const qrMando = app.querySelector('.mando-qr');
      qrMando.hidden = !qrMando.hidden;
      boton.setAttribute('aria-expanded', String(!qrMando.hidden));
      boton.textContent = qrMando.hidden ? 'Llevar desde el móvil' : 'Ocultar el código';
    }
    else if (a === 'copiar') {
      try {
        await navigator.clipboard.writeText(enlace);
        avisar('Enlace copiado');
      } catch {
        avisar('No se ha podido copiar. Selecciona el enlace y cópialo a mano.');
      }
    }
  });

  const desmontar = () => {
    montada = false;
    soltar();
  };
  desmontar.cargando = (si) => {
    cargandoFuera = si;
    if (montada && ultima) pintar(ultima);
  };
  return desmontar;
}
