// El bucle del anfitrión con Adivina el opening: crear, jugar, entrar y salir, la pantalla y la revancha.
import { describe, expect, test, vi } from 'vitest';
import { arrancarAnfitrion } from '../src/online/anfitrion.js';
import { JUEGOS } from '../src/online/juegos/index.js';
import { juegoOpening } from '../src/online/juegos/opening.js';
import { crearPartida } from '../src/online/partida-opening.js';
import { C, esperar, repoFalso } from './apoyo/repo-falso.js';

const LISTA = { ok: true };

const op = (id, anime, anio) => ({ id, anime, ingles: null, sinonimos: [], cancion: `c${id}`, artistas: ['X'], anio, tipo: 'OP', secuencia: 1, puesto: 1, audio: `https://a.animethemes.moe/${id}.ogg` });
const CATALOGO = [...Array.from({ length: 8 }, (_, i) => op(i + 1, `A${i}`, 2011 + i)), ...Array.from({ length: 8 }, (_, i) => op(i + 101, `B${i}`, 2001 + i))];
// Clásicos: los años por defecto (de 2000 a hoy) no los cogen.
const CLASICOS = [op(201, 'C0', 1986), op(202, 'C1', 1995)];
const salaOpening = (opciones = { canciones: 5, modo: 'hablada', desde: 2010, hasta: 2019 }, jugadores = { u1: { nombre: 'Ana', conectado: true }, u2: { nombre: 'Leo', conectado: true }, m1: { nombre: 'Mando', conectado: true } }) =>
  ({ meta: { anfitrion: 'host', mandos: { m1: true }, juego: 'opening', opciones, estado: 'espera' }, equipos: null, jugadores, publico: null });

function relojFalso() {
  const r = { t: 0, fns: [], soltados: 0,
    ahora: () => r.t,
    cada: (ms, fn) => { r.ms = ms; r.fns.push(fn); return () => { r.soltados++; r.fns = r.fns.filter((f) => f !== fn); }; },
    avanzar(ms) { r.t += ms; r.fns.forEach((f) => f()); } };
  return r;
}

async function arrancar({ sala = salaOpening(), estado = null, catalogo = CATALOGO, reloj = relojFalso() } = {}) {
  const repo = repoFalso({ sala, estado });
  const o = { cargar: vi.fn(async () => catalogo), alFallar: vi.fn(), reloj };
  const anfitrion = await arrancarAnfitrion(C, repo, o);
  return { repo, reloj, anfitrion, ...o };
}

async function empezada(opciones) {
  const x = await arrancar(opciones);
  expect(await x.anfitrion.empezar()).toEqual(LISTA);
  await esperar();
  return x;
}

// Una partida de opening guardada por esta pestaña antes de recargar.
const guardada = (opciones, cambios = {}, jugadores = [{ id: 'u1', nombre: 'Ana' }, { id: 'u2', nombre: 'Leo' }, { id: 'm1', nombre: 'Mando' }]) =>
  Object.assign(crearPartida(jugadores, opciones, CATALOGO.slice(0, 5)), { rechazados: [], sesion: 'antes' }, cambios);

// u1 pulsa y, cerrada la ventana, le toca responder.
async function turnoDe(x, uid = 'u1') {
  await x.repo.enviar([uid, 'pulsar', { carta: x.anfitrion.g().actual.id }]);
  x.reloj.avanzar(300);
  await esperar();
  expect(x.anfitrion.g().ronda.turno.uid).toBe(uid);
}

test('el registro de juegos lleva el opening', () => {
  expect(JUEGOS.opening).toBe(juegoOpening);
  expect(JUEGOS.anio).toBeDefined();
});

