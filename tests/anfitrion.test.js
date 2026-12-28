import { describe, expect, test, vi } from 'vitest';
import { arrancarAnfitrion } from '../src/online/anfitrion.js';
import { aPublico, crearPartida } from '../src/online/partida-anio.js';
import { CANCIONES } from '../src/juego-anio/canciones.js';

const C = 'ABCD';
const TOKEN = 'token-del-mando';
const opciones = { meta: 5, musica: 'todo', epoca: '0' };
const conAudio = (lista) => lista.map((c) => ({ ...c, audio: `a${c.id}` }));

const salaBase = () => ({
  meta: { anfitrion: 'host', mandos: { m1: true }, opciones, estado: 'espera' },
  equipos: { ea: { nombre: 'Azules' }, eb: { nombre: 'Rojos' }, ev: { nombre: 'Amarillos' } },
  jugadores: {
    u1: { nombre: 'Ana', equipo: 'ea', conectado: true },
    u2: { nombre: 'Leo', equipo: 'ea', conectado: true },
    u3: { nombre: 'Eva', equipo: 'eb', conectado: true },
    m1: { nombre: 'Mando', conectado: true },
    ux: { nombre: 'Ian', equipo: 'fantasma', conectado: true }, // su equipo no existe
  },
  publico: null,
});

// Repositorio en memoria con las funciones de repo.js que usa el anfitrión. Como Firebase, avisa a las
// escuchas en cuanto se escribe, también dentro del propio bucle.
function repoFalso({ estado = null, sala = salaBase() } = {}) {
  const cbs = {};
  let n = 0;
  const r = {
    sala, acciones: [], solicitudes: {},
    publicados: [], privados: [], mandos: [], expulsados: [], estados: [], borradas: [], solicitudesBorradas: [],
    leerPrivado: async () => ({ estado: estado && structuredClone(estado), tokenMando: TOKEN }),
    escucharSala: (_, cb) => { cbs.sala = cb; cb(structuredClone(r.sala)); return () => { cbs.sala = null; }; },
    escucharAcciones: (_, cb) => { cbs.acciones = cb; cb([...r.acciones]); return () => { cbs.acciones = null; }; },
    escucharSolicitudes: (_, cb) => { cbs.solicitudes = cb; cb({ ...r.solicitudes }); return () => { cbs.solicitudes = null; }; },
    publicar: async (_, p) => { r.publicados.push(structuredClone(p)); },
    guardarPrivado: async (_, g) => { r.privados.push(structuredClone(g)); },
    ponerEstado: async (_, e) => { r.estados.push(e); },
    anadirMando: async (_, uid) => { r.mandos.push(uid); },
    expulsar: async (_, uid) => { r.expulsados.push(uid); r.cambiarSala((s) => { delete s.jugadores[uid]; }); },
    borrarAccion: async (_, key) => {
      r.borradas.push(key);
      r.acciones = r.acciones.filter((a) => a.key !== key);
      cbs.acciones?.([...r.acciones]);
    },
    borrarSolicitud: async (_, uid) => {
      r.solicitudesBorradas.push(uid);
      delete r.solicitudes[uid];
      cbs.solicitudes?.({ ...r.solicitudes });
    },
    // Lo que harían los móviles
    enviar(...lista) {
      for (const [uid, tipo, datos = {}] of lista) r.acciones.push({ key: `k${String(n++).padStart(3, '0')}`, uid, tipo, datos });
      cbs.acciones?.([...r.acciones]);
    },
    cambiarSala(cambio) {
      cambio(r.sala);
      cbs.sala?.(structuredClone(r.sala));
    },
    pedirMando(uid, token) {
      r.solicitudes[uid] = token;
      cbs.solicitudes?.({ ...r.solicitudes });
    },
    escuchando: () => Object.values(cbs).some(Boolean),
    ultimoPublico: () => r.publicados.at(-1),
  };
  return r;
}

