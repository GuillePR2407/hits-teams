import { describe, expect, test } from 'vitest';
import * as R from '../src/juego-anio/reglas.js';
import { CANCIONES } from '../src/juego-anio/canciones.js';
import { cancionQueSuena, duenoCarta, ocupanteHueco, ordenFinal, puedenRetar, veredicto } from '../src/ui/anio.js';
import {
  MIRAR_MS, anuncioAusente, datosDelBoton, htmlPartida, nadieConectado, recienPintado,
} from '../src/online/pantalla/partida.js';
import { procesarAccion } from '../src/online/partida-anio.js';
import { datosJugada } from '../src/online/movil/jugada.js';
import { esc } from '../src/ui/html.js';

const sinAzar = () => 0.5;
const partida = (n = 2) => R.crear({
  equipos: Array.from({ length: n }, (_, i) => ({ id: `e${i}`, nombre: ['Azules', 'Rojos', 'Verdes'][i] })),
  meta: 5,
  canciones: CANCIONES.map((c) => ({ ...c, audio: `https://audio/${c.id}` })),
}, sinAzar);
// La línea del turno con una carta de 1990 y la canción en juego de 2000: va en el hueco 1, no en el 0.
const huecos = (g) => {
  R.activo(g).linea[0] = { ...R.activo(g).linea[0], year: 1990 };
  g.carta = { ...g.carta, year: 2000 };
  return { bien: 1, mal: 0 };
};

describe('lógica de las pantallas del juego del año', () => {
  test('veredicto y dueño de la carta: acierto, robo y fallo', () => {
    const acierto = partida();
    R.confirmar(acierto, huecos(acierto).bien);
    R.revelar(acierto);
    expect(veredicto(acierto)).toBe('¡Bien colocada! La carta es para Azules.');
    expect(duenoCarta(acierto)).toBe(0);

    const robo = partida();
    const h = huecos(robo);
    R.confirmar(robo, h.mal);
    R.retar(robo, 1, h.bien);
    R.revelar(robo);
    expect(veredicto(robo)).toBe('Azules ha fallado. ¡Rojos se lleva la carta!');
    expect(duenoCarta(robo)).toBe(1);

    const fallo = partida();
    R.confirmar(fallo, huecos(fallo).mal);
    R.revelar(fallo);
    expect(veredicto(fallo)).toBe('No era ahí. Nadie se lleva la carta.');
    expect(duenoCarta(fallo)).toBe(0);
  });

  test('clasificación: el ganador primero, luego por cartas, cada uno con su índice', () => {
    const g = partida(3);
    g.equipos[1].linea.push(...g.mazo.splice(-2));
    g.equipos[2].linea.push(...g.mazo.splice(-1));
    g.ganador = 2;
    expect(ordenFinal(g).map(({ i }) => i)).toEqual([2, 1, 0]);
  });

  test('en retos, cada hueco dice quién lo ocupa', () => {
    const g = partida(3);
    R.activo(g).linea.push(...g.mazo.splice(-2));
    R.activo(g).linea.sort((a, b) => a.year - b.year);
    R.confirmar(g, 1);
    R.retar(g, 2, 3);
    expect(ocupanteHueco(g, 1)).toEqual({ equipo: 0, reto: false });
    expect(ocupanteHueco(g, 3)).toEqual({ equipo: 2, reto: true });
    expect(ocupanteHueco(g, 0)).toBeNull();
    expect(puedenRetar(g)).toEqual([1]);
  });

  test('sin huecos libres nadie más puede retar', () => {
    const g = partida(3); // la línea tiene una carta: dos huecos
    R.confirmar(g, 0);
    R.retar(g, 1, 1);
    expect(puedenRetar(g)).toEqual([]);
  });

  test('suena la carta en juego, también revelada; al acabar, nada', () => {
    const g = partida();
    expect(cancionQueSuena(g)).toBe(g.carta.audio);
    R.confirmar(g, 0);
    R.revelar(g);
    expect(cancionQueSuena(g)).toBe(g.carta.audio);
    g.fase = 'final';
    expect(cancionQueSuena(g)).toBeNull();
    expect(cancionQueSuena(null)).toBeNull();
  });
});

