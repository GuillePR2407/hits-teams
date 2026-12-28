import { afterEach, describe, expect, test, vi } from 'vitest';
import * as R from '../src/juego-anio/reglas.js';
import { CANCIONES } from '../src/juego-anio/canciones.js';
import { aPublico } from '../src/online/partida-anio.js';
import { ESPERA_MS, crearCandado, datosJugada, queHago } from '../src/online/movil/jugada.js';
import { htmlPartidaMovil } from '../src/online/movil/partida.js';

const sinAzar = () => 0.5;
const partida = (n = 2) => R.crear({
  equipos: Array.from({ length: n }, (_, i) => ({ id: `e${i}`, nombre: ['Azules', 'Rojos', 'Verdes'][i] })),
  meta: 5,
  canciones: CANCIONES.map((c) => ({ ...c, audio: `https://audio/${c.id}` })),
}, sinAzar);
// Lo que llega al móvil: como lo publica el anfitrión, pasado por JSON.
const publico = (g, rechazados = []) => JSON.parse(JSON.stringify({ ...aPublico(g), rechazados }));

describe('qué puede hacer un móvil', () => {
  test('en el turno de mi equipo coloco en cualquier hueco y salto o compro según mis fichas', () => {
    const g = partida();
    const q = queHago(publico(g), 'e0');
    expect(q).toMatchObject({ vista: 'colocar', mio: 0, saltar: true, comprar: false });
    expect(q.huecos).toEqual([0, 1]); // una carta en la línea: antes y después

    g.equipos[0].fichas = 0;
    expect(queHago(publico(g), 'e0')).toMatchObject({ saltar: false, comprar: false });
    g.equipos[0].fichas = R.PRECIO_CARTA;
    expect(queHago(publico(g), 'e0')).toMatchObject({ saltar: true, comprar: true });
  });

  test('en el turno de otro equipo solo espero', () => {
    const q = queHago(publico(partida()), 'e1');
    expect(q).toMatchObject({ vista: 'esperar', mio: 1, saltar: false, comprar: false, huecos: [] });
  });

  test('en retos de otro equipo reto si tengo fichas, no he retado y queda hueco libre', () => {
    const g = partida(3);
    R.confirmar(g, 0);
    expect(queHago(publico(g), 'e1')).toMatchObject({ vista: 'retar', huecos: [1] });
    expect(queHago(publico(g), 'e0').vista).toBe('esperar'); // el del turno no se reta a sí mismo

    R.retar(g, 1, 1);
    expect(queHago(publico(g), 'e1').vista).toBe('esperar'); // ya ha retado
    expect(queHago(publico(g), 'e2').vista).toBe('esperar'); // no queda hueco libre

    const sinFichas = partida(3);
    R.confirmar(sinFichas, 0);
    sinFichas.equipos[2].fichas = 0;
    expect(queHago(publico(sinFichas), 'e2').vista).toBe('esperar');
  });

  test('revelada y final', () => {
    const g = partida();
    R.confirmar(g, 0);
    R.revelar(g);
    expect(queHago(publico(g), 'e0').vista).toBe('revelada');
    g.fase = 'final';
    g.ganador = 0;
    expect(queHago(publico(g), 'e1').vista).toBe('final');
  });

  test('el equipo se busca por id: sin equipo, uno que aún no está o uno rechazado no juegan', () => {
    const g = partida();
    expect(queHago(publico(g), null)).toMatchObject({ vista: 'esperar', mio: -1, rechazado: false, saltar: false });
    expect(queHago(publico(g), 'nuevo')).toMatchObject({ mio: -1, rechazado: false });
    expect(queHago(publico(g, ['nuevo']), 'nuevo')).toMatchObject({ mio: -1, rechazado: true });
    // Mismo nombre que un equipo de la partida, otro id: no es ese equipo.
    expect(queHago(publico(g), 'Azules').mio).toBe(-1);
  });

  test('sin publico todavía, espera a que empiece', () => {
    expect(queHago(null, 'e0').vista).toBe('cargando');
  });
});

