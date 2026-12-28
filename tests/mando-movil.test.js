import { describe, expect, test, vi } from 'vitest';
import * as R from '../src/juego-anio/reglas.js';
import { CANCIONES } from '../src/juego-anio/canciones.js';
import { aPublico } from '../src/online/partida-anio.js';
import { accionesMando, equipoJugadoPor, htmlPanelMando } from '../src/online/movil/mando.js';
import { htmlCuerpoMandoOpening, marcasDe } from '../src/online/movil/mando-opening.js';
import { aPublico as publicoOpening, crearPartida, pasarTiempo, procesarAccion } from '../src/online/partida-opening.js';
import { datosCorregir, datosPuntuar, htmlOpening } from '../src/online/pantalla/opening.js';

const partida = () => R.crear({
  equipos: [{ id: 'e0', nombre: 'Azules' }, { id: 'e1', nombre: 'Rojos' }],
  meta: 5,
  canciones: CANCIONES.map((c) => ({ ...c, audio: `https://audio/${c.id}` })),
}, () => 0.5);
const publico = (g) => JSON.parse(JSON.stringify({ ...aPublico(g), rechazados: [] }));
const sala = (estado = 'jugando', jugadores = {
  m1: { nombre: 'Ana', equipo: 'e0', conectado: true },
  u2: { nombre: 'Bea', equipo: 'e1', conectado: true },
}) => ({
  meta: { anfitrion: 'host', mandos: { m1: true }, estado },
  equipos: { e0: { nombre: 'Azules' }, e1: { nombre: 'Rojos' } },
  jugadores,
});
const botones = (html) => [...html.matchAll(/data-a="(m-[a-z-]+)"/g)].map((m) => m[1]);
const yo = { uid: 'm1', equipo: 'e0' };

