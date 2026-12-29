// La música de las pantallas que mira todo el grupo ("Jugar aquí" y la pantalla de sala): el <audio>, la
// capa "Toca para activar el sonido" si el navegador lo bloquea, el disco que lo muestra y, en la pantalla de
// sala, la barra de volumen.
import { intentarReproducir } from './audio.js';
import { color } from './linea.js';
import { aplicarVolumen, guardarVolumen, htmlVolumen, leerVolumen } from './volumen.js';

// Añade el audio y la capa al contenedor. alError: no se ha podido reproducir (no es un bloqueo).
// conVolumen: añade también la barra de volumen, fuera de lo que se repinta.
export function crearReproductor(contenedor, { alError = () => {}, conVolumen = false } = {}) {
  const audio = document.createElement('audio');
  audio.preload = 'auto';
  const capa = document.createElement('button');
  capa.className = 'activar-sonido';
  capa.hidden = true;
  capa.innerHTML = '<span class="headline-large">Toca para activar el sonido</span>';
  contenedor.append(audio, capa);
  if (conVolumen) {
    const volumen = leerVolumen();
    aplicarVolumen(audio, volumen);
    contenedor.insertAdjacentHTML('beforeend', htmlVolumen(volumen));
    contenedor.lastElementChild.querySelector('[data-volumen]')
      .addEventListener('input', (ev) => aplicarVolumen(audio, guardarVolumen(ev.target.value)));
  }

  const sonar = () => intentarReproducir(audio, () => { capa.hidden = false; }, alError);
  capa.addEventListener('click', () => { capa.hidden = true; sonar(); });

  return {
    audio,
    sonar,
    // Cambia de canción, parada (sin src si no hay ninguna).
    poner(src) {
      audio.pause();
      if (src) audio.src = src;
      else audio.removeAttribute('src');
    },
    alternar() {
      if (!audio.paused) return audio.pause();
      sonar();
    },
    // pintar() en cada cambio del audio, para el disco y la barra de progreso.
    alCambiar(pintar) {
      ['play', 'pause', 'ended', 'timeupdate', 'emptied'].forEach((ev) => audio.addEventListener(ev, pintar));
    },
    parar() {
      audio.pause();
      capa.hidden = true;
    },
  };
}

// El disco suena con el color del equipo en turno (su índice en g.equipos).
export const htmlDisco = (equipo) => `<button class="disco" data-a="audio" style="${color(equipo)}"><span><svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg></span></button>`;

export const htmlEscucha = (equipo, titulo, nota) => `<section class="escucha">${htmlDisco(equipo)}<div class="texto">
      <h2 class="headline-large">${titulo}</h2>
      <div class="progreso"><i></i></div>
      <p class="nota">${nota}</p></div></section>`;

// Pone el disco y la barra de progreso de `raiz` al día con el audio.
export function pintarDisco(raiz, audio) {
  const d = raiz.querySelector('.disco');
  if (!d) return;
  const suena = !audio.paused;
  d.classList.toggle('suena', suena);
  d.setAttribute('aria-label', suena ? 'Pausar canción' : 'Reproducir canción');
  d.querySelector('path').setAttribute('d', suena ? 'M5 3h5v18H5zM14 3h5v18h-5z' : 'M6 3l15 9-15 9z');
  const p = raiz.querySelector('.progreso i');
  if (p) p.style.width = `${audio.duration ? (audio.currentTime / audio.duration) * 100 : 0}%`;
}