describe('candado de envío', () => {
  afterEach(() => vi.useRealTimers());

  test('se abre al llegar un publico nuevo, no con el mismo', () => {
    vi.useFakeTimers();
    const alCaducar = vi.fn();
    const candado = crearCandado({ alCaducar });
    const viejo = {};
    expect(candado.cerrado()).toBe(false);
    candado.cerrar(viejo);
    expect(candado.cerrado()).toBe(true);
    expect(candado.llega(viejo)).toBe(false);
    expect(candado.cerrado()).toBe(true);
    expect(candado.llega({})).toBe(true);
    expect(candado.cerrado()).toBe(false);
    vi.advanceTimersByTime(ESPERA_MS * 2);
    expect(alCaducar).not.toHaveBeenCalled();
  });

  test('si no llega nada en ~8 s se abre solo y avisa una vez', () => {
    vi.useFakeTimers();
    const alCaducar = vi.fn();
    const candado = crearCandado({ alCaducar });
    candado.cerrar({});
    vi.advanceTimersByTime(ESPERA_MS - 1);
    expect(candado.cerrado()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(candado.cerrado()).toBe(false);
    expect(alCaducar).toHaveBeenCalledTimes(1);
    expect(ESPERA_MS).toBe(8000);
  });

  test('abrir (fallo al enviar) y soltar (al desmontar) cancelan la espera', () => {
    vi.useFakeTimers();
    const alCaducar = vi.fn();
    const candado = crearCandado({ alCaducar });
    candado.cerrar({});
    candado.abrir();
    expect(candado.cerrado()).toBe(false);
    candado.cerrar({});
    candado.soltar();
    vi.advanceTimersByTime(ESPERA_MS);
    expect(alCaducar).not.toHaveBeenCalled();
  });
});

describe('HTML del móvil', () => {
  test('antes de revelar no aparece ni el año, ni el título ni el artista de la carta en juego', () => {
    const g = partida(3);
    // Una carta que no coincide con ninguna de las líneas, para que cualquier rastro se note.
    g.carta = { ...g.carta, year: 1901, title: 'Canción secreta', artist: 'Artista secreto', portada: 'https://portada/secreta' };
    const { year, title, artist } = g.carta;
    const comprobar = (p, id) => {
      const html = htmlPartidaMovil(p, queHago(p, id), { elegido: 0 });
      expect(html).not.toContain(title);
      expect(html).not.toContain(artist);
      expect(html).not.toContain(String(year));
      expect(html).not.toContain('portada/secreta');
    };
    comprobar(publico(g), 'e0');
    comprobar(publico(g), 'e1');
    R.confirmar(g, 0);
    comprobar(publico(g), 'e1');
    R.revelar(g);
    const html = htmlPartidaMovil(publico(g), queHago(publico(g), 'e1'), {});
    expect(html).toContain(String(year));
  });

  test('colocar: el botón dice el hueco elegido y se desactiva con el candado', () => {
    const p = publico(partida());
    const q = queHago(p, 'e0');
    expect(htmlPartidaMovil(p, q, { elegido: null })).toMatch(/data-a="confirmar"[^>]*disabled/);
    const listo = htmlPartidaMovil(p, q, { elegido: 1 });
    expect(listo).toMatch(/data-a="confirmar"(?![^>]*disabled)/);
    expect(listo).toContain('Colocar: después de');
    expect(htmlPartidaMovil(p, q, { elegido: 1, enviando: true })).toMatch(/data-a="confirmar"[^>]*disabled/);
    expect(listo).toContain('Otra canción (1 ficha)');
    expect(listo).toContain('Comprar carta');
  });

  test('retar: solo los huecos libres se pueden tocar', () => {
    const g = partida(3);
    R.confirmar(g, 0);
    const p = publico(g);
    const html = htmlPartidaMovil(p, queHago(p, 'e1'), { elegido: 1 });
    expect(html).toContain('Retar (1 ficha)');
    expect(html.match(/data-a="hueco"/g)).toHaveLength(1);
  });

  test('final: ganador y clasificación, sin botones (revancha y volver están en la pantalla)', () => {
    const g = partida();
    g.fase = 'final';
    g.ganador = 1;
    const p = publico(g);
    const html = htmlPartidaMovil(p, queHago(p, 'e0'), {});
    expect(html).toContain('¡Gana Rojos!');
    expect(html).toContain('class="ranking"');
    expect(html).not.toContain('data-a=');
  });

  test('sin equipo en la partida se ve de quién es el turno y por qué no juego', () => {
    const p = publico(partida(), ['tarde']);
    expect(htmlPartidaMovil(p, queHago(p, null), {})).toContain('Turno de Azules');
    expect(htmlPartidaMovil(p, queHago(p, 'tarde'), {})).toContain('no cabe');
    // También al revelar.
    const g = partida();
    R.confirmar(g, 0);
    R.revelar(g);
    const r = publico(g, ['tarde']);
    expect(htmlPartidaMovil(r, queHago(r, 'tarde'), {})).toContain('no cabe');
    expect(htmlPartidaMovil(r, queHago(r, null), {})).toContain('No tienes equipo');
  });

  test('el mando sin equipo (o con uno que no cabe) puede ir a elegir uno', () => {
    const p = publico(partida(), ['tarde']);
    const boton = /data-a="elegir-equipo"/;
    expect(htmlPartidaMovil(p, queHago(p, null), { mando: true })).toMatch(boton);
    expect(htmlPartidaMovil(p, queHago(p, 'tarde'), { mando: true })).toMatch(boton);
    expect(htmlPartidaMovil(p, queHago(p, null), {})).not.toMatch(boton);
    expect(htmlPartidaMovil(p, queHago(p, 'e1'), { mando: true })).not.toMatch(boton);
    expect(htmlPartidaMovil(p, queHago(p, 'pendiente'), { mando: true })).not.toMatch(boton); // ya va a entrar
    const g = partida();
    R.confirmar(g, 0);
    R.revelar(g);
    const r = publico(g);
    expect(htmlPartidaMovil(r, queHago(r, null), { mando: true })).toMatch(boton);
    g.fase = 'final';
    g.ganador = 0;
    const f = publico(g);
    expect(htmlPartidaMovil(f, queHago(f, null), { mando: true })).not.toMatch(boton);
  });

  test('sin publico (empieza o vuelve a la sala de espera) solo pide mirar la pantalla', () => {
    const html = htmlPartidaMovil(null, queHago(null, 'e0'), {});
    expect(html).toContain('Mira la pantalla de la sala');
    expect(html).not.toContain('empezando');
  });
});

describe('datos de una jugada', () => {
  const p = publico(partida());
  test('jugando por mi equipo no lleva comoEquipo', () => {
    expect(datosJugada('confirmar', p, { pos: 1 })).toEqual({ pos: 1 });
    expect(datosJugada('retar', p, { pos: 0, jugandoPor: null })).toEqual({ pos: 0 });
    expect(datosJugada('comprar', p, { pos: 1 })).toEqual({});
  });
  test('jugando por otro equipo (mando) añade comoEquipo', () => {
    expect(datosJugada('confirmar', p, { pos: 1, jugandoPor: 'e1' })).toEqual({ pos: 1, comoEquipo: 'e1' });
    expect(datosJugada('comprar', p, { jugandoPor: 'e1' })).toEqual({ comoEquipo: 'e1' });
  });
  test('saltar siempre lleva la carta que suena (R12)', () => {
    expect(datosJugada('saltar', p, { pos: 1 })).toEqual({ carta: p.carta.id });
    expect(datosJugada('saltar', p, { jugandoPor: 'e1' })).toEqual({ carta: p.carta.id, comoEquipo: 'e1' });
  });
});

test('revelada: con el mando se marca abajo, en Anfitrión; sin él, en la pantalla', () => {
  const g = partida();
  R.confirmar(g, 0);
  R.revelar(g);
  const p = publico(g);
  const q = queHago(p, 'e0');
  const conMando = htmlPartidaMovil(p, q, { mando: true });
  expect(conMando).toContain('Márcalo abajo, en Anfitrión');
  expect(conMando).not.toContain('En la pantalla se marca');
  expect(htmlPartidaMovil(p, q, {})).toContain('En la pantalla se marca');
});
