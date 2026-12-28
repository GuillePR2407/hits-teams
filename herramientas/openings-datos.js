// Parseo y selección del catálogo de openings. Puro: sin red ni disco (lo usa generar-openings.js).

export const URL_AUDIO = 'https://a.animethemes.moe/';
export const MAX_OP_POR_ANIME = 2;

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
const ogg = (e) => (e.videos?.nodes ?? []).map((v) => v?.audio?.basename).find((b) => typeof b === 'string' && b.endsWith('.ogg'));

function interpretes(tema) {
  const nombres = (tema.song?.staff ?? []).filter((s) => s.role === 'Performance').map((s) => texto(s.artist?.name?.main)).filter(Boolean);
  return [...new Set(nombres)];
}

function audioDe(tema) {
  const validas = (tema.entries ?? []).filter((e) => e.nsfw === false && e.spoiler === false && ogg(e));
  if (!validas.length) return null;
  const [primera] = [...validas].sort((a, b) => (a.version ?? 1) - (b.version ?? 1));
  return URL_AUDIO + ogg(primera);
}

// Los sinónimos de AnimeThemes y después los de AniList: sin espacios, sin vacíos, sin repetidos
// (por clave) y sin los que son el título o el nombre en inglés.
function sinonimosDe(anime, media, nombre, ingles) {
  const vistas = new Set([clave(nombre), clave(ingles)].filter(Boolean));
  const textos = [...(anime.synonyms ?? []).map((s) => s?.text), ...(media?.synonyms ?? [])].map(texto);
  return textos.filter((t) => { const k = clave(t); return k && !vistas.has(k) && vistas.add(k); });
}

export function openingsDeAnime(anime, { media = null, max = MAX_OP_POR_ANIME } = {}) {
  const nombre = texto(anime.title?.romaji);
  const ingl = texto(anime.title?.english) || texto(media?.title?.english);
  const ingles = ingl && clave(ingl) !== clave(nombre) ? ingl : null;
  const sinonimos = sinonimosDe(anime, media, nombre, ingles);
  const franquicia = anime.series?.nodes?.[0]?.slug || anime.slug;
  const lista = [];
  for (const t of anime.themes ?? []) {
    if (t.type !== 'OP' || t.group != null) continue;
    const cancion = texto(t.song?.title?.romaji);
    const artistas = interpretes(t);
    const audio = audioDe(t);
    if (!cancion || !audio) continue; // sin intérprete se queda, con artistas vacío (P4)
    lista.push({ id: t.id, anime: nombre, ingles, sinonimos, cancion, artistas, anio: anime.year, secuencia: t.sequence ?? 1, audio, franquicia });
  }
  return lista.sort((a, b) => a.secuencia - b.secuencia).slice(0, max);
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

export function ordenarCatalogo(openings) {
  const vistos = new Set();
  const unicos = openings.filter((o) => !vistos.has(o.id) && vistos.add(o.id));
  return unicos.sort((a, b) => a.anio - b.anio || a.anime.localeCompare(b.anime, 'es') || a.secuencia - b.secuencia);
}

export function resumenPorEpoca(catalogo, epocas) {
  return Object.fromEntries(Object.entries(epocas).map(([k, { desde, hasta }]) => {
    const de = catalogo.filter((o) => o.anio >= desde && o.anio <= hasta);
    return [k, { openings: de.length, animes: new Set(de.map((o) => o.anime)).size, franquicias: new Set(de.map((o) => o.franquicia)).size }];
  }));
}
