import { describe, expect, test } from 'vitest';
import * as R from '../src/juego-opening/reglas.js';
import { crearPartida, procesarAccion } from '../src/online/partida-opening.js';
import { datosDelBoton } from '../src/online/pantalla/partida.js';
import {
  arranqueInmediato, claveCorrecciones, claveVista, datosPuntuar, descartaPantalla, finDelFragmento, htmlOpening, puntoDeInicio,
} from '../src/online/pantalla/opening.js';
import { htmlBotonesFinal } from '../src/online/pantalla/final.js';

const op = (id, artistas = ['LiSA']) => ({
  id, anime: `Anime ${id}`, ingles: null, sinonimos: [], cancion: `Canción ${id}`, artistas, anio: 2019, secuencia: 1, audio: `https://a.animethemes.moe/${id}.ogg`,
});
const participantes = [{ id: 'u1', nombre: 'Ana' }, { id: 'u2', nombre: 'Leo <b>' }];
const nueva = (modo = 'hablada', openings = [op(1), op(2), op(3)]) => crearPartida(participantes, { canciones: 15, modo, desde: 2000, hasta: 2020 }, openings);
const mando = { esMando: true, ahora: 0 };
const botones = (html) => [...html.matchAll(/data-a="([^"]+)"/g)].map(([, a]) => a);
const boton = (html, a) => {
  const [b] = html.match(new RegExp(`<[^>]*data-a="${a}"[^>]*>`));
  return Object.fromEntries([...b.matchAll(/data-(turno|carta|marcas)="([^"]*)"/g)].map(([, k, v]) => [k, v]));
};
// Ana pulsa y la ventana se cierra: le toca responder.
const turnoDeAna = (g) => {
  R.pulsar(g, 'u1', 0, 0);
  R.cerrarVentana(g, R.VENTANA_MS);
  return g;
};

describe('pantalla de sala del opening', () => {
  test('sonando: canción N de T, partes sin texto, bloqueados atenuados, nombres escapados', () => {
    const g = nueva();
    g.ronda.bloqueados.push('u2', 'expulsado'); // un uid que ya no está en la partida
    const html = htmlOpening(g, { codigo: 'ABCD' });
    expect(html).toContain('Canción 1 de 3');
    expect(html).toContain('¡Pulsa en tu móvil!');
    expect(html).toContain('Leo &lt;b&gt;');
    expect(html).toMatch(/class="[^"]*bloqueado[^"]*"[^>]*>[\s\S]*?Leo &lt;b&gt;/);
    expect(html).not.toContain('Canción 1</'); // el título del opening no se ve
    expect(html).not.toContain('Anime 1');
    expect(botones(html)).toEqual(['audio', 'revelar']);
    expect(boton(html, 'revelar')).toEqual({ carta: '1' });
  });

  test('las partes: sin artistas, no hay chip ni marca del artista (P4)', () => {
    const g = nueva('hablada', [op(1, []), op(2)]);
    expect(htmlOpening(g)).not.toContain('Artista');
    turnoDeAna(g);
    const html = htmlOpening(g);
    expect(html).toContain('Responde: Ana');
    expect(html).not.toContain('Artista');
    expect(html).toContain('Anime +3');
  });

  test('pulsado: han pulsado', () => {
    const g = nueva();
    R.pulsar(g, 'u1', 0, 0);
    expect(htmlOpening(g)).toContain('¡Han pulsado!');
  });

  test('respondiendo hablada: puntuar envía lo marcado al pintar, una sola vez', () => {
    const g = turnoDeAna(nueva());
    const html = htmlOpening(g, { marcas: ['cancion', 'anime'] });
    expect(botones(html)).toEqual(['audio', 'verRespuesta', 'marca', 'marca', 'marca', 'puntuar', 'revelar']);
    expect(html).toContain('Responde: Ana');
    expect(boton(html, 'verRespuesta')).toEqual({ carta: '1' });
    const datos = datosPuntuar(boton(html, 'puntuar'));
    expect(datos).toEqual({ carta: 1, turno: 0, cancion: true, artista: false, anime: true });
    expect(procesarAccion(g, { uid: null, tipo: 'puntuar', datos }, mando).ok).toBe(true);
    expect(procesarAccion(g, { uid: null, tipo: 'puntuar', datos }, mando)).toEqual({ ok: false, motivo: 'turno-viejo' });
    expect(g.jugadores[0].puntos).toBe(5);
  });

  test('ver respuesta enseña la solución', () => {
    const g = turnoDeAna(nueva());
    expect(htmlOpening(g)).not.toContain('Anime 1');
    R.verRespuesta(g);
    const html = htmlOpening(g);
    expect(html).toContain('Anime 1');
    expect(botones(html)).not.toContain('verRespuesta');
  });

  test('P14: tras "Ver respuesta" y un acierto parcial, el rebote quita la solución de la pantalla', () => {
    const g = turnoDeAna(nueva());
    R.verRespuesta(g);
    R.puntuar(g, { cancion: true });
    expect(g.fase).toBe('sonando');
    const html = htmlOpening(g);
    expect(html).toContain('¡Pulsa en tu móvil!');
    expect(html).not.toContain('Anime 1'); expect(html).not.toContain('class="solucion"'); expect(html).not.toContain('LiSA');
    // Con g.ronda.solucionVisible puesto a mano (p. ej. un g viejo), tampoco: solo sale en el turno hablado.
    g.ronda.solucionVisible = true;
    expect(htmlOpening(g)).not.toContain('class="solucion"');
    R.pulsar(g, 'u2', 1000, 1000);
    expect(htmlOpening(g)).not.toContain('class="solucion"');
  });

  test('P16: lo escrito en una parte acertada no sale en la pantalla hasta revelada; lo de una ✗, sí', () => {
    const g = turnoDeAna(nueva('escrita'));
    R.responder(g, 'u1', { cancion: 'Canción 1', artista: 'Nadie', anime: '' }, R.VENTANA_MS + 1000);
    expect(g.fase).toBe('sonando'); // rebota: quedan el artista y el anime
    const html = htmlOpening(g);
    expect(html).not.toContain('«Canción 1»'); expect(html).toContain('Canción ✓');
    expect(html).toContain('Artista «Nadie» ✗');
    R.revelar(g);
    expect(htmlOpening(g)).toContain('Canción «Canción 1» ✓');
  });

  test('la respuesta de un expulsado sale con un color neutro, no con el del jugador 0', () => {
    const g = turnoDeAna(nueva('escrita'));
    R.responder(g, 'u1', { cancion: 'Canción 1', artista: '', anime: '' }, R.VENTANA_MS + 1000);
    R.quitarJugador(g, 'u1');
    const html = htmlOpening(g);
    expect(html).toContain('<li style="--color:var(--md-sys-color-outline)">');
    expect(html).not.toContain('<li style="--color:var(--md-sys-color-outline)"><span class="quien"><b>Leo');
  });

  test('respondiendo escrita: está escribiendo, sin marcas', () => {
    const g = turnoDeAna(nueva('escrita'));
    const html = htmlOpening(g);
    expect(html).toContain('Ana está escribiendo…');
    expect(botones(html)).toEqual(['audio', 'revelar']);
  });

  test('revelada: solución, respuestas y siguiente con la carta pintada', () => {
    const g = turnoDeAna(nueva());
    R.puntuar(g, { anime: true });
    R.revelar(g);
    const html = htmlOpening(g);
    expect(html).toContain('Anime 1');
    expect(html).toContain('Canción 1');
    expect(html).toContain('(+3)');
    const datos = datosDelBoton(boton(html, 'siguiente'));
    expect(datos).toEqual({ carta: 1 });
    expect(procesarAccion(g, { uid: null, tipo: 'siguiente', datos }, mando).ok).toBe(true);
    expect(procesarAccion(g, { uid: null, tipo: 'siguiente', datos }, mando)).toEqual({ ok: false, motivo: 'carta-vieja' });
    expect(g.numero).toBe(2);
  });

  test('revelada: la respuesta de un expulsado no rompe la lista', () => {
    const g = turnoDeAna(nueva());
    R.quitarJugador(g, 'u1');
    R.revelar(g);
    expect(() => htmlOpening(g)).not.toThrow();
  });

  test('final: ranking con puestos y los botones de siempre', () => {
    const g = nueva();
    g.jugadores[1].puntos = 4;
    g.fase = 'final';
    const html = htmlOpening(g);
    expect(html).toMatch(/1\.[\s\S]*Leo &lt;b&gt;[\s\S]*2\.[\s\S]*Ana/);
    expect(botones(html)).toEqual(['revancha', 'espera']);
    expect(htmlOpening(g, { ocupado: 'revancha' })).toContain('Preparando los openings…');
  });

  test('htmlBotonesFinal', () => {
    expect(botones(htmlBotonesFinal(null))).toEqual(['revancha', 'espera']);
    expect(htmlBotonesFinal('revancha')).toContain('Cargando canciones…');
    expect(htmlBotonesFinal('espera')).toMatch(/data-a="revancha" disabled/);
  });
});

describe('doble clic en una marca de corregir', () => {
  test('una corrección no cambia claveVista, pero sí claveCorrecciones', () => {
    const g = turnoDeAna(nueva('escrita'));
    procesarAccion(g, { uid: 'u1', tipo: 'responder', datos: { carta: 1, cancion: 'Canción 1', artista: '', anime: '' } }, { esMando: false, ahora: 1000 });
    const vista = claveVista(g);
    const antes = claveCorrecciones(g);
    expect(procesarAccion(g, { uid: null, tipo: 'corregir', datos: { carta: 1, respuesta: 0, parte: 'artista', valor: true } }, mando)).toEqual({ ok: true });
    expect(claveVista(g)).toBe(vista);
    expect(claveCorrecciones(g)).not.toBe(antes);
  });
  test('el segundo toque, recién repintadas las marcas, no vale; lo demás sigue contando desde claveVista', () => {
    // claveVista cambió hace mucho (0); las marcas, a los 1000 ms.
    const desde = { vistoDesde: 0, corregidoDesde: 1000 };
    expect(descartaPantalla('corregir', desde, 1150)).toBe(true);
    expect(descartaPantalla('corregir', desde, 1700)).toBe(false);
    expect(descartaPantalla('siguiente', desde, 1150)).toBe(false);
    expect(descartaPantalla('siguiente', { vistoDesde: 1000, corregidoDesde: 0 }, 1150)).toBe(true);
    expect(descartaPantalla('corregir', { vistoDesde: 1000, corregidoDesde: 0 }, 1150)).toBe(true);
    expect(descartaPantalla('marca', desde, 1150)).toBe(false);
  });
});

test('puntoDeInicio y finDelFragmento', () => {
  expect([puntoDeInicio(0.5, 90), puntoDeInicio(0, 90), puntoDeInicio(1, 90), puntoDeInicio(0.7, 20), puntoDeInicio(0.5, NaN), puntoDeInicio(0.5, Infinity), puntoDeInicio(undefined, 90)])
    .toEqual([30, 0, 60, 0, 0, 0, 0]);
  expect([finDelFragmento(0.5, 90), finDelFragmento(0, 90)]).toEqual([60, 30]);
});

test('arranqueInmediato: 0 si el inicio no es > 0 (suena ya); null si hay que esperar a la duración', () => {
  expect([arranqueInmediato(0), arranqueInmediato(undefined), arranqueInmediato(NaN), arranqueInmediato(0.4)])
    .toEqual([0, 0, 0, null]);
});