async function arrancar(opts) {
  const repo = repoFalso(opts);
  const cargar = vi.fn(async (lista) => conAudio(lista));
  const alCambiar = vi.fn();
  const anfitrion = await arrancarAnfitrion(C, repo, { alCambiar, cargar });
  return { repo, anfitrion, cargar, alCambiar };
}

async function empezada(opts) {
  const x = await arrancar(opts);
  expect(await x.anfitrion.empezar()).toBe(true);
  return x;
}

describe('empezar', () => {
  test('crea la partida con todas las canciones del filtro, publica, guarda y pone la sala en juego', async () => {
    const { repo, anfitrion, cargar, alCambiar } = await empezada();
    const g = anfitrion.g();
    expect(cargar).toHaveBeenCalledTimes(1);
    expect(cargar.mock.calls[0][0]).toHaveLength(CANCIONES.length); // musica 'todo', epoca 0
    expect(g.mazo.length + g.equipos.length + 1).toBe(CANCIONES.length);
    expect(repo.ultimoPublico()).toEqual(structuredClone(aPublico(g)));
    expect(repo.privados.at(-1)).toEqual({ ...structuredClone(g), procesadas: [] });
    expect(repo.estados).toEqual(['jugando']);
    expect(alCambiar).toHaveBeenCalledWith(g);
  });

  test('solo equipos con jugadores, en el orden de la sala de espera; un equipo que no existe no cuenta', async () => {
    const { anfitrion } = await empezada();
    expect(anfitrion.g().equipos.map((e) => [e.id, e.nombre])).toEqual([['ea', 'Azules'], ['eb', 'Rojos']]);
  });

  test('con las opciones de la sala filtra las canciones como "Jugar aquí"', async () => {
    const sala = salaBase();
    sala.meta.opciones = { meta: 5, musica: 'es', epoca: '2000' };
    const { cargar } = await empezada({ sala });
    const esperadas = CANCIONES.filter((c) => c.lang === 'es' && c.year >= 2000);
    expect(cargar.mock.calls[0][0]).toEqual(esperadas);
  });

  test('sin dos equipos con jugadores o sin canciones suficientes no empieza', async () => {
    const sala = salaBase();
    delete sala.jugadores.u3;
    const solo = await arrancar({ sala });
    expect(await solo.anfitrion.empezar()).toBe(false);
    expect(solo.cargar).not.toHaveBeenCalled();

    const pocas = await arrancar();
    pocas.cargar.mockResolvedValueOnce(conAudio(CANCIONES.slice(0, 19))); // hacen falta 2 × 5 + 10
    expect(await pocas.anfitrion.empezar()).toBe(false);
    expect(pocas.anfitrion.g()).toBeNull();
    expect(pocas.repo.estados).toEqual([]);
  });

  test('pulsar dos veces mientras carga hace una sola carga', async () => {
    const { anfitrion, cargar } = await arrancar();
    const [a, b] = await Promise.all([anfitrion.empezar(), anfitrion.empezar()]);
    expect([a, b]).toEqual([true, true]);
    expect(cargar).toHaveBeenCalledTimes(1);
  });

  test('un mando puede empezar con una acción; un jugador no', async () => {
    const { repo, anfitrion } = await arrancar();
    repo.enviar(['u1', 'empezar']);
    await vi.waitFor(() => expect(repo.borradas).toHaveLength(1));
    expect(anfitrion.g()).toBeNull();
    repo.enviar(['m1', 'empezar']);
    await vi.waitFor(() => expect(anfitrion.g()).not.toBeNull());
    expect(repo.estados).toEqual(['jugando']);
  });
});

