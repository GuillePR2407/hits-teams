// Genera el catálogo de Adivina el opening: ../src/juego-opening/anios/AAAA.json (un archivo por año, con
// los openings y endings de los animes más populares) e ../src/juego-opening/indice.json.
// Uso: node herramientas/generar-openings.js [--sin-cache]
//      node herramientas/generar-openings.js --anotar <resultado.json>
// AniList da la popularidad; la web de AnimeThemes (sus rutas /_next/data, no su API) da los temas y el audio.
// Va despacio (1 petición por segundo a cada sitio) y guarda las respuestas en herramientas/.cache/.
// a.animethemes.moe y v.animethemes.moe dan 403 fuera del navegador: medios.json guarda qué audio y vídeo
// funcionan ('ok' | 'roto'). Lo que falta va a medios-pendientes.json, que se comprueba abriendo
// herramientas/comprobar-medios.html con npm run dev, y su resultado se junta con --anotar.
// Los vídeos (.webm) no se verifican: v.animethemes.moe limita las peticiones y casi todos dan error en la
// comprobación en bloque, aunque cargan al reintentar. Se anotan como 'ok' a mano en el resultado antes de
// --anotar; en la partida, un vídeo que falla al revelar no se ve y no pasa nada más.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  datosNext, animesDeTemporada, idAniList, emparejar, temasDeAnime, aplicarMedios, consultaAniList, ordenarCatalogo, indiceDe,
} from './openings-datos.js';
import { AÑO_ACTUAL, AÑO_MIN, contarFranquicias } from '../src/juego-opening/filtros.js';

const ESPERA_PETICION_MS = 1000;
const MIN_FRANQUICIAS = 30;
const POR_ANIO = (anio) => (anio >= 2000 ? 20 : 10);
// Los dos rangos que tienen que dar partida: los de por defecto y los clásicos.
const MINIMOS = [
  { nombre: 'por defecto (2000–hoy, OP, conocidos)', filtros: { desde: 2000, hasta: AÑO_ACTUAL, tipos: 'op', popularidad: 'conocidos' } },
  { nombre: 'clásicos (1980–1999, OP, todos)', filtros: { desde: 1980, hasta: 1999, tipos: 'op', popularidad: 'todos' } },
];
const USER_AGENT = 'Mozilla/5.0 (compatible; catalogo-openings/1.0)';
const WEB = 'https://animethemes.moe';
const ANILIST = 'https://graphql.anilist.co';
const TEMPORADAS = ['winter', 'spring', 'summer', 'fall'];

const CATALOGO = path.join(import.meta.dirname, '..', 'src', 'juego-opening');
const ANIOS = path.join(CATALOGO, 'anios');
const INDICE = path.join(CATALOGO, 'indice.json');
const MEDIOS = path.join(import.meta.dirname, 'medios.json');
const PENDIENTES = path.join(import.meta.dirname, 'medios-pendientes.json');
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

// Los animes más populares del año (POR_ANIO), cada uno con todas sus canciones y su puesto en el año.
async function anio(a, medios, { sinEmparejar, sinTemas, pendientes }) {
  const lista = [];
  for (const t of TEMPORADAS) lista.push(...animesDeTemporada(await pedirDatos(`year/${a}/${t}`)));
  const temas = [];
  const series = [];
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
      const r = aplicarMedios(temasDeAnime(anime, { media: m }), medios);
      r.pendientes.forEach((url) => pendientes.add(url));
      if (!r.temas.length) { resultado = 'sin-temas'; continue; }
      usados.add(slug);
      temas.push(...r.temas.map((t) => ({ ...t, puesto: usados.size })));
      series.push(anime.series?.nodes?.[0]?.title?.romaji ?? null);
      resultado = 'ok';
      break;
    }
    const linea = `${a} ${m.id} ${m.title.romaji}`;
    if (resultado === 'sin-emparejar') sinEmparejar.push(linea);
    else if (resultado === 'sin-temas') sinTemas.push(linea);
  }
  return { temas, series, animes: usados.size };
}

const leerJson = (fichero, siNo) => (fs.existsSync(fichero) ? JSON.parse(fs.readFileSync(fichero, 'utf8')) : siNo);
const conClavesOrdenadas = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
const escribirMedios = (medios) => fs.writeFileSync(MEDIOS, JSON.stringify(conClavesOrdenadas(medios), null, 2) + '\n');

