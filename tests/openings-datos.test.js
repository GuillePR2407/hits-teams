import { test, expect } from 'vitest';
import {
  datosNext, temasDeAnime, formasDeSaga, aplicarMedios, indiceDe, idAniList, animesDeTemporada, emparejar, consultaAniList, ordenarCatalogo,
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
test('temasDeAnime da el OP1 y el ED1 de Kimetsu con su vídeo, y no el ED2 (solo con spoiler)', () => {
  const comun = { anime: 'Kimetsu no Yaiba', ingles: 'Demon Slayer: Kimetsu no Yaiba', sinonimos: ['Blade of Demon Destruction'], anio: 2019, secuencia: 1, franquicia: 'kimetsu_no_yaiba' };
  expect(temasDeAnime(kny())).toEqual([
    { id: 9139, ...comun, cancion: 'Gurenge', artistas: ['LiSA'], tipo: 'OP',
      audio: 'https://a.animethemes.moe/KimetsuNoYaiba-OP1-NCBD1080.ogg', video: 'https://v.animethemes.moe/KimetsuNoYaiba-OP1-NCBD1080.webm' },
    { id: 9140, ...comun, cancion: 'from the edge', artistas: ['FictionJunction', 'LiSA'], tipo: 'ED',
      audio: 'https://a.animethemes.moe/KimetsuNoYaiba-ED1-NCBD1080.ogg', video: 'https://v.animethemes.moe/KimetsuNoYaiba-ED1-NCBD1080.webm' },
  ]);
});
test('el vídeo es el del mismo nodo que el audio; sin .webm, no hay vídeo', () => {
  const a = kny(); const n = op(a).entries[0].videos.nodes;
  n.unshift({ basename: 'Otro.webm', audio: { basename: 'Otro.mp3' } });
  expect(temasDeAnime(a)[0].video).toBe('https://v.animethemes.moe/KimetsuNoYaiba-OP1-NCBD1080.webm');
  const b = kny(); op(b).entries.forEach((e) => e.videos.nodes.forEach((v) => { v.basename = 'x.mp4'; }));
  expect('video' in temasDeAnime(b)[0]).toBe(false);
});
test('descarta el tema sin canción, sin .ogg, solo nsfw o spoiler, con group o de otro tipo', () => {
  const casos = [
    (t) => { t.song.title.romaji = '  '; },
    (t) => { t.entries.forEach((e) => e.videos.nodes.forEach((v) => { v.audio = null; })); },
    (t) => { t.entries.forEach((e) => { e.nsfw = true; }); },
    (t) => { t.entries.forEach((e) => { e.spoiler = true; }); },
    (t) => { t.group = { name: 'English Version' }; },
    (t) => { t.type = 'IN'; },
  ];
  for (const romper of casos) { const a = kny(); romper(op(a)); expect(temasDeAnime(a).map((t) => t.id)).toEqual([9140]); }
});
test('un tema sin intérprete en AnimeThemes se queda, con artistas vacío (P4)', () => {
  const sinStaff = kny(); op(sinStaff).song.staff = [];
  const [o] = temasDeAnime(sinStaff);
  expect([o.id, o.cancion, o.artistas]).toEqual([9139, 'Gurenge', []]);
  const compositor = kny(); op(compositor).song.staff.forEach((s) => { s.role = 'Composition'; });
  expect(temasDeAnime(compositor)[0].artistas).toEqual([]);
});
test('franquicia: la serie de AnimeThemes o, si no tiene, el slug del anime (P5)', () => {
  const a = kny(); a.series = { nodes: [{ slug: 'demon_slayer' }] };
  expect(temasDeAnime(a)[0].franquicia).toBe('demon_slayer');
  const b = kny(); b.series = { nodes: [] };
  expect(temasDeAnime(b)[0].franquicia).toBe('kimetsu_no_yaiba');
  const c = kny(); delete c.series;
  expect(temasDeAnime(c)[0].franquicia).toBe('kimetsu_no_yaiba');
});
test('sinónimos de AniList juntos con los de AnimeThemes, sin repetidos ni vacíos ni iguales al título', () => {
  const [o] = temasDeAnime(kny(), { media: { title: { english: null }, synonyms: [' KnY ', 'blade of demon destruction', '', 'Kimetsu no Yaiba', 'Demon Slayer: Kimetsu no Yaiba', 'KnY'] } });
  expect(o.sinonimos).toEqual(['Blade of Demon Destruction', 'KnY']);
});
test('ingles: sin espacios, y null si está vacío o es igual al título', () => {
  const a = kny(); a.title.english = '  Demon Slayer  ';
  expect(temasDeAnime(a)[0].ingles).toBe('Demon Slayer');
  const b = kny(); b.title.english = 'Kimetsu no Yaiba';
  expect(temasDeAnime(b)[0].ingles).toBe(null);
  const c = kny(); c.title.english = '   ';
  expect(temasDeAnime(c)[0].ingles).toBe(null);
});
test('ingles de AniList si AnimeThemes no lo trae; un sinónimo igual al título se quita', () => {
  const a = kny(); a.title.english = null; a.synonyms.push({ text: 'Kimetsu no Yaiba!' });
  const [o] = temasDeAnime(a, { media: { title: { english: 'Demon Slayer' } } });
  expect(o.ingles).toBe('Demon Slayer'); expect(o.sinonimos).toEqual(['Blade of Demon Destruction']);
});
test('formasDeSaga', () => {
  expect(formasDeSaga("JoJo's Bizarre Adventure")).toEqual(["JoJo's Bizarre Adventure", 'JoJo']);
  expect(formasDeSaga('Mobile Suit Gundam')).toEqual(['Mobile Suit Gundam', 'Gundam']);
  expect(formasDeSaga('Monogatari: Second Season')).toEqual(['Monogatari: Second Season', 'Monogatari']);
  expect(formasDeSaga('Fate')).toEqual(['Fate']);
  expect(formasDeSaga("K's: X")).toEqual(["K's: X"]);
  expect(formasDeSaga("Cat's Eye")).toEqual(["Cat's Eye"]);
  expect(formasDeSaga('Code:Breaker')).toEqual(['Code:Breaker']);
  expect(formasDeSaga('')).toEqual([]);
});
test('saga solo si hay algún nombre distinto del anime', () => {
  const a = kny(); a.title.romaji = 'JoJo no Kimyou na Bouken Part 4'; a.series.nodes[0].title.romaji = "JoJo's Bizarre Adventure";
  expect(temasDeAnime(a)[0].saga).toEqual(["JoJo's Bizarre Adventure", 'JoJo']);
  expect('saga' in temasDeAnime(kny())[0]).toBe(false);
  const b = kny(); b.series = null; expect('saga' in temasDeAnime(b)[0]).toBe(false);
});
test('aplicarMedios', () => {
  const t = (id, audio, video) => ({ id, audio, video });
  const medios = { a1: 'ok', v1: 'ok', a2: 'roto', a3: 'ok', v3: 'roto' };
  expect(aplicarMedios([t(1, 'a1', 'v1'), t(2, 'a2', 'v2'), t(3, 'a3', 'v3'), t(4, 'a4', 'v4')], medios))
    .toEqual({ temas: [t(1, 'a1', 'v1'), { id: 3, audio: 'a3' }, t(4, 'a4', 'v4')], pendientes: ['a4', 'v4'] });
});
test('ordenarCatalogo: año, anime, OP antes que ED y secuencia, sin ids repetidos', () => {
  const o = (id, anime, anio, tipo, secuencia = 1) => ({ id, anime, anio, tipo, secuencia });
  expect(ordenarCatalogo([o(3, 'B', 2015, 'OP'), o(5, 'A', 2015, 'ED'), o(1, 'A', 2015, 'OP', 2), o(2, 'A', 2015, 'OP'), o(1, 'A', 2015, 'OP', 2), o(4, 'C', 1995, 'OP')])
    .map((x) => x.id)).toEqual([4, 2, 1, 5, 3]);
});
test('indiceDe', () => {
  const t = (id, franquicia, anio, tipo, puesto) => ({ id, franquicia, anio, tipo, puesto });
  const vacio = { conocidos: [], otros: [] };
  expect(indiceDe([t(1, 'a', 2005, 'OP', 1), t(2, 'a', 2005, 'ED', 1), t(3, 'b', 2005, 'OP', 15), t(4, 'c', 1995, 'OP', 9), t(5, 'b', 2006, 'OP', 3)])).toEqual({
    franquicias: ['a', 'b', 'c'],
    anios: { 1995: { OP: { conocidos: [], otros: [2] }, ED: vacio }, 2005: { OP: { conocidos: [0], otros: [1] }, ED: { conocidos: [0], otros: [] } }, 2006: { OP: { conocidos: [1], otros: [] }, ED: vacio } },
  });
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