describe('empezar', () => {
  test('con años: carga solo esos años, el mazo es de ellos, sin repetir anime, y los jugadores por nombre', async () => {
    const { repo, anfitrion, cargar } = await empezada();
    const g = anfitrion.g();
    expect(cargar).toHaveBeenCalledTimes(1);
    expect(cargar).toHaveBeenCalledWith({ desde: 2010, hasta: 2019 });
    expect(g.mazo.length + 1).toBe(5);
    const todas = [g.actual, ...g.mazo];
    for (const o of todas) {
      expect(o.anio).toBeGreaterThanOrEqual(2010);
      expect(o.anio).toBeLessThanOrEqual(2019);
    }
    expect(new Set(todas.map((o) => o.anime)).size).toBe(todas.length);
    expect(g.jugadores).toEqual([
      { uid: 'u1', nombre: 'Ana', puntos: 0 },
      { uid: 'u2', nombre: 'Leo', puntos: 0 },
      { uid: 'm1', nombre: 'Mando', puntos: 0 },
    ]);
    expect(repo.estados).toEqual(['jugando']);
    const p = repo.ultimoPublico();
    expect(p.juego).toBe('opening');
    expect(p.actual).toEqual({ id: g.actual.id }); // P11: sin audio
    expect(JSON.stringify(p)).not.toContain('.ogg');
    expect(p.rechazados).toEqual([]);
  });

  test('sin años: de 2000 a hoy', async () => {
    const { anfitrion, cargar } = await empezada({ sala: salaOpening({ canciones: 15, modo: 'hablada' }), catalogo: [...CLASICOS, ...CATALOGO] });
    expect(cargar).toHaveBeenCalledWith({ desde: 2000, hasta: new Date().getFullYear() });
    const g = anfitrion.g();
    for (const o of [g.actual, ...g.mazo]) expect(o.anio).toBeGreaterThanOrEqual(2000);
    expect(g.total).toBe(15);
  });

  test('crear carga solo los años de la sala y hace el mazo con sus filtros', async () => {
    const cargar = vi.fn(async () => [1, 2, 3, 4, 5, 6].map((i) => ({ ...op(i, `A${i}`, 2011), tipo: i % 2 ? 'ED' : 'OP', puesto: 1, franquicia: `f${i}` })));
    const r = await juegoOpening.crear(() => [{ id: 'u1', nombre: 'Ana' }], { canciones: 5, desde: 2010, hasta: 2012, tipos: 'ed', popularidad: 'todos' }, { cargar });
    expect(cargar).toHaveBeenCalledWith({ desde: 2010, hasta: 2012 });
    expect(r).toEqual({ error: 'sin-openings' }); // 3 ED < MIN_OPENINGS
  });

  test('crear con openings y endings y todos: entran los seis', async () => {
    const cargar = vi.fn(async () => [1, 2, 3, 4, 5, 6].map((i) => ({ ...op(i, `A${i}`, 2011), tipo: i % 2 ? 'ED' : 'OP', puesto: 15, franquicia: `f${i}` })));
    const lista = () => [{ id: 'u1', nombre: 'Ana' }];
    const { g } = await juegoOpening.crear(lista, { canciones: 10, desde: 2010, hasta: 2012, tipos: 'op-ed', popularidad: 'todos' }, { cargar });
    expect(g.total).toBe(6);
    expect(new Set([g.actual, ...g.mazo].map((o) => o.tipo))).toEqual(new Set(['OP', 'ED']));
    // Con «conocidos», puesto 15 no entra en ninguna (12 desde 2000).
    expect(await juegoOpening.crear(lista, { canciones: 10, desde: 2010, hasta: 2012, tipos: 'op-ed' }, { cargar })).toEqual({ error: 'sin-openings' });
  });

  test('con un solo jugador en la sala', async () => {
    const { anfitrion } = await arrancar({ sala: salaOpening(undefined, { u1: { nombre: 'Ana', conectado: true } }) });
    expect(await anfitrion.empezar()).toEqual(LISTA);
  });

  test('sin jugadores no empieza', async () => {
    const { repo, anfitrion, cargar } = await arrancar({ sala: salaOpening(undefined, {}) });
    expect(await anfitrion.empezar()).toEqual({ ok: false, motivo: 'pocos-jugadores' });
    expect(cargar).not.toHaveBeenCalled();
    expect(anfitrion.g()).toBeNull();
    expect(repo.estados).toEqual([]);
  });

  test('si se van todos mientras carga el catálogo, no empieza', async () => {
    let soltar;
    const repo = repoFalso({ sala: salaOpening() });
    const cargar = vi.fn(() => new Promise((ok) => { soltar = () => ok(CATALOGO); }));
    const anfitrion = await arrancarAnfitrion(C, repo, { cargar, reloj: relojFalso() });
    const empezando = anfitrion.empezar();
    await esperar();
    await repo.cambiarSala((s) => { s.jugadores = {}; });
    soltar();
    expect(await empezando).toEqual({ ok: false, motivo: 'pocos-jugadores' });
    expect(repo.estados).toEqual([]);
  });

  test('sin bastantes canciones con las opciones no empieza', async () => {
    const { repo, anfitrion } = await arrancar({ catalogo: CATALOGO.slice(0, 3) });
    expect(await anfitrion.empezar()).toEqual({ ok: false, motivo: 'sin-openings' });
    expect(anfitrion.g()).toBeNull();
    expect(repo.estados).toEqual([]);
  });
});

