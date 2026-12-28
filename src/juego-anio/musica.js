// Canciones del juego del año: cuáles entran según las opciones y su audio de muestra en iTunes.
import { cartasNecesarias } from './reglas.js';

export const filtrarCanciones = (canciones, { musica, epoca }) =>
  canciones.filter(c => (musica === 'todo' || c.lang === musica) && c.year >= Number(epoca));

// Antes de cargar el audio: si con esas opciones se puede jugar (con dos equipos, lo mínimo) y cuántos
// equipos caben como mucho. Al cargar pueden quedar menos (las que no tienen muestra). Opciones en texto o número.
export function cabida(canciones, opciones) {
  const meta = Number(opciones.meta);
  const hay = filtrarCanciones(canciones, opciones).length;
  let equipos = 0;
  while (equipos < hay && cartasNecesarias(equipos + 1, meta) <= hay) equipos++;
  const hacenFalta = cartasNecesarias(2, meta);
  return { vale: hay >= hacenFalta, hay, hacenFalta, equipos };
}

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

// Solo vuelven las que tienen audio de muestra, ya con todo lo que hace falta para jugar.
export async function cargarCanciones(lista) {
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