describe('panel del mando', () => {
  test('es un panel plegable "Anfitrión", abierto o cerrado', () => {
    const html = htmlPanelMando(null, sala('espera'), yo);
    expect(html).toMatch(/<details class="panel-mando" open>/);
    expect(html).toContain('<summary');
    expect(html).toContain('Anfitrión');
    expect(htmlPanelMando(null, sala('espera'), { ...yo, abierto: false })).not.toMatch(/<details[^>]*open/);
  });

  test('en la sala de espera: Empezar, solo con dos equipos con jugadores', () => {
    const lista = htmlPanelMando(null, sala('espera'), yo);
    expect(botones(lista)).toContain('m-empezar');
    expect(lista).toMatch(/data-a="m-empezar"(?![^>]*disabled)/);
    const solo = htmlPanelMando(null, sala('espera', { m1: { nombre: 'Ana', equipo: 'e0' } }), yo);
    expect(solo).toMatch(/data-a="m-empezar"[^>]*disabled/);
    expect(botones(lista)).not.toContain('m-pasar');
  });

  test('colocar: Pasar turno y Jugar por los otros equipos, no Revelar', () => {
    const html = htmlPanelMando(publico(partida()), sala(), yo);
    expect(botones(html)).toEqual(expect.arrayContaining(['m-pasar', 'm-jugar-por']));
    expect(html).toMatch(/data-a="m-pasar"(?![^>]*disabled)/);
    expect(botones(html)).not.toContain('m-revelar');
    expect(botones(html)).not.toContain('m-empezar');
    expect(html).toContain('Jugar por Rojos');
    expect(html).not.toContain('Jugar por Azules'); // mi equipo
  });

  test('retos: Revelar; Pasar turno sigue ahí pero no se puede', () => {
    const g = partida();
    R.confirmar(g, 0);
    const html = htmlPanelMando(publico(g), sala(), yo);
    expect(botones(html)).toContain('m-revelar');
    expect(html).toMatch(/data-a="m-pasar"[^>]*disabled/);
  });

  test('revelada: Sí / No al título y artista del equipo en turno', () => {
    const g = partida();
    R.confirmar(g, 0);
    R.revelar(g);
    const html = htmlPanelMando(publico(g), sala(), yo);
    expect(html).toContain('¿Azules dijo bien el título y el artista?');
    expect(html).toMatch(/data-a="m-acierto" data-v="1"/);
    expect(html).toMatch(/data-a="m-acierto" data-v="0"/);
    expect(botones(html)).not.toContain('m-revelar');
  });

  test('jugando por otro equipo: lo dice y deja volver al mío', () => {
    const html = htmlPanelMando(publico(partida()), sala(), { ...yo, jugandoPor: 'e1' });
    expect(html).toContain('Juegas por <b>Rojos</b>');
    expect(html).toMatch(/data-a="m-jugar-por" data-v=""/);
    expect(html).not.toContain('Jugar por Rojos');
  });

  test('con el candado cerrado, los botones de la partida se desactivan', () => {
    const html = htmlPanelMando(publico(partida()), sala(), { ...yo, enviando: true });
    expect(html).toMatch(/data-a="m-pasar"[^>]*disabled/);
  });

  test('final: sin acciones de partida', () => {
    const g = partida();
    g.fase = 'final';
    g.ganador = 0;
    const html = htmlPanelMando(publico(g), sala('final'), yo);
    expect(botones(html).filter((b) => b !== 'm-expulsar')).toEqual([]);
  });

  test('lista de jugadores con Expulsar, sin mí; los nombres van escapados', () => {
    const s = sala('espera', {
      m1: { nombre: 'Ana', equipo: 'e0' },
      u2: { nombre: '<b>Bea</b>', equipo: 'e1' },
    });
    const html = htmlPanelMando(null, s, yo);
    expect(html).toMatch(/data-a="m-expulsar" data-v="u2"/);
    expect(html).not.toMatch(/data-a="m-expulsar" data-v="m1"/);
    expect(html).toContain('&lt;b&gt;Bea&lt;/b&gt;');
    expect(html).not.toContain('<b>Bea</b>');
  });

  test('panel del mando en la espera del opening: Empezar con un jugador', () => {
    const sala = { meta: { juego: 'opening', estado: 'espera', anfitrion: 'h' }, equipos: null, jugadores: { u1: { nombre: 'Ana', conectado: true } } };
    const html = htmlPanelMando(null, sala, { uid: 'u9' });
    expect(html).toContain('data-a="m-empezar"'); expect(html).not.toMatch(/data-a="m-empezar"[^>]*disabled/);
    expect(html).toContain('data-a="m-expulsar"'); expect(html).not.toContain('m-jugar-por');
    const vacia = htmlPanelMando(null, { ...sala, jugadores: {} }, { uid: 'u9' });
    expect(vacia).toMatch(/data-a="m-empezar"[^>]*disabled/); expect(vacia).toContain('Hace falta al menos un jugador en la sala.');
  });
});

describe('acciones del mando', () => {
  test('cada botón envía su acción', async () => {
    const enviar = vi.fn(async () => {});
    const a = accionesMando('ABCD', enviar);
    await a['m-empezar']({});
    await a['m-revelar']({});
    await a['m-acierto']({ v: '1' });
    await a['m-acierto']({ v: '0' });
    await a['m-pasar']({}, { turnos: 4 });
    await a['m-expulsar']({ v: 'u2' });
    expect(enviar.mock.calls).toEqual([
      ['empezar', {}],
      ['revelar', {}],
      ['siguiente', { acierto: true }],
      ['siguiente', { acierto: false }],
      ['pasarTurno', { turno: 4 }],
      ['expulsar', { uid: 'u2' }],
    ]);
  });
});

test('jugar por: solo un equipo de la partida, y no al acabar', () => {
  const p = publico(partida());
  expect(equipoJugadoPor(p, 'e1')).toBe('e1');
  expect(equipoJugadoPor(p, 'otro')).toBeNull();
  expect(equipoJugadoPor(p, null)).toBeNull();
  expect(equipoJugadoPor(null, 'e1')).toBeNull();
  expect(equipoJugadoPor({ ...p, fase: 'final' }, 'e1')).toBeNull();
});

