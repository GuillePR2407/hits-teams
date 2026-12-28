// Genera ../src/juego-opening/openings.json con los openings más populares de cada año.
// Uso: node herramientas/generar-openings.js [--sin-cache]
// AniList da la popularidad; la web de AnimeThemes (sus rutas /_next/data, no su API) da los temas y el audio.
// Va despacio (1 petición por segundo a cada sitio) y guarda las respuestas en herramientas/.cache/.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  datosNext, animesDeTemporada, idAniList, emparejar, openingsDeAnime, consultaAniList, ordenarCatalogo, resumenPorEpoca,
} from './openings-datos.js';
import { EPOCAS } from '../src/juego-opening/epocas.js';

const ESPERA_PETICION_MS = 1000;
const MIN_ANIME_POR_EPOCA = 30;
const POR_ANIO = (anio) => (anio >= 2000 ? 12 : 8);
const AÑO_ACTUAL = new Date().getFullYear();
const USER_AGENT = 'Mozilla/5.0 (compatible; catalogo-openings/1.0)';
const WEB = 'https://animethemes.moe';
const ANILIST = 'https://graphql.anilist.co';
const TEMPORADAS = ['winter', 'spring', 'summer', 'fall'];
const CLASICOS = EPOCAS.clasicos ?? { desde: 1980, hasta: 1999 };

const OUT = path.join(import.meta.dirname, '..', 'src', 'juego-opening', 'openings.json');
const CACHE = path.join(import.meta.dirname, '.cache');
const SIN_CACHE = process.argv.includes('--sin-cache');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ultima = new Map(); // host → hora de la última petición

class FalloHttp extends Error {
  constructor(url, estado) { super(`HTTP ${estado} en ${url}`); this.estado = estado; }
}

// El buildId de AnimeThemes cambia al reconstruir la web: no forma parte de la clave de la caché.
let buildId = null;
const sinBuild = (url) => (buildId ? url.replace(`/_next/data/${buildId}/`, '/_next/data/_/') : url);

async function pedir(url, { metodo = 'GET', cuerpo = null, cache = true } = {}) {
  const fichero = path.join(CACHE, crypto.createHash('sha1').update(`${sinBuild(url)}\n${cuerpo ?? ''}`).digest('hex') + '.json');
  if (cache && !SIN_CACHE && fs.existsSync(fichero)) return fs.readFileSync(fichero, 'utf8');
  const host = new URL(url).host;
  for (let intento = 0; ; intento++) {
    const espera = (ultima.get(host) ?? 0) + ESPERA_PETICION_MS - Date.now();
    if (espera > 0) await sleep(espera);
    ultima.set(host, Date.now());
    const res = await fetch(url, {
      method: metodo,
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json, text/html', ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) },
      body: cuerpo,
    });
    if (res.status === 429 && host === new URL(ANILIST).host && intento < 3) {
      const s = Number(res.headers.get('retry-after')) || 60;
      console.log(`  AniList 429: espero ${s} s`);
      await sleep(s * 1000);
      continue;
    }
    if (!res.ok) throw new FalloHttp(url, res.status);
    const texto = await res.text();
    if (cache) { fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(fichero, texto); }
    return texto;
  }
}

async function leerBuildId() {
  const { buildId: id } = datosNext(await pedir(`${WEB}/`, { cache: false }));
  if (!id) throw new Error('La portada de AnimeThemes no trae buildId');
  buildId = id;
}

// Una ruta /_next/data. Si da 404, se relee el buildId una vez (la web se ha podido reconstruir);
// si no ha cambiado, la página no existe (p. ej. una temporada sin anime) y se devuelve null.
async function pedirDatos(ruta) {
  try {
    return datosNext(await pedir(`${WEB}/_next/data/${buildId}/${ruta}.json`)).pageProps;
  } catch (e) {
    if (e.estado !== 404) throw e;
    const antes = buildId;
    await leerBuildId();
    if (buildId === antes) return null;
    console.log(`  buildId nuevo: ${buildId}`);
    return datosNext(await pedir(`${WEB}/_next/data/${buildId}/${ruta}.json`)).pageProps;
  }
}

