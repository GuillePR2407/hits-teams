import { test, expect } from 'vitest';
import {
  datosNext, openingsDeAnime, idAniList, animesDeTemporada, emparejar, consultaAniList, ordenarCatalogo, resumenPorEpoca,
} from '../herramientas/openings-datos.js';
import anime from './fixtures/animethemes-anime.json';
import temporada from './fixtures/animethemes-temporada.json';
import anilist from './fixtures/anilist-anio.json';

const kny = () => structuredClone(anime.pageProps.anime);
const op = (a) => a.themes.find((t) => t.type === 'OP');

test('datosNext lee el HTML y la ruta de datos', () => {
  const html = `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ buildId: 'abc', props: { pageProps: { x: 1 } } })}</script></html>`;
  expect(datosNext(html)).toEqual({ buildId: 'abc', pageProps: { x: 1 } });
  expect(datosNext(JSON.stringify({ pageProps: { x: 2 }, __N_SSG: true }))).toEqual({ buildId: null, pageProps: { x: 2 } });
  expect(() => datosNext('<html></html>')).toThrow('Sin datos de Next.js');
});
test('openingsDeAnime da el OP1 de Kimetsu con la forma del catálogo y sin los ED', () => {
  expect(openingsDeAnime(kny())).toEqual([{
    id: 9139, anime: 'Kimetsu no Yaiba', ingles: 'Demon Slayer: Kimetsu no Yaiba', sinonimos: ['Blade of Demon Destruction'],
    cancion: 'Gurenge', artistas: ['LiSA'], anio: 2019, secuencia: 1,
    audio: 'https://a.animethemes.moe/KimetsuNoYaiba-OP1-NCBD1080.ogg', franquicia: 'kimetsu_no_yaiba',
  }]);
});
test('descarta el OP sin canción, sin .ogg, solo con entradas nsfw o spoiler, o con group', () => {
  const casos = [
    (t) => { t.song.title.romaji = '  '; },
    (t) => { t.entries.forEach((e) => e.videos.nodes.forEach((v) => { v.audio = null; })); },
    (t) => { t.entries.forEach((e) => { e.nsfw = true; }); },
    (t) => { t.entries.forEach((e) => { e.spoiler = true; }); },
    (t) => { t.group = { name: 'English Version' }; },
  ];
  for (const romper of casos) { const a = kny(); romper(op(a)); expect(openingsDeAnime(a)).toEqual([]); }
});
test('un OP sin intérprete en AnimeThemes se queda, con artistas vacío (P4)', () => {
  const sinStaff = kny(); op(sinStaff).song.staff = [];
  expect(openingsDeAnime(sinStaff).map((o) => [o.id, o.cancion, o.artistas])).toEqual([[9139, 'Gurenge', []]]);
  const compositor = kny(); op(compositor).song.staff.forEach((s) => { s.role = 'Composition'; });
  expect(openingsDeAnime(compositor)[0].artistas).toEqual([]);
});
test('franquicia: la serie de AnimeThemes o, si no tiene, el slug del anime (P5)', () => {
  const a = kny(); a.series = { nodes: [{ slug: 'demon_slayer' }] };
  expect(openingsDeAnime(a)[0].franquicia).toBe('demon_slayer');
  const b = kny(); b.series = { nodes: [] };
  expect(openingsDeAnime(b)[0].franquicia).toBe('kimetsu_no_yaiba');
  const c = kny(); delete c.series;
  expect(openingsDeAnime(c)[0].franquicia).toBe('kimetsu_no_yaiba');
});
test('sinónimos de AniList juntos con los de AnimeThemes, sin repetidos ni vacíos ni iguales al título', () => {
  const [o] = openingsDeAnime(kny(), { media: { title: { english: null }, synonyms: [' KnY ', 'blade of demon destruction', '', 'Kimetsu no Yaiba', 'Demon Slayer: Kimetsu no Yaiba', 'KnY'] } });
  expect(o.sinonimos).toEqual(['Blade of Demon Destruction', 'KnY']);
});
test('ingles: sin espacios, y null si está vacío o es igual al título', () => {
  const a = kny(); a.title.english = '  Demon Slayer  ';
  expect(openingsDeAnime(a)[0].ingles).toBe('Demon Slayer');
  const b = kny(); b.title.english = 'Kimetsu no Yaiba';
  expect(openingsDeAnime(b)[0].ingles).toBe(null);
  const c = kny(); c.title.english = '   ';
  expect(openingsDeAnime(c)[0].ingles).toBe(null);
});
test('como mucho MAX_OP_POR_ANIME, por secuencia', () => {
  const a = kny();
  const otro = (id, sequence) => ({ ...structuredClone(op(a)), id, sequence });
  a.themes.push(otro(9301, 3), otro(9300, 2));
  expect(openingsDeAnime(a).map((o) => [o.id, o.secuencia])).toEqual([[9139, 1], [9300, 2]]);
  expect(openingsDeAnime(a, { max: 3 }).map((o) => o.id)).toEqual([9139, 9300, 9301]);
});
test('ingles de AniList si AnimeThemes no lo trae; un sinónimo igual al título se quita', () => {
  const a = kny(); a.title.english = null; a.synonyms.push({ text: 'Kimetsu no Yaiba!' });
  const [o] = openingsDeAnime(a, { media: { title: { english: 'Demon Slayer' } } });
  expect(o.ingles).toBe('Demon Slayer'); expect(o.sinonimos).toEqual(['Blade of Demon Destruction']);
});
test('idAniList', () => {
  expect(idAniList(kny())).toBe(101922);
  expect(idAniList({ resourcesV2: [{ site: 'MAL', link: 'https://myanimelist.net/anime/38000' }] })).toBe(null);
});
test('animesDeTemporada y emparejar', () => {
  const lista = animesDeTemporada(temporada.pageProps);
  expect(lista).toHaveLength(3);
  expect(lista).toContainEqual({ slug: 'kimetsu_no_yaiba', romaji: 'Kimetsu no Yaiba', anio: 2019, formato: 'TV' });
  const media = anilist.data.Page.media.find((m) => m.id === 101922);
  expect(emparejar(media, lista)).toEqual(['kimetsu_no_yaiba']);
  expect(emparejar({ title: { romaji: 'Kimetsu no Yaiba!!', english: null }, synonyms: [] }, lista)).toEqual(['kimetsu_no_yaiba']);
  expect(emparejar({ title: { romaji: 'Nada', english: null }, synonyms: [] }, lista)).toEqual([]);
  const noTv = lista.find((x) => x.formato !== 'TV');
  expect(emparejar({ title: { romaji: noTv.romaji, english: null }, synonyms: [] }, lista)).toEqual([]);
});
test('consultaAniList', () => {
  const { query, variables } = consultaAniList(2019, 2);
  expect(variables).toEqual({ anio: 2019, pagina: 2, porPagina: 50 });
  expect(query).toContain('sort: POPULARITY_DESC'); expect(query).toContain('format: TV');
});
test('ordenarCatalogo y resumenPorEpoca', () => {
  const o = (id, anime, anio, secuencia = 1) => ({ id, anime, anio, secuencia, franquicia: anime === 'C' ? 'B' : anime });
  const cat = ordenarCatalogo([o(3, 'B', 2015), o(1, 'A', 2015, 2), o(2, 'A', 2015), o(1, 'A', 2015, 2), o(4, 'C', 1995)]);
  expect(cat.map((x) => x.id)).toEqual([4, 2, 1, 3]);
  const r = resumenPorEpoca(cat, { '2010s': { desde: 2010, hasta: 2019 }, clasicos: { desde: 1980, hasta: 1999 } });
  expect(r).toEqual({ '2010s': { openings: 3, animes: 2, franquicias: 2 }, clasicos: { openings: 1, animes: 1, franquicias: 1 } });
});