describe('jugar', () => {
  test('pulsador: en el mismo lote gana la menor hora del servidor al cerrar la ventana', async () => {
    const { repo, reloj, anfitrion } = await empezada();
    const id = anfitrion.g().actual.id;
    await repo.enviar(['u1', 'pulsar', { carta: id }, 1050], ['u2', 'pulsar', { carta: id }, 1000]);
    expect(anfitrion.g().fase).toBe('pulsado');
    reloj.avanzar(300);
    await esperar();
    expect(anfitrion.g().fase).toBe('respondiendo');
    expect(anfitrion.g().ronda.turno.uid).toBe('u2');
    expect(repo.ultimoPublico().fase).toBe('respondiendo');
  });

  test('recargada en respondiendo: el reloj vence el turno escrito tras el margen', async () => {
    const estado = guardada({ modo: 'escrita' });
    estado.fase = 'respondiendo';
    estado.ronda.turno = { uid: 'u1', limite: 10000 };
    const reloj = relojFalso();
    const { repo, anfitrion } = await arrancar({ sala: { ...salaOpening(), meta: { ...salaOpening().meta, estado: 'jugando' } }, estado, reloj });
    await esperar();
    expect(anfitrion.g().fase).toBe('respondiendo');
    reloj.t = 11500;
    reloj.avanzar(0);
    await esperar();
    expect(anfitrion.g().fase).toBe('respondiendo');
    const guardados = repo.privados.length;
    const publicados = repo.publicados.length;
    reloj.avanzar(1);
    await esperar();
    expect(anfitrion.g().ronda.respuestas[0]).toMatchObject({ uid: 'u1', texto: null });
    expect(anfitrion.g().fase).not.toBe('respondiendo');
    expect(repo.privados.length).toBeGreaterThan(guardados);
    expect(repo.publicados.length).toBeGreaterThan(publicados);
    expect(repo.privados.at(-1).ronda.respuestas).toHaveLength(1);
  });

  test('un jugador no puntúa; el mando sí', async () => {
    const x = await empezada();
    await turnoDe(x, 'u1');
    const id = x.anfitrion.g().actual.id;
    const puntuar = { carta: id, turno: 0, cancion: true, artista: true, anime: true };
    await x.repo.enviar(['u2', 'puntuar', puntuar]);
    expect(x.anfitrion.g().jugadores.map((j) => j.puntos)).toEqual([0, 0, 0]);
    expect(x.anfitrion.g().fase).toBe('respondiendo');
    await x.repo.enviar(['m1', 'puntuar', puntuar]);
    expect(x.anfitrion.g().jugadores.find((j) => j.uid === 'u1').puntos).toBe(6);
  });
});