async function paginaAniList(anio, pagina) {
  const { query, variables } = consultaAniList(anio, pagina);
  const d = JSON.parse(await pedir(ANILIST, { metodo: 'POST', cuerpo: JSON.stringify({ query, variables }) }));
  if (d.errors) throw new Error(`AniList: ${JSON.stringify(d.errors)}`);
  return d.data.Page;
}

async function anio(a, { sinEmparejar, sinOp }) {
  const lista = [];
  for (const t of TEMPORADAS) lista.push(...animesDeTemporada(await pedirDatos(`year/${a}/${t}`)));
  const elegidos = [];
  const usados = new Set();
  let pagina = 1;
  let page = await paginaAniList(a, pagina);
  let media = [...page.media];
  for (let i = 0; usados.size < POR_ANIO(a); i++) {
    if (i >= media.length) {
      if (pagina >= 2 || !(page.pageInfo?.hasNextPage ?? page.media.length === 50)) break;
      page = await paginaAniList(a, ++pagina);
      media.push(...page.media);
      if (i >= media.length) break;
    }
    const m = media[i];
    let resultado = 'sin-emparejar';
    for (const slug of emparejar(m, lista)) {
      if (usados.has(slug)) continue;
      const anime = (await pedirDatos(`anime/${slug}`))?.anime;
      if (!anime) { console.log(`  404 en la página del anime ${slug} (AniList ${m.id})`); continue; }
      if (idAniList(anime) !== m.id) continue;
      const ops = openingsDeAnime(anime, { media: m });
      if (!ops.length) { resultado = 'sin-op'; continue; }
      usados.add(slug);
      elegidos.push(...ops);
      resultado = 'ok';
      break;
    }
    const linea = `${a} ${m.id} ${m.title.romaji}`;
    if (resultado === 'sin-emparejar') sinEmparejar.push(linea);
    else if (resultado === 'sin-op') sinOp.push(linea);
  }
  return { openings: elegidos, animes: usados.size };
}

async function main() {
  await leerBuildId();
  const todos = [];
  const fallos = { sinEmparejar: [], sinOp: [] };
  for (let a = 1980; a <= AÑO_ACTUAL; a++) {
    const antes = [fallos.sinEmparejar.length, fallos.sinOp.length];
    const r = await anio(a, fallos);
    todos.push(...r.openings);
    console.log(`${a}: ${r.animes} anime, ${r.openings.length} openings, ${fallos.sinEmparejar.length - antes[0]} sin emparejar, ${fallos.sinOp.length - antes[1]} sin OP válido`);
  }
  console.log(`\nNo están en AnimeThemes (sin emparejar, ${fallos.sinEmparejar.length}):`);
  for (const s of fallos.sinEmparejar) console.log(`  ${s}`);
  console.log(`\nEmparejados, pero sin ningún OP válido (${fallos.sinOp.length}):`);
  for (const s of fallos.sinOp) console.log(`  ${s}`);

  const catalogo = ordenarCatalogo(todos);
  fs.writeFileSync(OUT, '[\n' + catalogo.map((o) => '  ' + JSON.stringify(o)).join(',\n') + '\n]\n');
  const resumen = resumenPorEpoca(catalogo, { ...EPOCAS, clasicos: CLASICOS });
  console.log(`\n${catalogo.length} openings en ${path.relative(process.cwd(), OUT)}`);
  console.table(resumen);

  let codigo = 0;
  // El mínimo cuenta franquicias: una partida no repite franquicia (las secuelas cuentan como una).
  for (const [k, { franquicias }] of Object.entries(resumen)) {
    if (franquicias >= MIN_ANIME_POR_EPOCA) continue;
    if (k === 'clasicos') console.log(`Clásicos: ${franquicias} franquicias; quita 'clasicos' de EPOCAS`);
    else { console.error(`La época ${k} solo tiene ${franquicias} franquicias (mínimo ${MIN_ANIME_POR_EPOCA})`); codigo = 1; }
  }
  process.exitCode = codigo;
}

main().catch((e) => { console.error(e.message); process.exit(1); });
