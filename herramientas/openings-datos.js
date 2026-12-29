// Parseo y selección del catálogo de openings y endings. Puro: sin red ni disco (lo usa generar-openings.js).
import { esConocido } from '../src/juego-opening/filtros.js';

export const URL_AUDIO = 'https://a.animethemes.moe/';
export const URL_VIDEO = 'https://v.animethemes.moe/';
// Nombres cortos de las sagas grandes, por título de serie (romaji de AnimeThemes).
// Para revisarlos, generar-openings.js lista las series que comparten varios animes.
export const ALIAS_SAGA = {
  "JoJo's Bizarre Adventure": ['JoJo'],
  'Mobile Suit Gundam': ['Gundam'],
  'Bishoujo Senshi Sailor Moon': ['Sailor Moon'],
  'Re:Zero kara Hajimeru Isekai Seikatsu': ['Re:Zero'],
  'Shingeki no Kyojin': ['Attack on Titan'],
  'Boku no Hero Academia': ['My Hero Academia'],
  'Tensei shitara Slime Datta Ken': ['Tensura'],
  'Youkoso Jitsuryoku Shijou Shugi no Kyoushitsu e': ['Classroom of the Elite'],
  'Dungeon ni Deai wo Motomeru no wa Machigatteiru Darou ka': ['DanMachi'],
  'Kono Subarashii Sekai ni Shukufuku wo!': ['KonoSuba'],
  'Kaguya-sama wa Kokurasetai': ['Kaguya-sama'],
  'Nanatsu no Taizai': ['The Seven Deadly Sins'],
  'Enen no Shouboutai': ['Fire Force'],
  'Shokugeki no Souma': ['Food Wars'],
  'Tate no Yuusha no Nariagari': ['The Rising of the Shield Hero'],
  'Higurashi no Naku Koro ni': ['Higurashi'],
  'Hokuto no Ken': ['Fist of the North Star'],
  'Ookami to Koushinryou': ['Spice and Wolf'],
  'Sousou no Frieren': ['Frieren'],
  'Ore dake Level Up na Ken': ['Solo Leveling'],
};

// pageProps de una página HTML de Next.js (con su buildId) o de su ruta /_next/data/…json (sin buildId).
export function datosNext(texto) {
  const m = texto.match(/<script id="__NEXT_DATA__" type="application\/json"[^>]*>([\s\S]*?)<\/script>/);
  if (m) {
    const d = JSON.parse(m[1]);
    return { buildId: d.buildId ?? null, pageProps: d.props?.pageProps ?? {} };
  }
  let d = null;
  try { d = JSON.parse(texto); } catch { /* no es JSON */ }
  if (d && typeof d === 'object' && d.pageProps) return { buildId: null, pageProps: d.pageProps };
  throw new Error('Sin datos de Next.js');
}

export function animesDeTemporada(pageProps) {
  return (pageProps?.season?.anime?.nodes ?? []).map((n) => ({
    slug: n.slug, romaji: n.title?.romaji ?? '', anio: n.year, formato: n.formatLocalized,
  }));
}

export function idAniList(anime) {
  const r = (anime?.resourcesV2 ?? []).find((x) => x.site === 'ANILIST');
  const m = r?.link?.match(/anilist\.co\/anime\/(\d+)/);
  return m ? Number(m[1]) : null;
}