describe('panel del mando en la vista de elegir equipo', () => {
  test('sin "Jugar por" (allí no se juega), pero con el resto de la partida', () => {
    const p = publico(partida());
    const html = htmlPanelMando(p, sala(), { uid: 'm1', jugarPor: false });
    expect(botones(html)).toContain('m-pasar');
    expect(botones(html)).not.toContain('m-jugar-por');
    expect(html).not.toContain('Jugar por otro equipo');
  });
});

describe('mando del opening, modo hablada', () => {
  test('marcasDe', () => {
    expect(marcasDe('cancion,anime')).toEqual({ cancion: true, artista: false, anime: true });
    expect(marcasDe('')).toEqual({ cancion: false, artista: false, anime: false });
  });
  test('acciones del mando del opening con la carta y el turno que se ven', async () => {
    const enviar = vi.fn(async () => {});
    const a = accionesMando('ABCD', enviar);
    const p = { actual: { id: 7 }, ronda: { respuestas: [{}] } };
    await a['m-puntuar']({ marcas: 'anime' }, p);
    expect(enviar).toHaveBeenLastCalledWith('puntuar', { carta: 7, turno: 1, cancion: false, artista: false, anime: true });
    await a['m-ver']({}, p); expect(enviar).toHaveBeenLastCalledWith('verRespuesta', { carta: 7 });
    await a['m-saltar']({}, p); expect(enviar).toHaveBeenLastCalledWith('revelar', { carta: 7 });
    await a['m-siguiente-op']({}, p); expect(enviar).toHaveBeenLastCalledWith('siguiente', { carta: 7 });
  });
  test('cuerpo del mando del opening en hablada', () => {
    const sala = { meta: { juego: 'opening', estado: 'jugando', anfitrion: 'h' }, jugadores: {} };
    const p = { fase: 'respondiendo', modo: 'hablada', actual: { id: 7 }, ronda: { pendientes: ['cancion', 'anime'], respuestas: [], solucionVisible: false, turno: { uid: 'u1', limite: null } } };
    const html = htmlCuerpoMandoOpening(p, sala, { marcas: ['anime'] });
    expect(html).toContain('data-a="m-ver"'); expect(html).toContain('data-marcas="anime"');
    expect(html).toContain('Anime +3'); expect(html).toContain('Canción +2'); expect(html).not.toContain('Artista +1');
    expect(html).toContain('data-a="m-saltar"');
    expect(htmlCuerpoMandoOpening({ ...p, fase: 'revelada' }, sala)).toContain('data-a="m-siguiente-op"');
    expect(htmlCuerpoMandoOpening({ ...p, fase: 'final' }, sala)).not.toContain('m-saltar');
  });

  // Lo que ve el mando en la partida de prueba: Ana responde a la carta 7, sin respuestas aún.
  const sala = { meta: { juego: 'opening', estado: 'jugando', anfitrion: 'h' }, jugadores: {} };
  const visto = (cambios = {}) => ({
    fase: 'respondiendo', modo: 'hablada', numero: 2, total: 5, actual: { id: 7 },
    jugadores: [{ uid: 'u1', nombre: '<i>Ana</i>', puntos: 0 }],
    ronda: { pendientes: ['cancion', 'artista', 'anime'], respuestas: [], solucionVisible: false, turno: { uid: 'u1', limite: null } },
    ...cambios,
  });
  // El dataset del botón data-a="a" del html, como lo daría el DOM (data-x → x).
  const dataset = (html, a) => {
    const etiqueta = html.match(new RegExp(`<[^>]*data-a="${a}"[^>]*>`))?.[0];
    if (!etiqueta) return null;
    return Object.fromEntries([...etiqueta.matchAll(/data-([a-z]+)="([^"]*)"/g)].map(([, k, v]) => [k, v]));
  };

  test('un toque envía la carta, el turno y las marcas pintados, aunque la partida ya haya cambiado', async () => {
    const html = htmlCuerpoMandoOpening(visto(), sala, { marcas: ['anime', 'cancion'] });
    const enviar = vi.fn(async () => {});
    const a = accionesMando('ABCD', enviar);
    // Mientras tanto, la pantalla ha puntuado a Ana y ha pasado a otra canción.
    const ahora = visto({ actual: { id: 8 }, ronda: { ...visto().ronda, respuestas: [{}] } });
    await a['m-puntuar'](dataset(html, 'm-puntuar'), ahora);
    expect(enviar).toHaveBeenLastCalledWith('puntuar', { carta: 7, turno: 0, cancion: true, artista: false, anime: true });
    await a['m-ver'](dataset(html, 'm-ver'), ahora); expect(enviar).toHaveBeenLastCalledWith('verRespuesta', { carta: 7 });
    await a['m-saltar'](dataset(html, 'm-saltar'), ahora); expect(enviar).toHaveBeenLastCalledWith('revelar', { carta: 7 });
    const revelada = htmlCuerpoMandoOpening(visto({ fase: 'revelada' }), sala);
    await a['m-siguiente-op'](dataset(revelada, 'm-siguiente-op'), ahora);
    expect(enviar).toHaveBeenLastCalledWith('siguiente', { carta: 7 });
  });

  test('las marcas: un conmutador por parte pendiente, pulsado según las marcas; Confirmar lleva solo las pendientes', () => {
    const html = htmlCuerpoMandoOpening(visto({ ronda: { ...visto().ronda, pendientes: ['artista', 'anime'] } }), sala, { marcas: ['cancion', 'anime'] });
    expect(html).toMatch(/data-a="m-marca" data-v="anime"[^>]*aria-pressed="true"/);
    expect(html).toMatch(/data-a="m-marca" data-v="artista"[^>]*aria-pressed="false"/);
    // El ✓ no cambia el nombre accesible: el estado ya lo dice aria-pressed.
    expect(html).toMatch(/data-v="anime" aria-pressed="true"><span aria-hidden="true">✓ <\/span>Anime \+3<\/button>/);
    expect(html).toMatch(/data-v="artista" aria-pressed="false">Artista \+1<\/button>/);
    expect(html).not.toContain('data-v="cancion"');
    expect(dataset(html, 'm-puntuar').marcas).toBe('anime');
    expect(html).toContain('Artista +1');
  });

  test('con la solución a la vista, el mando la enseña en vez de "Ver respuesta"; el nombre va escapado', () => {
    const html = htmlCuerpoMandoOpening(visto({
      actual: { id: 7, anime: 'Kimetsu no Yaiba', cancion: 'Gurenge', artistas: ['LiSA'], secuencia: 1, anio: 2019 },
      ronda: { ...visto().ronda, solucionVisible: true },
    }), sala);
    expect(html).toContain('Gurenge'); expect(html).not.toContain('data-a="m-ver"');
    expect(html).toContain('&lt;i&gt;Ana&lt;/i&gt;'); expect(html).not.toContain('<i>Ana</i>');
  });

  test('saltar solo mientras suena la canción; en revelada, Siguiente; en final, la nota', () => {
    for (const fase of ['sonando', 'pulsado']) {
      const html = htmlCuerpoMandoOpening(visto({ fase, ronda: { ...visto().ronda, turno: null } }), sala);
      expect(botones(html)).toEqual(['m-saltar']);
    }
    expect(botones(htmlCuerpoMandoOpening(visto({ fase: 'revelada' }), sala))).toEqual(['m-siguiente-op']);
    const final = htmlCuerpoMandoOpening(visto({ fase: 'final' }), sala);
    expect(botones(final)).toEqual([]);
    expect(final).toContain('La revancha o la vuelta a la sala de espera se eligen en la pantalla.');
  });

  test('escrita: de momento, solo saltar mientras responden', () => {
    const html = htmlCuerpoMandoOpening(visto({ modo: 'escrita', ronda: { ...visto().ronda, turno: { uid: 'u1', limite: 1 } } }), sala);
    expect(botones(html)).toEqual(['m-saltar']);
  });

  test('enviando, se desactiva todo lo que envía (no los conmutadores, que no envían)', () => {
    const html = htmlCuerpoMandoOpening(visto(), sala, { enviando: true });
    for (const a of ['m-ver', 'm-puntuar', 'm-saltar']) expect(html).toMatch(new RegExp(`data-a="${a}"[^>]*disabled`));
    expect(html).not.toMatch(/data-a="m-marca"[^>]*disabled/);
    expect(htmlCuerpoMandoOpening(visto({ fase: 'revelada' }), sala, { enviando: true })).toMatch(/data-a="m-siguiente-op"[^>]*disabled/);
  });

  test('htmlPanelMando pasa las marcas', () => {
    const html = htmlPanelMando(visto(), sala, { uid: 'h', marcas: ['anime'] });
    expect(dataset(html, 'm-puntuar').marcas).toBe('anime');
  });
});

describe('mando y pantalla del opening a la vez', () => {
  const opening = (id, anime, cancion, artista) => ({ id, anime, ingles: null, sinonimos: [], cancion, artistas: [artista], anio: 2019, secuencia: 1, audio: `https://a/${id}.ogg` });
  const sala = { meta: { juego: 'opening', estado: 'jugando', anfitrion: 'h' }, jugadores: {} };
  const dataset = (html, a) => Object.fromEntries([...html.match(new RegExp(`<[^>]*data-a="${a}"[^>]*>`))[0]
    .matchAll(/data-([a-z]+)="([^"]*)"/g)].map(([, k, v]) => [k, v]));
  const mando = { esMando: true, ahora: 1000 };

  test('"Confirmar" en los dos puntúa una vez; con el rebote, el mando puntúa al siguiente', async () => {
    const g = crearPartida([{ id: 'u1', nombre: 'Ana' }, { id: 'u2', nombre: 'Leo' }], { modo: 'hablada' },
      [opening(1, 'Kimetsu no Yaiba', 'Gurenge', 'LiSA'), opening(2, 'Tokyo Ghoul', 'unravel', 'TK')]);
    procesarAccion(g, { uid: 'u1', tipo: 'pulsar', datos: { carta: 1 }, hora: 0 }, { esMando: false, ahora: 0 });
    pasarTiempo(g, 300);
    // Los dos ven a Ana responder y marcan la canción.
    const enviadas = [];
    const a = accionesMando('ABCD', async (tipo, datos) => { enviadas.push({ tipo, datos }); });
    const delMando = htmlCuerpoMandoOpening(publicoOpening(g), sala, { marcas: ['cancion'] });
    await a['m-puntuar'](dataset(delMando, 'm-puntuar'), publicoOpening(g));
    const dePantalla = datosPuntuar(dataset(htmlOpening(g, { marcas: ['cancion'] }), 'puntuar'));
    expect(procesarAccion(g, { uid: null, tipo: 'puntuar', datos: dePantalla }, mando)).toEqual({ ok: true });
    expect(procesarAccion(g, { uid: 'h', ...enviadas[0] }, mando)).toEqual({ ok: false, motivo: 'turno-viejo' });
    expect(g.jugadores.map((j) => j.puntos)).toEqual([2, 0]);
    // Rebote: Leo pulsa y acierta el anime, puntuado desde el mando.
    expect(g.fase).toBe('sonando');
    procesarAccion(g, { uid: 'u2', tipo: 'pulsar', datos: { carta: 1 }, hora: 2000 }, { esMando: false, ahora: 2000 });
    pasarTiempo(g, 2300);
    const otra = htmlCuerpoMandoOpening(publicoOpening(g), sala, { marcas: ['anime'] });
    expect(otra).toContain('¿Qué ha acertado Leo?'); expect(otra).not.toContain('Canción +2');
    await a['m-puntuar'](dataset(otra, 'm-puntuar'), publicoOpening(g));
    expect(enviadas[1].datos).toMatchObject({ carta: 1, turno: 1, anime: true });
    expect(procesarAccion(g, { uid: 'h', ...enviadas[1] }, mando)).toEqual({ ok: true });
    expect(g.jugadores.map((j) => j.puntos)).toEqual([2, 3]);
  });
});

test('m-corregir lleva la respuesta, la parte y el valor del botón', async () => {
  const enviar = vi.fn(async () => {});
  await accionesMando('ABCD', enviar)['m-corregir']({ respuesta: '1', parte: 'anime', valor: '1' }, { actual: { id: 7 } });
  expect(enviar).toHaveBeenLastCalledWith('corregir', { carta: 7, respuesta: 1, parte: 'anime', valor: true });
});

describe('corrección manual, en el mando y en la pantalla', () => {
  const dataset = (etiqueta) => Object.fromEntries([...etiqueta.matchAll(/data-([a-z]+)="([^"]*)"/g)].map(([, k, v]) => [k, v]));
  const etiquetas = (html, a) => [...html.matchAll(new RegExp(`<button[^>]*data-a="${a}"[^>]*>`, 'g'))].map((m) => m[0]);
  const marca = (html, a, respuesta, parte) => etiquetas(html, a).find((e) => e.includes(`data-respuesta="${respuesta}"`) && e.includes(`data-parte="${parte}"`));
  const sala = { meta: { juego: 'opening', estado: 'jugando', anfitrion: 'h' }, jugadores: {} };
  // Ana escribió «<b>Gurenge</b>» y acertó la canción; Leo falló todo; luego Leo vuelve a sonar.
  const visto = (fase = 'revelada') => ({
    fase, modo: 'escrita', numero: 1, total: 5,
    actual: fase === 'revelada' ? { id: 7, anime: 'Kimetsu no Yaiba', cancion: 'Gurenge', artistas: ['LiSA'], secuencia: 1, anio: 2019 } : { id: 7 },
    jugadores: [{ uid: 'u1', nombre: 'Ana', puntos: 2 }, { uid: 'u2', nombre: '<i>Leo</i>', puntos: 0 }],
    ranking: [],
    reproduciendo: { pausado: false },
    ronda: {
      pendientes: ['artista', 'anime'], bloqueados: ['u1', 'u2'], ventana: null, turno: null, solucionVisible: false,
      respuestas: [
        { uid: 'u1', texto: { cancion: '<b>Gurenge</b>', artista: '', anime: '' }, marcas: { cancion: true, artista: false, anime: false }, puntos: 2 },
        { uid: 'u2', texto: null, marcas: { cancion: false, artista: false, anime: false }, puntos: 0 },
      ],
    },
  });

  for (const [donde, html, a] of [
    ['mando', (g, o) => htmlCuerpoMandoOpening(g, sala, o), 'm-corregir'],
    ['pantalla', (g) => htmlOpening(g), 'corregir'],
  ]) {
    test(`${donde}: cada marca lleva la carta, la respuesta, la parte y el valor nuevo; lo escrito, escapado`, () => {
      for (const fase of ['revelada', 'sonando', 'respondiendo']) {
        const g = visto(fase);
        if (fase === 'respondiendo') g.ronda.turno = { uid: 'u1', limite: null };
        const h = html(g, {});
        expect(dataset(marca(h, a, 0, 'cancion'))).toMatchObject({ a, carta: '7', respuesta: '0', parte: 'cancion', valor: '0' });
        expect(dataset(marca(h, a, 1, 'anime'))).toMatchObject({ respuesta: '1', parte: 'anime', valor: '1' });
        // P16: lo escrito en una ✓ sale en el mando siempre y en la pantalla solo en revelada.
        if (donde === 'mando' || fase === 'revelada') expect(h).toContain('&lt;b&gt;Gurenge&lt;/b&gt;');
        else expect(h).not.toContain('Gurenge');
        expect(h).not.toContain('<b>Gurenge</b>');
        expect(h).toContain('&lt;i&gt;Leo&lt;/i&gt;'); expect(h).not.toContain('<i>Leo</i>');
      }
    });
    test(`${donde}: lo escrito en una ✗ se ve en todas las fases, escapado (hace falta para corregir)`, () => {
      for (const fase of ['revelada', 'sonando', 'respondiendo']) {
        const g = visto(fase);
        if (fase === 'respondiendo') g.ronda.turno = { uid: 'u1', limite: null };
        g.ronda.respuestas[0].texto.anime = '<u>Demon</u>';
        const h = html(g, {});
        expect(marca(h, a, 0, 'anime')).toContain('data-valor="1"');
        expect(h).toContain('Anime «&lt;u&gt;Demon&lt;/u&gt;» ✗'); expect(h).not.toContain('<u>Demon</u>');
      }
    });
    test(`${donde}: una ✗ cuya parte ya tiene otro sale desactivada y dice por qué`, () => {
      const h = html(visto(), {});
      expect(marca(h, a, 1, 'cancion')).toMatch(/disabled/);
      expect(h).toContain('Esa parte ya la acertó otro jugador');
      expect(marca(h, a, 1, 'anime')).not.toMatch(/disabled/);
      expect(marca(h, a, 0, 'cancion')).not.toMatch(/disabled/);
    });
    test(`${donde}: una marca null (la parte no se jugaba) no se puede tocar`, () => {
      const g = visto();
      g.ronda.respuestas[1].marcas.cancion = null;
      expect(marca(html(g, {}), a, 1, 'cancion')).toBeUndefined();
    });
  }

  test('mando: enviando, las marcas se desactivan', () => {
    const h = htmlCuerpoMandoOpening(visto(), sala, { enviando: true });
    expect(marca(h, 'm-corregir', 0, 'cancion')).toMatch(/disabled/);
  });

  test('un toque en el mando o en la pantalla envía lo pintado, aunque la partida ya haya cambiado', async () => {
    const enviar = vi.fn(async () => {});
    const d = dataset(marca(htmlCuerpoMandoOpening(visto(), sala), 'm-corregir', 0, 'cancion'));
    await accionesMando('ABCD', enviar)['m-corregir'](d, { ...visto(), actual: { id: 8 } });
    expect(enviar).toHaveBeenLastCalledWith('corregir', { carta: 7, respuesta: 0, parte: 'cancion', valor: false });
    expect(datosCorregir(dataset(marca(htmlOpening(visto()), 'corregir', 1, 'anime'))))
      .toEqual({ carta: 7, respuesta: 1, parte: 'anime', valor: true });
  });

  test('de punta a punta: corregir desde el mando un ✗ a ✓ suma los puntos', async () => {
    const op = { id: 1, anime: 'Kimetsu no Yaiba', ingles: 'Demon Slayer', sinonimos: [], cancion: 'Gurenge', artistas: ['LiSA'], anio: 2019, secuencia: 1, audio: 'https://a/1.ogg' };
    const g = crearPartida([{ id: 'u1', nombre: 'Ana' }, { id: 'u2', nombre: 'Leo' }], { modo: 'escrita' }, [op, { ...op, id: 2 }]);
    const mando = { esMando: true, ahora: 0 };
    procesarAccion(g, { uid: 'u1', tipo: 'pulsar', datos: { carta: 1 }, hora: 0 }, mando);
    pasarTiempo(g, 400);
    procesarAccion(g, { uid: 'u1', tipo: 'responder', datos: { carta: 1, cancion: 'gurenge', artista: '', anime: 'kimetsu no yaba' } }, { esMando: false, ahora: 500 });
    expect(g.ronda.respuestas[0].marcas).toEqual({ cancion: true, artista: false, anime: true });
    // Ana escribió mal el artista, pero el grupo lo da por bueno.
    const enviar = vi.fn(async () => {});
    const d = dataset(marca(htmlCuerpoMandoOpening(publicoOpening(g), sala), 'm-corregir', 0, 'artista'));
    await accionesMando('ABCD', enviar)['m-corregir'](d, publicoOpening(g));
    const [tipo, datos] = enviar.mock.lastCall;
    expect(procesarAccion(g, { uid: 'h', tipo, datos }, mando)).toEqual({ ok: true });
    expect(g.jugadores[0].puntos).toBe(6); expect(g.fase).toBe('revelada');
  });
});