describe('acciones', () => {
  test('dos confirmar del mismo equipo en el mismo lote: se aplica el primero y se borran las dos', async () => {
    const { repo, anfitrion } = await empezada();
    const publicadas = repo.publicados.length;
    repo.enviar(['u1', 'confirmar', { pos: 0 }], ['u2', 'confirmar', { pos: 1 }]);
    const g = anfitrion.g();
    expect(g.fase).toBe('retos');
    expect(g.pos).toBe(0);
    expect(repo.borradas).toEqual(['k000', 'k001']);
    expect(repo.acciones).toEqual([]);
    expect(repo.publicados).toHaveLength(publicadas + 1);
    expect(repo.ultimoPublico().pos).toBe(0);
    expect(repo.privados.at(-1).procesadas).toEqual(['k000', 'k001']);
  });

  test('si una acción del lote cambia la sala, el lote se sigue en orden y se guarda una sola vez', async () => {
    const { repo, anfitrion } = await empezada();
    const guardadas = repo.privados.length;
    // expulsar escribe en la sala y la escucha avisa en mitad del lote
    repo.enviar(['m1', 'expulsar', { uid: 'u3' }], ['u1', 'confirmar', { pos: 0 }]);
    expect(anfitrion.g().fase).toBe('retos');
    expect(repo.privados).toHaveLength(guardadas + 1);
    expect(repo.privados.at(-1).procesadas).toEqual(['k000', 'k001']);
  });

  test('una acción de alguien que no está en la sala se borra sin aplicarse', async () => {
    const { repo, anfitrion, alCambiar } = await empezada();
    alCambiar.mockClear();
    repo.enviar(['intruso', 'confirmar', { pos: 0 }]);
    expect(anfitrion.g().fase).toBe('colocar');
    expect(repo.borradas).toEqual(['k000']);
    expect(alCambiar).not.toHaveBeenCalled();
  });

  test('antes de empezar las acciones de juego se borran sin más', async () => {
    const { repo, anfitrion } = await arrancar();
    repo.enviar(['u1', 'confirmar', { pos: 0 }]);
    expect(repo.borradas).toEqual(['k000']);
    expect(anfitrion.g()).toBeNull();
    expect(repo.publicados).toEqual([]);
  });

  test('jugar por otro equipo (comoEquipo) solo vale si quien lo manda es mando', async () => {
    const { repo, anfitrion } = await empezada();
    repo.enviar(['u3', 'confirmar', { pos: 0, comoEquipo: 'ea' }]);
    expect(anfitrion.g().fase).toBe('colocar');
    repo.enviar(['m1', 'confirmar', { pos: 0, comoEquipo: 'ea' }]);
    expect(anfitrion.g().fase).toBe('retos');
  });

  test('accionLocal: la pantalla actúa como mando', async () => {
    const { repo, anfitrion, alCambiar } = await empezada();
    alCambiar.mockClear();
    anfitrion.accionLocal('confirmar', { pos: 0, comoEquipo: 'ea' });
    expect(anfitrion.g().fase).toBe('retos');
    expect(alCambiar).toHaveBeenCalledTimes(1);
    expect(repo.ultimoPublico().fase).toBe('retos');
  });

  test('un jugador cuyo equipo ya no existe no juega por él', async () => {
    const { repo, anfitrion } = await empezada();
    repo.cambiarSala((s) => { delete s.equipos.ea; });
    repo.enviar(['u1', 'confirmar', { pos: 0 }]);
    expect(anfitrion.g().fase).toBe('colocar');
  });
});