describe('pantalla de sala: qué se pinta en cada fase', () => {
  const botones = (html) => [...html.matchAll(/data-a="([^"]+)"(?: data-v="(\d)")?/g)].map(([, a, v]) => (v ? `${a}:${v}` : a));

  test('colocar: la línea del turno sin pistas de la canción, y el código de la sala', () => {
    const g = partida();
    const html = htmlPartida(g, { codigo: 'ABCD' });
    expect(html).toContain('Turno de Azules');
    expect(html).not.toContain(esc(g.carta.title));
    expect(html).not.toContain(esc(g.carta.artist));
    expect(html).toContain('ABCD');
    expect(botones(html)).toEqual(['audio', 'pasar']);
  });

  test('retos: el hueco elegido y los retos, quién puede retar y Revelar, sin pistas', () => {
    const g = partida(3);
    R.activo(g).linea.push(g.mazo.pop()); // tres huecos: queda uno libre
    R.confirmar(g, 0);
    R.retar(g, 1, 1);
    const html = htmlPartida(g);
    expect(html).toContain('elegido por Azules');
    expect(html).toContain('reto de Rojos');
    expect(html).toMatch(/class="retadores">.*Verdes/s);
    expect(html).not.toContain(esc(g.carta.title));
    expect(botones(html)).toEqual(['audio', 'revelar']);
  });

  test('revelada: el año, la canción y la pregunta de título y artista', () => {
    const g = partida();
    R.confirmar(g, 0);
    R.revelar(g);
    const html = htmlPartida(g);
    expect(html).toContain(`>${g.carta.year}</span>`);
    expect(html).toContain(esc(g.carta.title));
    expect(botones(html)).toEqual(['audio', 'siguiente:1', 'siguiente:0']);
  });

  test('final: ganador, clasificación, revancha y volver a la sala de espera', () => {
    const g = partida();
    g.fase = 'final';
    g.ganador = 1;
    const html = htmlPartida(g);
    expect(html).toContain('¡Gana Rojos!');
    expect(html).toContain('class="ranking"');
    expect(botones(html)).toEqual(['revancha', 'espera']);
    expect(htmlPartida(g, { ocupado: 'revancha' })).toContain('Cargando canciones…');
  });
});


describe('pantalla de sala: un equipo sin nadie conectado', () => {
  const botones = (html) => [...html.matchAll(/data-a="([^"]+)"(?: data-v="(\d)")?/g)].map(([, a, v]) => (v ? `${a}:${v}` : a));
  const sala = (conectado) => ({
    equipos: { e0: { nombre: 'Azules' }, e1: { nombre: 'Rojos' } },
    jugadores: { u0: { nombre: 'Ana', equipo: 'e0', conectado }, u1: { nombre: 'Leo', equipo: 'e1', conectado: true } },
  });

  test('nadieConectado: el equipo en turno, mientras coloca', () => {
    const g = partida();
    expect(nadieConectado(g, sala(false))).toBe(true);
    expect(nadieConectado(g, sala(true))).toBe(false);
    // Sin datos de la sala todavía, no se avisa.
    expect(nadieConectado(g, null)).toBe(false);
    // Un equipo que ya no está en la sala tampoco tiene a nadie.
    expect(nadieConectado(g, { equipos: {}, jugadores: {} })).toBe(true);
    g.turno = 1;
    expect(nadieConectado(g, sala(false))).toBe(false);
    // En retos y revelada el equipo en turno no tiene que hacer nada.
    g.turno = 0;
    R.confirmar(g, 0);
    expect(nadieConectado(g, sala(false))).toBe(false);
  });

  test('el aviso: pasar el turno o jugar por ellos', () => {
    const html = htmlPartida(partida(), { ausente: true });
    expect(html).toContain('Nadie de Azules está conectado');
    expect(botones(html)).toEqual(['audio', 'pasar', 'jugar-por']);
    expect(html).toContain('Jugar por Azules');
    expect(html).toContain('Pasar turno');
  });

  test('el aviso no es una región viva: se anuncia aparte, solo cuando cambia el equipo ausente', () => {
    const g = partida();
    expect(htmlPartida(g, { ausente: true })).not.toContain('role="status"');
    expect(anuncioAusente(g, true)).toBe('Nadie de Azules está conectado');
    expect(anuncioAusente(g, false)).toBe('');
    g.turno = 1;
    expect(anuncioAusente(g, true)).toBe('Nadie de Rojos está conectado');
  });

  test('jugando por ellos, los huecos se tocan en la pantalla', () => {
    const g = partida();
    const html = htmlPartida(g, { ausente: true, jugandoPor: true });
    expect(html).toContain('Juegas por Azules');
    expect(botones(html)).toEqual(['audio', 'hueco:0', 'hueco:1', 'confirmar', 'saltar', 'comprar', 'dejar', 'pasar']);
    expect(html).toMatch(/data-a="confirmar"[^>]*disabled/);
    expect(htmlPartida(g, { ausente: true, jugandoPor: true, elegido: 1 })).toMatch(/data-a="confirmar"(?![^>]*disabled)/);
    // Con 2 fichas se puede saltar, pero no comprar (3).
    expect(html).not.toMatch(/data-a="saltar"[^>]*disabled/);
    expect(html).toMatch(/data-a="comprar"[^>]*disabled/);
    expect(html).not.toContain(esc(g.carta.title));
  });
});