export function clave(texto) {
  return String(texto ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

export function emparejar(media, temporada) {
  const claves = new Set([media?.title?.romaji, media?.title?.english, ...(media?.synonyms ?? [])].map(clave).filter(Boolean));
  return temporada.filter((x) => x.formato === 'TV' && claves.has(clave(x.romaji))).map((x) => x.slug);
}

const texto = (s) => (typeof s === 'string' ? s.trim() : '');
const acaba = (s, fin) => typeof s === 'string' && s.endsWith(fin);
// El primer nodo de la entrada con audio .ogg: de él salen el audio y el vídeo.
const nodoOgg = (e) => (e.videos?.nodes ?? []).find((v) => acaba(v?.audio?.basename, '.ogg'));
const ORDEN_TIPO = { OP: 0, ED: 1 };
const porTipo = (a, b) => (ORDEN_TIPO[a.tipo] ?? 2) - (ORDEN_TIPO[b.tipo] ?? 2);

function interpretes(tema) {
  const nombres = (tema.song?.staff ?? []).filter((s) => s.role === 'Performance').map((s) => texto(s.artist?.name?.main)).filter(Boolean);
  return [...new Set(nombres)];
}

function mediosDe(tema) {
  const validas = (tema.entries ?? []).filter((e) => e.nsfw === false && e.spoiler === false && nodoOgg(e));
  if (!validas.length) return null;
  const [primera] = [...validas].sort((a, b) => (a.version ?? 1) - (b.version ?? 1));
  const nodo = nodoOgg(primera);
  const medios = { audio: URL_AUDIO + nodo.audio.basename };
  if (acaba(nodo.basename, '.webm')) medios.video = URL_VIDEO + nodo.basename;
  return medios;
}

// Los sinónimos de AnimeThemes y después los de AniList: sin espacios, sin vacíos, sin repetidos
// (por clave) y sin los que son el título o el nombre en inglés.
function sinonimosDe(anime, media, nombre, ingles) {
  const vistas = new Set([clave(nombre), clave(ingles)].filter(Boolean));
  const textos = [...(anime.synonyms ?? []).map((s) => s?.text), ...(media?.synonyms ?? [])].map(texto);
  return textos.filter((t) => { const k = clave(t); return k && !vistas.has(k) && vistas.add(k); });
}

const palabras = (s) => s.split(/\s+/).filter((p) => clave(p)).length;
// Lo de antes del separador, solo si detrás quedan dos palabras o más («Cat's Eye» y «Code:Breaker» no se cortan).
function antesDe(t, separador) {
  const m = t.match(separador);
  return m && palabras(t.slice(m.index + m[0].length)) >= 2 ? t.slice(0, m.index) : '';
}

// El título, lo de antes de 's y lo de antes de «:», más los alias. Sin repetidos ni formas muy cortas.
export function formasDeSaga(titulo) {
  const t = texto(titulo);
  const alias = Object.hasOwn(ALIAS_SAGA, t) ? ALIAS_SAGA[t] : [];
  const formas = [t, antesDe(t, /['’]s\b/), antesDe(t, /:/), ...alias].map(texto);
  const vistas = new Set();
  return formas.filter((f) => { const k = clave(f); return k.length >= 3 && !vistas.has(k) && vistas.add(k); });
}

export function temasDeAnime(anime, { media = null } = {}) {
  const nombre = texto(anime.title?.romaji);
  const ingl = texto(anime.title?.english) || texto(media?.title?.english);
  const ingles = ingl && clave(ingl) !== clave(nombre) ? ingl : null;
  const sinonimos = sinonimosDe(anime, media, nombre, ingles);
  const franquicia = anime.series?.nodes?.[0]?.slug || anime.slug;
  const propios = new Set([nombre, ingles, ...sinonimos].map(clave));
  const saga = formasDeSaga(anime.series?.nodes?.[0]?.title?.romaji ?? '').filter((f) => !propios.has(clave(f)));
  const lista = [];
  for (const t of anime.themes ?? []) {
    if (!Object.hasOwn(ORDEN_TIPO, t.type) || t.group != null) continue;
    const cancion = texto(t.song?.title?.romaji);
    const medios = mediosDe(t);
    if (!cancion || !medios) continue; // sin intérprete se queda, con artistas vacío (P4)
    lista.push({
      id: t.id, anime: nombre, ingles, sinonimos, ...(saga.length ? { saga } : {}), cancion, artistas: interpretes(t),
      anio: anime.year, tipo: t.type, secuencia: t.sequence ?? 1, franquicia, ...medios,
    });
  }
  return lista.sort((a, b) => porTipo(a, b) || a.secuencia - b.secuencia);
}

// Quita las canciones con el audio roto y el vídeo roto de las demás. Lo que no se ha comprobado va a pendientes.
export function aplicarMedios(temas, medios) {
  const pendientes = new Set();
  const quedan = [];
  for (const t of temas) {
    if (medios[t.audio] === 'roto') continue;
    if (!(t.audio in medios)) pendientes.add(t.audio);
    const copia = { ...t };
    if (t.video != null) {
      if (medios[t.video] === 'roto') delete copia.video;
      else if (!(t.video in medios)) pendientes.add(t.video);
    }
    quedan.push(copia);
  }
  return { temas: quedan, pendientes: [...pendientes] };
}

export function consultaAniList(anio, pagina = 1) {
  const query = `query ($anio: Int, $pagina: Int, $porPagina: Int) {
  Page(page: $pagina, perPage: $porPagina) {
    pageInfo { hasNextPage }
    media(seasonYear: $anio, type: ANIME, format: TV, isAdult: false, sort: POPULARITY_DESC) { id title { romaji english } synonyms }
  }
}`;
  return { query, variables: { anio, pagina, porPagina: 50 } };
}

export function ordenarCatalogo(temas) {
  const vistos = new Set();
  const unicos = temas.filter((o) => !vistos.has(o.id) && vistos.add(o.id));
  return unicos.sort((a, b) => a.anio - b.anio || a.anime.localeCompare(b.anime, 'es') || porTipo(a, b) || a.secuencia - b.secuencia);
}

// Por año y tipo, las posiciones (en franquicias) de las conocidas y de las demás. Una conocida no va en otros.
export function indiceDe(catalogo) {
  const franquicias = [...new Set(catalogo.map((o) => o.franquicia))].sort();
  const pos = new Map(franquicias.map((f, i) => [f, i]));
  const grupos = {};
  for (const o of catalogo) {
    const anio = (grupos[o.anio] ??= { OP: { conocidos: new Set(), otros: new Set() }, ED: { conocidos: new Set(), otros: new Set() } });
    const g = anio[o.tipo];
    if (!g) continue;
    (esConocido(o) ? g.conocidos : g.otros).add(pos.get(o.franquicia));
  }
  const ordenados = (s) => [...s].sort((a, b) => a - b);
  const anios = Object.fromEntries(Object.entries(grupos).map(([anio, tipos]) => [anio, Object.fromEntries(
    Object.entries(tipos).map(([tipo, { conocidos, otros }]) => [tipo, {
      conocidos: ordenados(conocidos), otros: ordenados([...otros].filter((i) => !conocidos.has(i))),
    }]),
  )]));
  return { franquicias, anios };
}