describe('entrar y salir', () => {
  test('llega uno nuevo con la partida empezada: entra al final', async () => {
    const { repo, anfitrion } = await empezada();
    await repo.cambiarSala((s) => { s.jugadores.u4 = { nombre: 'Eva', conectado: true }; });
    expect(anfitrion.g().jugadores.at(-1)).toEqual({ uid: 'u4', nombre: 'Eva', puntos: 0 });
    expect(repo.ultimoPublico().jugadores.at(-1)).toEqual({ uid: 'u4', nombre: 'Eva', puntos: 0 });
    expect(anfitrion.g().rechazados).toEqual([]);
  });

  test('expulsar lo saca de la sala y de la partida, y se guarda', async () => {
    const { repo, anfitrion } = await empezada();
    await repo.enviar(['m1', 'expulsar', { uid: 'u2' }]);
    await esperar();
    expect(repo.expulsados).toEqual(['u2']);
    expect(anfitrion.g().jugadores.map((j) => j.uid)).not.toContain('u2');
    expect(repo.privados.at(-1).jugadores.map((j) => j.uid)).not.toContain('u2');
  });

  test('desconectarse no saca de la partida', async () => {
    const { repo, anfitrion } = await empezada();
    await repo.cambiarSala((s) => { s.jugadores.u1.conectado = false; });
    expect(anfitrion.g().jugadores.map((j) => j.uid)).toContain('u1');
  });

  test('quitarSalidos solo dice true si quita a alguno', () => {
    const g = guardada({ modo: 'hablada' });
    expect(juegoOpening.quitarSalidos(g, ['u1', 'u2', 'm1'])).toBe(false);
    expect(juegoOpening.quitarSalidos(g, ['u1'])).toBe(true);
    expect(g.jugadores.map((j) => j.uid)).toEqual(['u1']);
  });
});

describe('la pantalla', () => {
  test('finTiempo revela y un siguiente repetido con la misma carta solo pasa una', async () => {
    const { anfitrion } = await empezada();
    const id = anfitrion.g().actual.id;
    anfitrion.accionLocal('finTiempo', { carta: id });
    expect(anfitrion.g().fase).toBe('revelada');
    anfitrion.accionLocal('siguiente', { carta: id });
    anfitrion.accionLocal('siguiente', { carta: id });
    expect(anfitrion.g().numero).toBe(2);
  });

  test('sin la carta, sus acciones no se aplican', async () => {
    const { anfitrion } = await empezada();
    anfitrion.accionLocal('finTiempo');
    expect(anfitrion.g().fase).toBe('sonando');
  });

  test('la pantalla no pulsa: no es un jugador', async () => {
    const { anfitrion } = await empezada();
    anfitrion.accionLocal('pulsar', { carta: anfitrion.g().actual.id });
    expect(anfitrion.g().fase).toBe('sonando');
  });
});

describe('después de la partida', () => {
  test('revancha: los mismos jugadores en su orden, con 0 puntos', async () => {
    const jugadores = [{ id: 'm1', nombre: 'Mando' }, { id: 'u2', nombre: 'Leo' }, { id: 'u1', nombre: 'Ana' }];
    const estado = guardada({ modo: 'hablada' }, { fase: 'final' }, jugadores);
    estado.jugadores.forEach((j, i) => { j.puntos = 3 * i; });
    const { anfitrion } = await arrancar({ sala: { ...salaOpening(), meta: { ...salaOpening().meta, estado: 'final' } }, estado });
    await esperar();
    expect(await anfitrion.revancha()).toEqual(LISTA);
    const g = anfitrion.g();
    expect(g.jugadores).toEqual([
      { uid: 'm1', nombre: 'Mando', puntos: 0 },
      { uid: 'u2', nombre: 'Leo', puntos: 0 },
      { uid: 'u1', nombre: 'Ana', puntos: 0 },
    ]);
    expect(g.numero).toBe(1);
    expect(g.fase).toBe('sonando');
  });

  test('el reloj no cambia una partida terminada', () => {
    const g = guardada({ modo: 'escrita' }, { fase: 'final' });
    g.ronda.turno = { uid: 'u1', limite: 0 };
    const antes = structuredClone(g);
    expect(juegoOpening.alPasarTiempo(g, 1e9)).toBe(false);
    expect(g).toEqual(antes);
  });
});
