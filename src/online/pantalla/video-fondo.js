// El vídeo del opening o del ending, de fondo en la pantalla al revelar: sin sonido (suena el <audio>),
// oscurecido para que la solución se lea, y al compás del audio. Es del mismo tema que el audio, así que
// van por el mismo tiempo.
//
// Sale de g.actual.video, nunca de publico: el nombre del fichero dice el anime. Antes de revelada no se
// carga nada. Los vídeos no están comprobados: si uno falla o tarda, simplemente no se ve, sin avisar.

// Cuánto (s) puede separarse el vídeo del audio antes de volver a igualarlo.
export const MARGEN_VIDEO_S = 0.3;

// El vídeo que toca en esta fase: solo en revelada.
export const videoQueToca = (g) => (g?.fase === 'revelada' ? g.actual?.video ?? null : null);

// Iguala el vídeo al audio si se ha separado más del margen. Devuelve si lo ha corregido.
export function ajustarVideo(video, audio, margen = MARGEN_VIDEO_S) {
  if (Math.abs(video.currentTime - audio.currentTime) <= margen) return false;
  video.currentTime = audio.currentTime;
  return true;
}

// Añade el <video> al contenedor, fuera del main que se repinta. Devuelve { mostrar(src), soltar() }.
export function crearVideoFondo(contenedor, audio, { crear = () => document.createElement('video') } = {}) {
  const video = crear();
  video.className = 'video-fondo';
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  contenedor.append(video);

  let puesto = null; // el src que se está mostrando (o cargando)
  let listo = false; // ya tiene la duración: se puede saltar y reproducir
  let visto = false; // ya se reproduce y se ve

  function mostrar(src) {
    if (src === puesto) return;
    puesto = null;
    listo = false;
    visto = false;
    video.classList.remove('visible');
    // Pausar no corta la descarga: sin src y con load(), sí.
    if (video.src) {
      video.pause();
      video.removeAttribute('src');
      video.load();
    }
    if (!src) return;
    puesto = src;
    video.src = src;
  }

  // Si no puede reproducirse, no se ve. El AbortError es de una pausa (la del audio) o de cambiar el src
  // antes de empezar: no es un fallo del vídeo.
  function reproducir() {
    const src = puesto;
    Promise.resolve(video.play()).catch((e) => {
      if (e?.name !== 'AbortError' && puesto === src) mostrar(null);
    });
  }

  video.addEventListener('loadedmetadata', () => {
    if (!puesto) return;
    listo = true;
    video.currentTime = audio.currentTime;
    reproducir();
  });
  video.addEventListener('playing', () => {
    if (!puesto) return;
    visto = true;
    video.classList.add('visible');
    if (audio.paused) video.pause(); // el audio se ha parado mientras cargaba
  });
  video.addEventListener('error', () => { if (puesto) mostrar(null); });

  // Mientras se ve, sigue al audio. Sin resincronizar mientras salta: lo haría una y otra vez.
  const alAvanzar = () => { if (visto && !video.seeking) ajustarVideo(video, audio); };
  const alPausar = () => { if (puesto) video.pause(); };
  const alSonar = () => {
    if (!listo) return; // aún sin la duración: loadedmetadata lo pondrá en marcha
    ajustarVideo(video, audio);
    reproducir();
  };
  audio.addEventListener('timeupdate', alAvanzar);
  audio.addEventListener('pause', alPausar);
  audio.addEventListener('play', alSonar);

  return {
    mostrar,
    soltar() {
      mostrar(null);
      audio.removeEventListener('timeupdate', alAvanzar);
      audio.removeEventListener('pause', alPausar);
      audio.removeEventListener('play', alSonar);
    },
  };
}