// R12/R13: accionLocal aplica y repinta al momento, así que lo que se envía es lo que dice el botón tocado,
// no lo que hay en la partida al tocarlo.
describe('pantalla de sala: pasar y saltar con lo que se veía', () => {
  const datosDe = (html, a) => {
    const [boton] = html.match(new RegExp(`<[^>]*data-a="${a}"[^>]*>`));
    return Object.fromEntries([...boton.matchAll(/data-(turno|carta)="([^"]*)"/g)].map(([, k, v]) => [k, v]));
  };
  const comoMando = { equipoDe: () => null, esMando: true };

  test('los botones de pasar llevan el turno pintado, y un segundo toque con ese turno no pasa otro', () => {
    for (const opciones of [{ ausente: true }, {}, { ausente: true, jugandoPor: true }]) {
      const g = partida(3);
      const datos = datosDelBoton(datosDe(htmlPartida(g, opciones), 'pasar'));
      expect(datos).toEqual({ turno: R.numeroTurno(g) });
      expect(procesarAccion(g, { uid: null, tipo: 'pasarTurno', datos }, comoMando).ok).toBe(true);
      expect(procesarAccion(g, { uid: null, tipo: 'pasarTurno', datos }, comoMando)).toEqual({ ok: false, motivo: 'turno-viejo' });
      expect(g.turno).toBe(1);
    }
  });

  test('saltar lleva la carta pintada, y un segundo toque con esa carta no cobra otra ficha', () => {
    const g = partida();
    const fichas = g.equipos[0].fichas;
    const { carta } = datosDelBoton(datosDe(htmlPartida(g, { ausente: true, jugandoPor: true }), 'saltar'));
    expect(carta).toBe(g.carta.id);
    const datos = datosJugada('saltar', g, { jugandoPor: 'e0', carta });
    expect(procesarAccion(g, { uid: null, tipo: 'saltar', datos }, comoMando).ok).toBe(true);
    expect(procesarAccion(g, { uid: null, tipo: 'saltar', datos }, comoMando)).toEqual({ ok: false, motivo: 'carta-vieja' });
    expect(g.equipos[0].fichas).toBe(fichas - 1);
  });

  test('un toque que llega justo después de repintar con otro turno o carta no vale: aún no se ha visto', () => {
    expect(recienPintado(1000, 1000 + MIRAR_MS - 1)).toBe(true);
    expect(recienPintado(1000, 1000 + MIRAR_MS)).toBe(false);
  });
});