describe('recuperación', () => {
  test('con una partida guardada en fase retos sigue donde estaba sin llamar a empezar', async () => {
    const g = crearPartida([{ id: 'ea', nombre: 'Azules' }, { id: 'eb', nombre: 'Rojos' }], { meta: 5 }, conAudio(CANCIONES));
    g.expulsados = [];
    g.rechazados = [];
    g.fase = 'retos';
    g.pos = 0;
    const { repo, anfitrion, cargar } = await arrancar({ estado: g });
    expect(anfitrion.g().fase).toBe('retos');
    expect(anfitrion.g().procesadas).toBeUndefined();
    expect(cargar).not.toHaveBeenCalled();
    expect(repo.ultimoPublico()).toEqual(structuredClone(aPublico(anfitrion.g())));
    // y sigue atendiendo acciones
    repo.enviar(['u3', 'retar', { pos: 1 }]);
    expect(anfitrion.g().retos).toEqual([{ equipo: 1, pos: 1 }]);
    expect(await anfitrion.empezar()).toBe(true);
    expect(repo.estados).toEqual([]);
  });

  test('las acciones ya aplicadas antes de recargar se borran sin aplicarlas otra vez', async () => {
    const primera = await empezada();
    primera.repo.enviar(['u1', 'saltar']); // cuesta una ficha: aplicarla dos veces se notaría
    const guardada = primera.repo.privados.at(-1);
    expect(guardada.procesadas).toEqual(['k000']);
    expect(guardada.equipos[0].fichas).toBe(1);
    // Se recarga antes de que se borre: la acción sigue en la sala.
    const repo = repoFalso({ estado: guardada });
    repo.enviar(['u1', 'saltar'], ['u1', 'confirmar', { pos: 0 }]);
    const anfitrion = await arrancarAnfitrion(C, repo, { cargar: vi.fn() });
    expect(repo.borradas).toEqual(['k000', 'k001']);
    expect(anfitrion.g().equipos[0].fichas).toBe(1);
    expect(anfitrion.g().fase).toBe('retos'); // la nueva sí se aplica
  });
});

describe('mando', () => {
  test('con el token de mando se da el mando una sola vez y la solicitud se borra', async () => {
    const { repo } = await arrancar();
    repo.pedirMando('u3', TOKEN);
    repo.pedirMando('u3', TOKEN);
    expect(repo.mandos).toEqual(['u3']);
    expect(repo.solicitudesBorradas).toEqual(['u3', 'u3']);
    expect(repo.solicitudes).toEqual({});
  });

  test('con otro token no se da el mando, pero la solicitud se borra igual', async () => {
    const { repo } = await arrancar();
    repo.pedirMando('u1', 'falso');
    expect(repo.mandos).toEqual([]);
    expect(repo.solicitudesBorradas).toEqual(['u1']);
  });

  test('las solicitudes que había al arrancar también se atienden', async () => {
    const repo = repoFalso();
    repo.solicitudes.u2 = TOKEN;
    await arrancarAnfitrion(C, repo, { cargar: vi.fn() });
    expect(repo.mandos).toEqual(['u2']);
    expect(repo.solicitudes).toEqual({});
  });
});

describe('equipos que llegan tarde', () => {
  test('un equipo nuevo con jugador entra al final y aparece en lo publicado', async () => {
    const { repo, anfitrion } = await empezada();
    repo.cambiarSala((s) => {
      s.equipos.ec = { nombre: 'Aaa primero por nombre' };
      s.jugadores.u4 = { nombre: 'Noa', equipo: 'ec', conectado: true };
    });
    expect(anfitrion.g().equipos.map((e) => e.id)).toEqual(['ea', 'eb', 'ec']);
    expect(repo.ultimoPublico().equipos.map((e) => e.id)).toEqual(['ea', 'eb', 'ec']);
    expect(repo.ultimoPublico().equipos[2].linea).toHaveLength(1);
  });

  test('un equipo nuevo sin jugadores no entra', async () => {
    const { repo, anfitrion } = await empezada();
    const publicadas = repo.publicados.length;
    repo.cambiarSala((s) => { s.equipos.ec = { nombre: 'Vacío' }; });
    expect(anfitrion.g().equipos).toHaveLength(2);
    expect(repo.publicados).toHaveLength(publicadas);
  });

  test('si no quedan cartas para uno más, va a rechazados y se publica', async () => {
    const { repo, anfitrion, cargar } = await arrancar();
    // 20 cartas y meta 5: caben 4 equipos (4 × 4 + 1 = 17), no 5 (21).
    cargar.mockResolvedValueOnce(conAudio(CANCIONES.slice(0, 20)));
    await anfitrion.empezar();
    repo.cambiarSala((s) => {
      ['ec', 'ed', 'ee'].forEach((id, i) => {
        s.equipos[id] = { nombre: `Tarde ${i + 1}` };
        s.jugadores[`t${i}`] = { nombre: `T${i}`, equipo: id, conectado: true };
      });
    });
    expect(anfitrion.g().equipos.map((e) => e.id)).toEqual(['ea', 'eb', 'ec', 'ed']);
    expect(repo.ultimoPublico().rechazados).toEqual(['ee']);
    // y no se vuelve a intentar con cada cambio
    const publicadas = repo.publicados.length;
    repo.cambiarSala((s) => { s.jugadores.t2.conectado = false; });
    expect(repo.publicados).toHaveLength(publicadas);
  });
});