// Junta en medios.json el resultado de comprobar-medios.html ({ [url]: 'ok' | 'roto' }). Sin red.
function anotar(fichero) {
  if (!fichero) throw new Error('Uso: node herramientas/generar-openings.js --anotar <resultado.json>');
  const resultado = JSON.parse(fs.readFileSync(fichero, 'utf8'));
  const malas = Object.entries(resultado).filter(([url, v]) => !/^https:\/\//.test(url) || (v !== 'ok' && v !== 'roto'));
  if (malas.length) throw new Error(`El resultado tiene ${malas.length} entradas que no son { url: 'ok' | 'roto' }`);
  const medios = { ...leerJson(MEDIOS, {}), ...resultado };
  escribirMedios(medios);
  const rotas = Object.values(resultado).filter((v) => v === 'roto').length;
  console.log(`${Object.keys(resultado).length} URL anotadas (${rotas} rotas); medios.json tiene ${Object.keys(medios).length}`);
}

function escribirCatalogo(catalogo) {
  fs.mkdirSync(ANIOS, { recursive: true });
  for (const f of fs.readdirSync(ANIOS)) if (f.endsWith('.json')) fs.rmSync(path.join(ANIOS, f));
  const porAnio = Map.groupBy(catalogo, (o) => o.anio);
  for (const [a, temas] of porAnio) {
    fs.writeFileSync(path.join(ANIOS, `${a}.json`), '[\n' + temas.map((o) => '  ' + JSON.stringify(o)).join(',\n') + '\n]\n');
  }
  fs.writeFileSync(INDICE, JSON.stringify(indiceDe(catalogo)) + '\n');
  fs.rmSync(PENDIENTES, { force: true });
}

async function main() {
  const i = process.argv.indexOf('--anotar');
  if (i >= 0) return anotar(process.argv[i + 1]);

  const medios = leerJson(MEDIOS, {});
  await leerBuildId();
  const todos = [];
  const series = [];
  const animes = new Map(); // año → animes que han entrado
  const fallos = { sinEmparejar: [], sinTemas: [], pendientes: new Set() };
  for (let a = AÑO_MIN; a <= AÑO_ACTUAL; a++) {
    const antes = [fallos.sinEmparejar.length, fallos.sinTemas.length];
    const r = await anio(a, medios, fallos);
    todos.push(...r.temas);
    series.push(...r.series);
    animes.set(a, r.animes);
    console.log(`${a}: ${r.animes} anime, ${r.temas.length} canciones, ${fallos.sinEmparejar.length - antes[0]} sin emparejar, ${fallos.sinTemas.length - antes[1]} sin canciones válidas`);
  }
  console.log(`\nNo están en AnimeThemes (sin emparejar, ${fallos.sinEmparejar.length}):`);
  for (const s of fallos.sinEmparejar) console.log(`  ${s}`);
  console.log(`\nEmparejados, pero sin ninguna canción válida (${fallos.sinTemas.length}):`);
  for (const s of fallos.sinTemas) console.log(`  ${s}`);

  // Para revisar ALIAS_SAGA: las series que comparten dos animes o más, de mayor a menor.
  const porSerie = Map.groupBy(series.filter(Boolean), (t) => t);
  const compartidas = [...porSerie].map(([t, l]) => [t, l.length]).filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'));
  console.log(`\nSeries con dos animes o más (${compartidas.length}):`);
  for (const [t, n] of compartidas) console.log(`  ${n}  ${t}`);

  if (fallos.pendientes.size) {
    fs.writeFileSync(PENDIENTES, JSON.stringify([...fallos.pendientes], null, 2) + '\n');
    console.log(`\nFaltan ${fallos.pendientes.size} URL por comprobar: abre herramientas/comprobar-medios.html`);
    process.exitCode = 2;
    return;
  }

  const catalogo = ordenarCatalogo(todos);
  escribirCatalogo(catalogo);
  const indice = indiceDe(catalogo);
  const tabla = {};
  for (const [a, n] of animes) {
    const del = catalogo.filter((o) => o.anio === a);
    if (n || del.length) tabla[a] = { anime: n, OP: del.filter((o) => o.tipo === 'OP').length, ED: del.filter((o) => o.tipo === 'ED').length };
  }
  console.log(`\n${catalogo.length} canciones (${catalogo.filter((o) => o.tipo === 'OP').length} OP, ${catalogo.filter((o) => o.tipo === 'ED').length} ED) en ${path.relative(process.cwd(), ANIOS)}`);
  console.table(tabla);

  let codigo = 0;
  // El mínimo cuenta franquicias: una partida no repite franquicia (las secuelas cuentan como una).
  for (const { nombre, filtros } of MINIMOS) {
    const n = contarFranquicias(indice, filtros);
    if (n >= MIN_FRANQUICIAS) console.log(`${nombre}: ${n} franquicias`);
    else { console.error(`${nombre}: solo ${n} franquicias (mínimo ${MIN_FRANQUICIAS})`); codigo = 1; }
  }
  process.exitCode = codigo;
}

main().catch((e) => { console.error(e.message); process.exit(1); });
