import { describe, expect, test, vi } from 'vitest';
import * as R from '../src/juego-anio/reglas.js';
import { CANCIONES } from '../src/juego-anio/canciones.js';
import { aPublico } from '../src/online/partida-anio.js';
import { accionesMando, equipoJugadoPor, htmlPanelMando } from '../src/online/movil/mando.js';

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