describe('expulsar', () => {
  test('un mando expulsa: se saca de la sala y sus acciones se ignoran aunque vuelva a escribir su nodo', async () => {
    const { repo, anfitrion } = await empezada();
    repo.enviar(['m1', 'expulsar', { uid: 'u3' }]);
    expect(repo.expulsados).toEqual(['u3']);
    expect(repo.ultimoPublico().expulsados).toEqual(['u3']);
    expect(repo.privados.at(-1).expulsados).toEqual(['u3']);

    repo.cambiarSala((s) => { s.jugadores.u3 = { nombre: 'Eva', equipo: 'eb', conectado: true }; });
    repo.enviar(['u1', 'confirmar', { pos: 0 }]);
    repo.enviar(['u3', 'retar', { pos: 1 }]);
    expect(anfitrion.g().retos).toEqual([]);
    expect(repo.acciones).toEqual([]);
    // tampoco consigue el mando con el token
    repo.pedirMando('u3', TOKEN);
    expect(repo.mandos).toEqual([]);
  });

  test('un mando expulsado ya no manda, aunque su mando tarde en desaparecer de meta', async () => {
    const { repo, anfitrion } = await empezada();
    anfitrion.accionLocal('expulsar', { uid: 'm1' });
    repo.cambiarSala((s) => { s.jugadores.m1 = { nombre: 'Mando', conectado: true }; });
    expect(repo.sala.meta.mandos.m1).toBe(true); // el repo falso no lo quita de meta
    repo.enviar(['m1', 'pasarTurno']);
    expect(anfitrion.g().turno).toBe(0);
  });

  test('un expulsado no cuenta como jugador: su equipo no entra al empezar', async () => {
    const { repo, anfitrion } = await arrancar();
    repo.cambiarSala((s) => {
      s.equipos.ec = { nombre: 'Otro' };
      s.jugadores.u5 = { nombre: 'Max', equipo: 'ec', conectado: true };
    });
    anfitrion.accionLocal('expulsar', { uid: 'u5' });
    repo.cambiarSala((s) => { s.jugadores.u5 = { nombre: 'Max', equipo: 'ec', conectado: true }; });
    await anfitrion.empezar();
    expect(anfitrion.g().equipos.map((e) => e.id)).toEqual(['ea', 'eb']);
    expect(anfitrion.g().expulsados).toEqual(['u5']);
  });

  test('un jugador sin mando no puede expulsar, y nadie expulsa al anfitrión', async () => {
    const { repo } = await empezada();
    repo.enviar(['u1', 'expulsar', { uid: 'u3' }], ['m1', 'expulsar', { uid: 'host' }]);
    expect(repo.expulsados).toEqual([]);
    expect(repo.borradas).toEqual(['k000', 'k001']);
  });

  test('la lista de expulsados se recupera al recargar', async () => {
    const primera = await empezada();
    primera.repo.enviar(['m1', 'expulsar', { uid: 'u3' }]);
    const repo = repoFalso({ estado: primera.repo.privados.at(-1) });
    await arrancarAnfitrion(C, repo, { cargar: vi.fn() });
    repo.enviar(['u3', 'retar', { pos: 1 }]);
    expect(repo.borradas).toEqual(['k000']);
    expect(repo.publicados).toHaveLength(1); // solo la de recuperar
  });
});

test('parar suelta todas las escuchas', async () => {
  const { repo, anfitrion } = await arrancar();
  expect(repo.escuchando()).toBe(true);
  anfitrion.parar();
  expect(repo.escuchando()).toBe(false);
});
