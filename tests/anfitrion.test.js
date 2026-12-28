import { describe, expect, test, vi } from 'vitest';
import { arrancarAnfitrion } from '../src/online/anfitrion.js';
import { juegoAnio } from '../src/online/juegos/anio.js';
import { aPublico, crearPartida } from '../src/online/partida-anio.js';
import { CANCIONES } from '../src/juego-anio/canciones.js';
import { siguiente } from '../src/juego-anio/reglas.js';

const C = 'ABCD';
const TOKEN = 'token-del-mando';
const opciones = { meta: 5, musica: 'todo', epoca: '0' };
const conAudio = (lista) => lista.map((c) => ({ ...c, audio: `a${c.id}` }));
const clon = (x) => (x == null ? x : structuredClone(x));
const LISTA = { ok: true };
const esperar = () => new Promise((ok) => setTimeout(ok));

const salaBase = () => ({
  meta: { anfitrion: 'host', mandos: { m1: true }, juego: 'anio', opciones, estado: 'espera' },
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

// Repositorio en memoria con las funciones de repo.js que usa el anfitrión. Como Firebase, avisa a
// todas las escuchas en cuanto se escribe, también dentro del propio bucle. Varios bucles pueden
// compartirlo (varias pestañas).
// salaTarde: escucharSala avisa la primera vez más tarde, como en Firebase (espera a todos los hijos).
// privadoTarde: los avisos de privado se quedan en cola hasta entregarPrivado(), como una red lenta.
// Las transacciones sobre privado se resuelven en el "servidor" (este objeto) en el momento de la llamada.
function repoFalso({ estado = null, sala = salaBase(), salaTarde = false, privadoTarde = false } = {}) {
  const oyentes = { sala: new Set(), acciones: new Set(), solicitudes: new Set(), privado: new Set() };
  const valor = {
    sala: () => clon(r.sala),
    acciones: () => [...r.acciones],
    solicitudes: () => ({ ...r.solicitudes }),
    privado: () => clon(r.estado),
  };
  const enCola = [];
  const avisarYa = (tipo) => [...oyentes[tipo]].forEach((cb) => cb(valor[tipo]()));
  const avisar = (tipo) => {
    if (tipo === 'privado' && r.privadoTarde) {
      const v = valor.privado();
      enCola.push(() => [...oyentes.privado].forEach((cb) => cb(clon(v))));
    } else avisarYa(tipo);
  };
  const escuchar = (tipo) => (_, cb) => {
    oyentes[tipo].add(cb);
    if (tipo === 'sala' && salaTarde) setTimeout(() => oyentes.sala.has(cb) && cb(valor.sala()));
    else cb(valor[tipo]());
    return () => oyentes[tipo].delete(cb);
  };
  const falla = (nombre) => {
    if (r.fallar.has(nombre)) throw new Error(`falla ${nombre}`);
  };
  let n = 0;
  const r = {
    sala, estado: clon(estado), acciones: [], solicitudes: {}, fallar: new Set(), privadoTarde,
    entregarPrivado: () => enCola.splice(0).forEach((f) => f()),
    borrarTarde: false, borradosEnCola: [],
    confirmarBorrados: () => r.borradosEnCola.splice(0).forEach((ok) => ok()),
    orden: [], rechazadas: [], reclamos: [], publicados: [], privados: [], mandos: [], expulsados: [], estados: [], borradas: [], solicitudesBorradas: [],
    leerPrivado: async () => ({ estado: clon(r.estado), tokenMando: TOKEN }),
    escucharSala: escuchar('sala'),
    escucharAcciones: escuchar('acciones'),
    escucharSolicitudes: escuchar('solicitudes'),
    escucharPrivado: escuchar('privado'),
    guardarPrivadoSi: async (_, g, sesion) => {
      falla('guardarPrivado');
      if (r.estado && r.estado.sesion !== sesion) {
        r.rechazadas.push(clon(g));
        return false;
      }
      r.orden.push('privado');
      r.privados.push(clon(g));
      r.estado = clon(g);
      avisar('privado');
      return true;
    },
    reclamarPrivado: async (_, sesion) => {
      if (!r.estado) return null;
      r.estado = { ...clon(r.estado), sesion };
      r.reclamos.push(sesion);
      avisar('privado');
      return clon(r.estado);
    },
    publicar: async (_, p) => {
      falla('publicar');
      r.orden.push('publico');
      r.publicados.push(clon(p));
      r.sala.publico = clon(p);
      avisar('sala');
    },
    ponerEstado: async (_, e) => {
      r.orden.push('estado');
      r.estados.push(e);
      r.sala.meta.estado = e;
      avisar('sala');
    },
    anadirMando: async (_, uid) => { r.mandos.push(uid); },
    expulsar: async (_, uid) => {
      r.expulsados.push(uid);
      r.cambiarSala((s) => {
        delete s.jugadores[uid];
        delete s.meta.mandos?.[uid];
      });
    },
    borrarAccion: async (_, key) => {
      if (r.borrarTarde) await new Promise((ok) => r.borradosEnCola.push(ok)); // sin confirmar aún
      r.orden.push('borrar');
      r.borradas.push(key);
      r.acciones = r.acciones.filter((a) => a.key !== key);
      avisar('acciones');
    },
    borrarSolicitud: async (_, uid) => {
      r.solicitudesBorradas.push(uid);
      delete r.solicitudes[uid];
      avisar('solicitudes');
    },
    // Lo que harían los móviles
    enviar(...lista) {
      for (const [uid, tipo, datos = {}] of lista) r.acciones.push({ key: `k${String(n++).padStart(3, '0')}`, uid, tipo, datos });
      avisar('acciones');
      return esperar(); // lo que hace el bucle después de guardar va en otra vuelta
    },
    cambiarSala(cambio) {
      cambio(r.sala);
      avisar('sala');
      return esperar();
    },
    pedirMando(uid, token) {
      r.solicitudes[uid] = token;
      avisar('solicitudes');
      return esperar();
    },
    escuchando: () => Object.values(oyentes).some((s) => s.size > 0),
    ultimoPublico: () => r.publicados.at(-1),
  };
  return r;
}

const opcionesBucle = (extra = {}) => ({
  cargar: vi.fn(async (lista) => conAudio(lista)),
  alCambiar: vi.fn(),
  alFallar: vi.fn(),
  alOtraPestana: vi.fn(),
  ...extra,
});

async function arrancar(opts, extra) {
  const repo = opts?.repo ?? repoFalso(opts);
  const o = opcionesBucle(extra);
  const anfitrion = await arrancarAnfitrion(C, repo, o);
  return { repo, anfitrion, ...o };
}

async function empezada(opts, extra) {
  const x = await arrancar(opts, extra);
  expect(await x.anfitrion.empezar()).toEqual(LISTA);
  return x;
}

const partidaGuardada = (cambios = {}) => {
  const g = crearPartida([{ id: 'ea', nombre: 'Azules' }, { id: 'eb', nombre: 'Rojos' }], { meta: 5 }, conAudio(CANCIONES));
  return Object.assign(g, { rechazados: [], sesion: 'antes-de-recargar' }, cambios);
};
// R12: saltar lleva la carta que suena en g.
const saltar = (g) => ['u1', 'saltar', { carta: g.carta.id }];
const sinFirma = ({ procesadas: _p, sesion: _s, ...g }) => g;

describe('empezar', () => {
  test('crea la partida con todas las canciones del filtro, la guarda, la publica y pone la sala en juego', async () => {
    const { repo, anfitrion, cargar, alCambiar } = await empezada();
    const g = anfitrion.g();
    expect(cargar).toHaveBeenCalledTimes(1);
    expect(cargar.mock.calls[0][0]).toHaveLength(CANCIONES.length); // musica 'todo', epoca 0
    expect(g.mazo.length + g.equipos.length + 1).toBe(CANCIONES.length);
    expect(repo.ultimoPublico()).toEqual(clon(aPublico(g)));
    expect(sinFirma(repo.privados.at(-1))).toEqual(clon(g));
    expect(repo.privados.at(-1).procesadas).toEqual([]);
    expect(repo.estados).toEqual(['jugando']);
    // la sala se marca antes de guardar, y lo privado va antes que lo público
    expect(repo.orden.slice(0, 3)).toEqual(['estado', 'privado', 'publico']);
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
    expect(cargar.mock.calls[0][0]).toEqual(CANCIONES.filter((c) => c.lang === 'es' && c.year >= 2000));
  });

  test('dice por qué no empieza: pocos equipos, pocas canciones o un juego que no existe', async () => {
    const sala = salaBase();
    delete sala.jugadores.u3;
    const solo = await arrancar({ sala });
    expect(await solo.anfitrion.empezar()).toEqual({ ok: false, motivo: 'pocos-equipos' });
    expect(solo.cargar).not.toHaveBeenCalled();

    const pocas = await arrancar();
    pocas.cargar.mockResolvedValueOnce(conAudio(CANCIONES.slice(0, 19))); // hacen falta 2 × 5 + 10
    expect(await pocas.anfitrion.empezar()).toEqual({ ok: false, motivo: 'sin-canciones' });
    expect(pocas.anfitrion.g()).toBeNull();
    expect(pocas.repo.estados).toEqual([]);

    const otra = salaBase();
    otra.meta.juego = 'opening';
    const sinJuego = await arrancar({ sala: otra });
    expect(await sinJuego.anfitrion.empezar()).toEqual({ ok: false, motivo: 'juego-desconocido' });
  });

  test('pulsar dos veces mientras carga hace una sola carga', async () => {
    const { anfitrion, cargar } = await arrancar();
    expect(await Promise.all([anfitrion.empezar(), anfitrion.empezar()])).toEqual([LISTA, LISTA]);
    expect(cargar).toHaveBeenCalledTimes(1);
  });

  test('un mando puede empezar con una acción; un jugador no', async () => {
    const { repo, anfitrion } = await arrancar();
    await repo.enviar(['u1', 'empezar']);
    await vi.waitFor(() => expect(repo.borradas).toHaveLength(1));
    expect(anfitrion.g()).toBeNull();
    await repo.enviar(['m1', 'empezar']);
    await vi.waitFor(() => expect(anfitrion.g()).not.toBeNull());
    expect(repo.estados).toEqual(['jugando']);
  });

  test('si el mando no puede empezar, se avisa por qué en la pantalla', async () => {
    const sala = salaBase();
    delete sala.jugadores.u3;
    const { repo, anfitrion, alFallar } = await arrancar({ sala });
    await repo.enviar(['m1', 'empezar']);
    await vi.waitFor(() => expect(alFallar).toHaveBeenCalledWith(expect.objectContaining({ motivo: 'pocos-equipos' }), 'empezar'));
    expect(anfitrion.g()).toBeNull();

    const pocas = await arrancar();
    pocas.cargar.mockResolvedValueOnce(conAudio(CANCIONES.slice(0, 19)));
    await pocas.repo.enviar(['m1', 'empezar']);
    await vi.waitFor(() => expect(pocas.alFallar).toHaveBeenCalledWith(expect.objectContaining({ motivo: 'sin-canciones' }), 'empezar'));
  });

  test('alEmpezando avisa mientras se carga la partida, también si la empieza el mando', async () => {
    const alEmpezando = vi.fn();
    const { repo, anfitrion } = await arrancar(undefined, { alEmpezando });
    await repo.enviar(['m1', 'empezar']);
    await vi.waitFor(() => expect(anfitrion.g()).not.toBeNull());
    await vi.waitFor(() => expect(alEmpezando.mock.calls).toEqual([[true], [false]]));
  });

  test('el juego llega por meta.juego: el bucle usa el adaptador que se le da', async () => {
    const crear = vi.fn(juegoAnio.crear);
    const { anfitrion } = await empezada(undefined, { juegos: { anio: { ...juegoAnio, crear } } });
    expect(crear).toHaveBeenCalledTimes(1);
    expect(anfitrion.g().equipos).toHaveLength(2);
  });
});

describe('acciones', () => {
  test('dos confirmar del mismo equipo en el mismo lote: se aplica el primero y se borran las dos', async () => {
    const { repo, anfitrion } = await empezada();
    const publicadas = repo.publicados.length;
    await repo.enviar(['u1', 'confirmar', { pos: 0 }], ['u2', 'confirmar', { pos: 1 }]);
    const g = anfitrion.g();
    expect(g.fase).toBe('retos');
    expect(g.pos).toBe(0);
    expect(repo.borradas).toEqual(['k000', 'k001']);
    expect(repo.acciones).toEqual([]);
    expect(repo.publicados).toHaveLength(publicadas + 1);
    expect(repo.ultimoPublico().pos).toBe(0);
    expect(repo.privados.at(-1).procesadas).toEqual(['k000', 'k001']);
    // se borran después de guardar
    expect(repo.orden.slice(-4)).toEqual(['privado', 'publico', 'borrar', 'borrar']);
  });

  test('si una acción del lote cambia la sala, el lote se sigue en orden y se guarda una sola vez', async () => {
    const { repo, anfitrion } = await empezada();
    const guardadas = repo.privados.length;
    // expulsar escribe en la sala y la escucha avisa en mitad del lote
    await repo.enviar(['m1', 'expulsar', { uid: 'u3' }], ['u1', 'confirmar', { pos: 0 }]);
    expect(anfitrion.g().fase).toBe('retos');
    expect(repo.privados).toHaveLength(guardadas + 1);
    expect(repo.privados.at(-1).procesadas).toEqual(['k000', 'k001']);
  });

  test('lo guardado recuerda las acciones cuyo borrado aún no se ha confirmado', async () => {
    const { repo, anfitrion } = await empezada();
    repo.borrarTarde = true;
    await repo.enviar(saltar(anfitrion.g()));
    await repo.enviar(['u1', 'confirmar', { pos: 0 }]);
    expect(repo.privados.at(-1).procesadas).toEqual(['k000', 'k001']);
    repo.borrarTarde = false;
    repo.confirmarBorrados();
    await esperar();
    await repo.enviar(['u3', 'retar', { pos: 1 }]);
    expect(repo.privados.at(-1).procesadas).toEqual(['k002']);
  });

  test('una acción de alguien que no está en la sala se borra sin aplicarse', async () => {
    const { repo, anfitrion, alCambiar } = await empezada();
    alCambiar.mockClear();
    await repo.enviar(['intruso', 'confirmar', { pos: 0 }]);
    expect(anfitrion.g().fase).toBe('colocar');
    expect(repo.borradas).toEqual(['k000']);
    expect(alCambiar).not.toHaveBeenCalled();
  });

  test('antes de empezar las acciones de juego se borran sin más', async () => {
    const { repo, anfitrion } = await arrancar();
    await repo.enviar(['u1', 'confirmar', { pos: 0 }]);
    expect(repo.borradas).toEqual(['k000']);
    expect(anfitrion.g()).toBeNull();
    expect(repo.publicados).toEqual([]);
  });

  test('jugar por otro equipo (comoEquipo) solo vale si quien lo manda es mando', async () => {
    const { repo, anfitrion } = await empezada();
    await repo.enviar(['u3', 'confirmar', { pos: 0, comoEquipo: 'ea' }]);
    expect(anfitrion.g().fase).toBe('colocar');
    await repo.enviar(['m1', 'confirmar', { pos: 0, comoEquipo: 'ea' }]);
    expect(anfitrion.g().fase).toBe('retos');
  });

  test('R13: dos pasarTurno del mismo turno (dos mandos, o mando y pantalla) solo pasan uno', async () => {
    const { repo, anfitrion } = await empezada();
    await repo.enviar(['m1', 'pasarTurno', { turno: 0 }]);
    anfitrion.accionLocal('pasarTurno', { turno: 0 });
    await esperar();
    expect(anfitrion.g().turno).toBe(1);
  });

  test('accionLocal: la pantalla actúa como mando', async () => {
    const { repo, anfitrion, alCambiar } = await empezada();
    alCambiar.mockClear();
    anfitrion.accionLocal('confirmar', { pos: 0, comoEquipo: 'ea' });
    await esperar();
    expect(anfitrion.g().fase).toBe('retos');
    expect(alCambiar).toHaveBeenCalledTimes(1);
    expect(repo.ultimoPublico().fase).toBe('retos');
  });

  test('un jugador cuyo equipo ya no existe no juega por él', async () => {
    const { repo, anfitrion } = await empezada();
    await repo.cambiarSala((s) => { delete s.equipos.ea; });
    await repo.enviar(['u1', 'confirmar', { pos: 0 }]);
    expect(anfitrion.g().fase).toBe('colocar');
  });
});

describe('fallos', () => {
  test('una acción que lanza un error se descarta, se avisa y el lote sigue y se borra entero', async () => {
    const procesar = (g, accion, ctx) => {
      if (accion.tipo === 'bomba') throw new Error('bomba');
      return juegoAnio.procesar(g, accion, ctx);
    };
    const { repo, anfitrion, alFallar } = await empezada(undefined, { juegos: { anio: { ...juegoAnio, procesar } } });
    await repo.enviar(['u1', 'bomba'], ['u1', 'confirmar', { pos: 0 }]);
    expect(anfitrion.g().fase).toBe('retos');
    expect(repo.borradas).toEqual(['k000', 'k001']);
    expect(repo.privados.at(-1).procesadas).toEqual(['k000', 'k001']);
    expect(alFallar).toHaveBeenCalledWith(expect.any(Error), 'aplicar');
  });

  test('si alCambiar falla, empezar sigue bien y las acciones se guardan y se borran', async () => {
    const alCambiar = vi.fn(() => { throw new Error('repintar'); });
    const { repo, anfitrion } = await empezada(undefined, { alCambiar });
    await repo.enviar(['u1', 'confirmar', { pos: 0 }]);
    await repo.enviar(['u3', 'retar', { pos: 1 }]);
    expect(anfitrion.g().retos).toEqual([{ equipo: 1, pos: 1 }]);
    expect(repo.borradas).toEqual(['k000', 'k001']);
    expect(repo.privados.at(-1).procesadas).toEqual(['k001']);
    expect(alCambiar).toHaveBeenCalledTimes(3);
  });

  test('una escritura rechazada se avisa con lo que fallaba', async () => {
    const { repo, anfitrion, alFallar } = await empezada();
    repo.fallar.add('publicar');
    await repo.enviar(['u1', 'confirmar', { pos: 0 }]);
    expect(alFallar).toHaveBeenCalledWith(expect.any(Error), 'publicar');
    expect(anfitrion.g().fase).toBe('retos');
    expect(repo.borradas).toEqual(['k000']); // guardada: se borra aunque no se haya podido publicar
  });

  test('si no se puede guardar, no se publica ni se borra: al reintentar se vuelve a aplicar', async () => {
    const { repo, alFallar } = await empezada();
    const publicadas = repo.publicados.length;
    repo.fallar.add('guardarPrivado');
    await repo.enviar(['u1', 'confirmar', { pos: 0 }]);
    expect(alFallar).toHaveBeenCalledWith(expect.any(Error), 'guardar');
    expect(repo.publicados).toHaveLength(publicadas);
    expect(repo.borradas).toEqual([]);
    expect(repo.acciones).toHaveLength(1);
  });

  // Firebase aborta una transacción con 'disconnect' si se corta la conexión con ella enviada: puede que
  // se haya guardado o no. Se vuelve a guardar la partida de esta pestaña, con todo lo aplicado en procesadas.
  test('si se corta la conexión al guardar, se vuelve a guardar al rato y entonces se publica y se borra', async () => {
    const { repo, anfitrion, alFallar } = await empezada(undefined, { reintentarMs: 5 });
    const guardarDeVerdad = repo.guardarPrivadoSi;
    let cortes = 2;
    repo.guardarPrivadoSi = async (...args) => {
      if (cortes-- > 0) throw new Error('disconnect');
      return guardarDeVerdad(...args);
    };
    const publicadas = repo.publicados.length;
    await repo.enviar(['u1', 'confirmar', { pos: 0 }]);
    expect(repo.borradas).toEqual([]);
    expect(repo.publicados).toHaveLength(publicadas);
    await repo.enviar(['u3', 'retar', { pos: 1 }]); // también falla: lleva las dos en procesadas
    await vi.waitFor(() => expect(repo.borradas).toEqual(['k000', 'k001']));
    expect(alFallar).not.toHaveBeenCalledWith(expect.anything(), 'guardar');
    expect(alFallar).toHaveBeenCalledWith(expect.any(Error), 'conexion');
    expect(repo.privados.at(-1).procesadas).toEqual(['k000', 'k001']);
    expect(sinFirma(repo.privados.at(-1))).toEqual(clon(anfitrion.g()));
    expect(repo.ultimoPublico().retos).toEqual([{ equipo: 1, pos: 1 }]);
  });

  test('si el guardado cortado sí había entrado, al reintentar no se aplica dos veces', async () => {
    const { repo, anfitrion } = await empezada(undefined, { reintentarMs: 5 });
    const guardarDeVerdad = repo.guardarPrivadoSi;
    let cortes = 1;
    repo.guardarPrivadoSi = async (...args) => {
      if (cortes-- > 0) {
        await guardarDeVerdad(...args); // se guarda, pero la respuesta no llega
        throw new Error('disconnect');
      }
      return guardarDeVerdad(...args);
    };
    await repo.enviar(['u1', 'confirmar', { pos: 0 }]);
    await vi.waitFor(() => expect(repo.borradas).toEqual(['k000']));
    expect(anfitrion.g().fase).toBe('retos');
    expect(repo.privados.at(-1).procesadas).toEqual(['k000']);
  });

  test('si se corta la conexión y otra pestaña se ha quedado la partida, se le deja', async () => {
    const { repo, alOtraPestana } = await empezada(undefined, { reintentarMs: 5 });
    const guardarDeVerdad = repo.guardarPrivadoSi;
    let cortes = 1;
    repo.guardarPrivadoSi = async (...args) => {
      if (cortes-- > 0) {
        repo.estado = { ...repo.estado, sesion: 'otra' }; // la reclama sin que llegue el aviso
        throw new Error('disconnect');
      }
      return guardarDeVerdad(...args);
    };
    await repo.enviar(['u1', 'confirmar', { pos: 0 }]);
    await vi.waitFor(() => expect(alOtraPestana).toHaveBeenCalled());
    expect(repo.borradas).toEqual([]);
  });
});

describe('recuperación', () => {
  test('con una partida guardada en fase retos sigue donde estaba sin llamar a empezar', async () => {
    const estado = partidaGuardada({ fase: 'retos', pos: 0 });
    const { repo, anfitrion, cargar } = await arrancar({ estado });
    expect(anfitrion.g().fase).toBe('retos');
    expect(anfitrion.g().procesadas).toBeUndefined();
    expect(anfitrion.g().sesion).toBeUndefined();
    expect(cargar).not.toHaveBeenCalled();
    expect(repo.ultimoPublico()).toEqual(clon(aPublico(anfitrion.g())));
    // y sigue atendiendo acciones
    await repo.enviar(['u3', 'retar', { pos: 1 }]);
    expect(anfitrion.g().retos).toEqual([{ equipo: 1, pos: 1 }]);
    expect(await anfitrion.empezar()).toEqual(LISTA);
  });

  test('si se recargó antes de marcar la sala, la sala pasa a jugando una sola vez', async () => {
    const { repo } = await arrancar({ estado: partidaGuardada() });
    expect(repo.estados).toEqual(['jugando']);
    await repo.enviar(['u1', 'confirmar', { pos: 0 }]);
    expect(repo.estados).toEqual(['jugando']);

    const sala = salaBase();
    sala.meta.estado = 'jugando';
    const yaMarcada = await arrancar({ estado: partidaGuardada(), sala });
    expect(yaMarcada.repo.estados).toEqual([]);
  });

  test('las acciones ya aplicadas antes de recargar se borran sin aplicarlas otra vez', async () => {
    const primera = await empezada();
    const antes = structuredClone(primera.anfitrion.g());
    await primera.repo.enviar(saltar(antes)); // cuesta una ficha: aplicarla dos veces se notaría
    const guardada = primera.repo.privados.at(-1);
    expect(guardada.procesadas).toEqual(['k000']);
    expect(guardada.equipos[0].fichas).toBe(1);
    // Se recarga antes de que se borre: la acción sigue en la sala.
    const repo = repoFalso({ estado: guardada });
    await repo.enviar(saltar(antes), ['u1', 'confirmar', { pos: 0 }]);
    const { anfitrion } = await arrancar({ repo });
    expect(repo.borradas).toEqual(['k000', 'k001']);
    expect(anfitrion.g().equipos[0].fichas).toBe(1);
    expect(anfitrion.g().fase).toBe('retos'); // la nueva sí se aplica
  });
});

describe('varias pestañas', () => {
  test('si otra pestaña empieza la partida, esta se para y su Empezar no la borra', async () => {
    const a = await arrancar();
    const b = await arrancar({ repo: a.repo });
    expect(await a.anfitrion.empezar()).toEqual(LISTA);
    expect(b.alOtraPestana).toHaveBeenCalledTimes(1);
    expect(a.alOtraPestana).not.toHaveBeenCalled();
    const guardada = clon(a.repo.estado);
    const privados = a.repo.privados.length;
    expect(await b.anfitrion.empezar()).toEqual({ ok: false, motivo: 'ya-empezada' });
    expect(b.cargar).not.toHaveBeenCalled();
    expect(a.repo.estado).toEqual(guardada);
    expect(a.repo.privados).toHaveLength(privados);
    // y las acciones las aplica una sola pestaña
    await a.repo.enviar(saltar(a.anfitrion.g()));
    expect(a.anfitrion.g().equipos[0].fichas).toBe(1);
    expect(a.repo.privados).toHaveLength(privados + 1);
  });

  test('mientras adopta la partida de otra pestaña no aplica ni borra nada, ni cree que se la quitan', async () => {
    const repo = repoFalso({ privadoTarde: true });
    const { anfitrion, alOtraPestana } = await arrancar({ repo });
    const otra = partidaGuardada({ sesion: 'otra', procesadas: [] });
    await repo.guardarPrivadoSi(C, otra, 'otra'); // su aviso aún no ha llegado
    await repo.cambiarSala((s) => { s.publico = aPublico(otra); s.meta.estado = 'jugando'; });
    const empezando = anfitrion.empezar(); // reclama
    repo.enviar(saltar(otra)); // llega mientras reclama
    repo.entregarPrivado(); // y ahora el aviso de la otra, y el suyo
    expect(await empezando).toEqual(LISTA);
    await esperar();
    expect(alOtraPestana).not.toHaveBeenCalled();
    expect(anfitrion.g().equipos[0].fichas).toBe(1); // la acción se aplicó sobre la partida adoptada
  });

  test('una pestaña que no se ha enterado adopta la partida en vez de barajar otra', async () => {
    const repo = repoFalso();
    const { anfitrion, cargar } = await arrancar({ repo });
    // Otra pestaña la empezó y este bucle aún no ha visto su privado.
    const otra = partidaGuardada({ sesion: 'otra', procesadas: [] });
    repo.estado = otra;
    await repo.cambiarSala((s) => { s.publico = aPublico(otra); s.meta.estado = 'jugando'; });
    expect(await anfitrion.empezar()).toEqual(LISTA);
    expect(cargar).not.toHaveBeenCalled();
    expect(anfitrion.g()).toEqual(sinFirma(otra));
    expect(repo.estado.sesion).not.toBe('otra'); // ahora la lleva esta
  });

  test('si otra pestaña la empieza mientras esta carga canciones, se adopta la suya', async () => {
    const repo = repoFalso();
    const otra = partidaGuardada({ sesion: 'otra', procesadas: [] });
    const cargar = vi.fn(async (lista) => {
      repo.estado = otra; // sin que llegue el aviso de privado
      await repo.cambiarSala((s) => { s.publico = aPublico(otra); s.meta.estado = 'jugando'; });
      return conAudio(lista);
    });
    const { anfitrion } = await arrancar({ repo }, { cargar });
    expect(await anfitrion.empezar()).toEqual(LISTA);
    expect(anfitrion.g()).toEqual(sinFirma(otra));
  });

  test('al recargar, lo guardado antes con otra firma no hace creer que hay otra pestaña', async () => {
    const { repo, anfitrion, alOtraPestana } = await arrancar({ estado: partidaGuardada({ fase: 'retos', pos: 0 }), salaTarde: true });
    await vi.waitFor(() => expect(repo.publicados).toHaveLength(1));
    expect(alOtraPestana).not.toHaveBeenCalled();
    await repo.enviar(['u3', 'retar', { pos: 1 }]);
    expect(anfitrion.g().retos).toEqual([{ equipo: 1, pos: 1 }]);
  });

  test('una acción que la pestaña vieja aplica mientras la nueva arranca sigue ahí cuando la nueva se la queda', async () => {
    const a = await empezada();
    // B lee privado y, antes de reclamar, A aplica y guarda una acción más.
    const arrancandoB = arrancarAnfitrion(C, a.repo, opcionesBucle());
    await a.repo.enviar(saltar(a.anfitrion.g())); // cuesta una ficha
    expect(a.repo.privados.at(-1).equipos[0].fichas).toBe(1);
    const b = await arrancandoB;
    expect(b.g().equipos[0].fichas).toBe(1); // no ha vuelto a la partida de antes
    expect(a.repo.estado.equipos[0].fichas).toBe(1);
    expect(a.alOtraPestana).toHaveBeenCalledTimes(1);
    await esperar();
    expect(a.repo.acciones).toEqual([]);
    expect(b.g().equipos[0].fichas).toBe(1); // y no la aplica otra vez
  });

  test('si la vieja aplica algo cuando la nueva ya se la ha quedado y aún no se ha enterado, no lo guarda y lo aplica la nueva', async () => {
    const a = await empezada();
    a.repo.privadoTarde = true; // A no se entera del relevo a tiempo
    const b = await arrancar({ repo: a.repo });
    expect(a.alOtraPestana).not.toHaveBeenCalled();
    await a.repo.enviar(saltar(a.anfitrion.g()));
    expect(a.repo.rechazadas).toHaveLength(1); // A lo intentó guardar y no pudo
    expect(a.alOtraPestana).toHaveBeenCalledTimes(1);
    expect(a.repo.estado.sesion).toBe(a.repo.reclamos.at(-1));
    expect(a.repo.estado.equipos[0].fichas).toBe(1); // aplicada una vez, por B
    expect(b.anfitrion.g().equipos[0].fichas).toBe(1);
    expect(a.repo.borradas.at(-1)).toBe('k000');
    a.repo.entregarPrivado();
    expect(b.alOtraPestana).not.toHaveBeenCalled();
  });

  test('si la sala dice que se jugaba pero no se llegó a guardar ninguna partida, Empezar crea una', async () => {
    const sala = salaBase();
    sala.meta.estado = 'jugando';
    const { anfitrion, cargar } = await arrancar({ sala });
    expect(await anfitrion.empezar()).toEqual(LISTA);
    expect(cargar).toHaveBeenCalledTimes(1);
    expect(anfitrion.g().equipos).toHaveLength(2);
  });

  test('abrir otra pestaña se queda la sala; "Usar esta pestaña" la recupera', async () => {
    const a = await empezada();
    await a.repo.enviar(['u1', 'confirmar', { pos: 0 }]);
    const b = await arrancar({ repo: a.repo });
    expect(b.anfitrion.g().fase).toBe('retos');
    expect(a.alOtraPestana).toHaveBeenCalledTimes(1);
    expect(b.alOtraPestana).not.toHaveBeenCalled();
    await a.repo.enviar(['u3', 'retar', { pos: 1 }]);
    expect(b.anfitrion.g().retos).toEqual([{ equipo: 1, pos: 1 }]);
    expect(a.anfitrion.g().retos).toEqual([]); // la parada ya no aplica nada

    // "Usar esta pestaña": un bucle nuevo en la primera
    const otraVez = await arrancar({ repo: a.repo });
    expect(otraVez.anfitrion.g().retos).toEqual([{ equipo: 1, pos: 1 }]);
    expect(b.alOtraPestana).toHaveBeenCalledTimes(1);
    await a.repo.enviar(['u1', 'pasarTurno']); // no es de jugador: no cambia nada, pero lo borra el bucle nuevo
    expect(a.repo.acciones).toEqual([]);
    expect(otraVez.repo.estado.sesion).toBe(a.repo.reclamos.at(-1));
  });
});

describe('mando', () => {
  test('con el token de mando se da el mando una sola vez y la solicitud se borra', async () => {
    const { repo } = await arrancar();
    await repo.pedirMando('u3', TOKEN);
    await repo.pedirMando('u3', TOKEN);
    expect(repo.mandos).toEqual(['u3']);
    expect(repo.solicitudesBorradas).toEqual(['u3', 'u3']);
    expect(repo.solicitudes).toEqual({});
  });

  test('con otro token no se da el mando, pero la solicitud se borra igual', async () => {
    const { repo } = await arrancar();
    await repo.pedirMando('u1', 'falso');
    expect(repo.mandos).toEqual([]);
    expect(repo.solicitudesBorradas).toEqual(['u1']);
  });

  test('si no se ha podido dar el mando, se da cuando lo vuelve a pedir', async () => {
    const { repo, alFallar } = await arrancar();
    const anadir = repo.anadirMando;
    repo.anadirMando = vi.fn(async () => { throw new Error('sin red'); });
    await repo.pedirMando('u3', TOKEN);
    await vi.waitFor(() => expect(alFallar).toHaveBeenCalledWith(expect.any(Error), 'mando'));
    repo.anadirMando = anadir;
    await repo.pedirMando('u3', TOKEN);
    expect(repo.mandos).toEqual(['u3']);
  });

  test('las solicitudes que había al arrancar también se atienden', async () => {
    const repo = repoFalso();
    repo.solicitudes.u2 = TOKEN;
    await arrancar({ repo });
    expect(repo.mandos).toEqual(['u2']);
    expect(repo.solicitudes).toEqual({});
  });
});

describe('equipos que llegan tarde', () => {
  test('un equipo nuevo con jugador entra al final y aparece en lo publicado', async () => {
    const { repo, anfitrion } = await empezada();
    await repo.cambiarSala((s) => {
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
    await repo.cambiarSala((s) => { s.equipos.ec = { nombre: 'Vacío' }; });
    expect(anfitrion.g().equipos).toHaveLength(2);
    expect(repo.publicados).toHaveLength(publicadas);
  });

  test('si no quedan cartas para uno más, va a rechazados y se publica', async () => {
    const { repo, anfitrion, cargar } = await arrancar();
    // 20 cartas y meta 5: caben 4 equipos (4 × 4 + 1 = 17), no 5 (21).
    cargar.mockResolvedValueOnce(conAudio(CANCIONES.slice(0, 20)));
    await anfitrion.empezar();
    await repo.cambiarSala((s) => {
      ['ec', 'ed', 'ee'].forEach((id, i) => {
        s.equipos[id] = { nombre: `Tarde ${i + 1}` };
        s.jugadores[`t${i}`] = { nombre: `T${i}`, equipo: id, conectado: true };
      });
    });
    expect(anfitrion.g().equipos.map((e) => e.id)).toEqual(['ea', 'eb', 'ec', 'ed']);
    expect(repo.ultimoPublico().rechazados).toEqual(['ee']);
    // y no se vuelve a intentar con cada cambio
    const publicadas = repo.publicados.length;
    await repo.cambiarSala((s) => { s.jugadores.t2.conectado = false; });
    expect(repo.publicados).toHaveLength(publicadas);
  });
});

describe('expulsar', () => {
  test('un mando expulsa: sale de la sala; si vuelve a entrar es un jugador más', async () => {
    const { repo, anfitrion } = await empezada();
    await repo.enviar(['m1', 'expulsar', { uid: 'u3' }]);
    expect(repo.expulsados).toEqual(['u3']);
    expect(repo.sala.jugadores.u3).toBeUndefined();
    await repo.enviar(['u1', 'confirmar', { pos: 0 }], ['u3', 'retar', { pos: 1 }]);
    expect(anfitrion.g().retos).toEqual([]); // fuera de la sala no juega

    await repo.cambiarSala((s) => { s.jugadores.u3 = { nombre: 'Eva', equipo: 'eb', conectado: true }; });
    await repo.enviar(['u3', 'retar', { pos: 1 }]);
    expect(anfitrion.g().retos).toEqual([{ equipo: 1, pos: 1 }]);
  });

  test('un mando expulsado pierde el mando', async () => {
    const { repo, anfitrion } = await empezada();
    anfitrion.accionLocal('expulsar', { uid: 'm1' });
    expect(repo.sala.meta.mandos.m1).toBeUndefined();
    await repo.cambiarSala((s) => { s.jugadores.m1 = { nombre: 'Mando', conectado: true }; });
    await repo.enviar(['m1', 'pasarTurno', { turno: 0 }]);
    expect(anfitrion.g().turno).toBe(0);
  });

  test('un jugador sin mando no puede expulsar, y nadie expulsa al anfitrión', async () => {
    const { repo } = await empezada();
    await repo.enviar(['u1', 'expulsar', { uid: 'u3' }], ['m1', 'expulsar', { uid: 'host' }]);
    expect(repo.expulsados).toEqual([]);
    expect(repo.borradas).toEqual(['k000', 'k001']);
  });
});

test('parar suelta todas las escuchas', async () => {
  const { repo, anfitrion } = await arrancar();
  expect(repo.escuchando()).toBe(true);
  anfitrion.parar();
  expect(repo.escuchando()).toBe(false);
});

// Una partida a punto de acabar: Azules tiene ya 5 cartas (meta 5) y solo falta pasar a la siguiente.
const casiAcabada = (cambios) => {
  const g = partidaGuardada(cambios);
  g.equipos[0].linea.push(...g.mazo.splice(-4));
  return Object.assign(g, { fase: 'revelada', resultado: { tipo: 'acierto', equipo: 0 } });
};
const acabada = () => {
  const g = casiAcabada();
  siguiente(g, false);
  return g;
};
const salaEn = (estado) => {
  const sala = salaBase();
  sala.meta.estado = estado;
  return sala;
};

describe('fin de la partida', () => {
  test('al acabar la partida la sala pasa a final, una sola vez', async () => {
    const { repo, anfitrion } = await arrancar({ estado: casiAcabada(), sala: salaEn('jugando') });
    anfitrion.accionLocal('siguiente', { acierto: false });
    await esperar();
    expect(anfitrion.g().fase).toBe('final');
    expect(repo.estados).toEqual(['final']);
    await repo.enviar(['u1', 'confirmar', { pos: 0 }]);
    expect(repo.estados).toEqual(['final']);
  });

  test('al recargar con la partida acabada, la sala se pone en final si no lo estaba', async () => {
    const { repo } = await arrancar({ estado: acabada(), sala: salaEn('jugando') });
    expect(repo.estados).toEqual(['final']);
    const ya = await arrancar({ estado: acabada(), sala: salaEn('final') });
    expect(ya.repo.estados).toEqual([]);
  });
});

describe('revancha', () => {
  test('baraja una partida nueva con los mismos equipos, la guarda, la publica y vuelve a jugando', async () => {
    const { repo, anfitrion, cargar, alCambiar } = await arrancar({ estado: acabada(), sala: salaEn('final') });
    const vieja = anfitrion.g();
    alCambiar.mockClear();
    expect(await anfitrion.revancha()).toEqual(LISTA);
    const g = anfitrion.g();
    expect(g).not.toBe(vieja);
    expect(cargar).toHaveBeenCalledTimes(1);
    expect(g.fase).toBe('colocar');
    expect(g.ronda).toBe(1);
    expect(g.equipos.map((e) => [e.id, e.nombre, e.linea.length])).toEqual([['ea', 'Azules', 1], ['eb', 'Rojos', 1]]);
    expect(repo.estados).toEqual(['jugando']);
    expect(sinFirma(repo.privados.at(-1))).toEqual(clon(g));
    expect(repo.ultimoPublico()).toEqual(clon({ ...aPublico(g), rechazados: [] }));
    expect(alCambiar).toHaveBeenCalledWith(g);
    // y se juega
    await repo.enviar(['u1', 'confirmar', { pos: 0 }]);
    expect(anfitrion.g().fase).toBe('retos');
  });

  test('solo con la partida acabada, y pulsar dos veces carga una sola vez', async () => {
    const enJuego = await arrancar({ estado: partidaGuardada(), sala: salaEn('jugando') });
    expect(await enJuego.anfitrion.revancha()).toEqual({ ok: false, motivo: 'no-terminada' });
    expect(enJuego.cargar).not.toHaveBeenCalled();

    const { anfitrion, cargar } = await arrancar({ estado: acabada(), sala: salaEn('final') });
    expect(await Promise.all([anfitrion.revancha(), anfitrion.revancha()])).toEqual([LISTA, LISTA]);
    expect(cargar).toHaveBeenCalledTimes(1);
  });

  test('si otra pestaña se ha quedado la sala, la revancha no se guarda encima', async () => {
    const a = await arrancar({ estado: acabada(), sala: salaEn('final') });
    const b = await arrancar({ repo: a.repo });
    expect(a.alOtraPestana).toHaveBeenCalledTimes(1);
    expect(await a.anfitrion.revancha()).toEqual({ ok: false, motivo: 'parada' });
    expect(b.anfitrion.g().fase).toBe('final');
  });
});

describe('volver a la sala de espera', () => {
  test('borra la partida guardada y la publicada, pone la sala en espera y Empezar vuelve a funcionar', async () => {
    const { repo, anfitrion, alCambiar, cargar } = await arrancar({ estado: acabada(), sala: salaEn('final') });
    alCambiar.mockClear();
    expect(await anfitrion.volverAEspera()).toEqual(LISTA);
    expect(anfitrion.g()).toBeNull();
    expect(repo.estado).toBeNull();
    expect(repo.sala.publico).toBeNull();
    expect(repo.estados).toEqual(['espera']);
    expect(alCambiar).toHaveBeenCalledWith(null);
    // las acciones de juego ya no hacen nada
    await repo.enviar(['u1', 'confirmar', { pos: 0 }]);
    expect(anfitrion.g()).toBeNull();

    expect(await anfitrion.empezar()).toEqual(LISTA);
    expect(cargar).toHaveBeenCalledTimes(1);
    expect(anfitrion.g().fase).toBe('colocar');
    expect(repo.estados).toEqual(['espera', 'jugando']);
  });

  test('si otra pestaña se ha quedado la sala, no borra nada', async () => {
    const a = await arrancar({ estado: acabada(), sala: salaEn('final') });
    const b = await arrancar({ repo: a.repo });
    expect(await a.anfitrion.volverAEspera()).toEqual({ ok: false, motivo: 'parada' });
    expect(a.repo.estado.fase).toBe('final');
    expect(b.anfitrion.g().fase).toBe('final');
  });

  test('si no se puede borrar lo guardado, la partida sigue como estaba', async () => {
    const { repo, anfitrion } = await arrancar({ estado: acabada(), sala: salaEn('final') });
    repo.fallar.add('guardarPrivado');
    await expect(anfitrion.volverAEspera()).rejects.toThrow('falla guardarPrivado');
    expect(anfitrion.g().fase).toBe('final');
    expect(repo.estados).toEqual([]);
  });

  test('una pestaña que no se ha enterado de que otra la tiene no la borra', async () => {
    const a = await arrancar({ estado: acabada(), sala: salaEn('final') });
    a.repo.privadoTarde = true;
    await arrancar({ repo: a.repo }); // b se la queda; a aún no lo sabe
    expect(await a.anfitrion.volverAEspera()).toEqual({ ok: false, motivo: 'otra-pestana' });
    expect(a.repo.estado.fase).toBe('final');
    expect(a.repo.estados).toEqual([]);
    expect(a.alOtraPestana).toHaveBeenCalledTimes(1);
  });
});

describe('estados coherentes (fix 1)', () => {
  test('la revancha pide los equipos al adaptador, no los lee de la partida', async () => {
    const equiposDe = vi.fn(() => [{ id: 'eb', nombre: 'Rojos' }, { id: 'ea', nombre: 'Azules' }]);
    const { anfitrion } = await arrancar(
      { estado: acabada(), sala: salaEn('final') },
      { juegos: { anio: { ...juegoAnio, equiposDe } } },
    );
    expect(await anfitrion.revancha()).toEqual(LISTA);
    expect(equiposDe).toHaveBeenCalledTimes(1);
    expect(anfitrion.g().equipos.map((e) => e.id)).toEqual(['eb', 'ea']);
  });

  test('una revancha en una pestaña que no se ha enterado de que otra la tiene no cambia la sala ni se pinta', async () => {
    const a = await arrancar({ estado: acabada(), sala: salaEn('final') });
    a.repo.privadoTarde = true;
    const b = await arrancar({ repo: a.repo }); // b se la queda; a aún no lo sabe
    a.alCambiar.mockClear();
    expect(await a.anfitrion.revancha()).toEqual({ ok: false, motivo: 'otra-pestana' });
    expect(a.repo.estados).toEqual([]);
    expect(a.alCambiar).not.toHaveBeenCalled();
    expect(a.alOtraPestana).toHaveBeenCalledTimes(1);
    expect(b.anfitrion.g().fase).toBe('final');
    expect(a.repo.estado.fase).toBe('final');
  });

  test('si alguien cambia el estado de la sala con la partida en marcha, el bucle lo vuelve a poner', async () => {
    const { repo } = await arrancar({ estado: partidaGuardada(), sala: salaEn('jugando') });
    await repo.cambiarSala((s) => { s.meta.estado = 'espera'; });
    expect(repo.estados).toEqual(['jugando']);
    // y otra vez: lo que cuenta es lo guardado en la sala, no lo último que escribió el bucle
    await repo.cambiarSala((s) => { s.meta.estado = 'final'; });
    expect(repo.estados).toEqual(['jugando', 'jugando']);
    expect(repo.sala.meta.estado).toBe('jugando');
  });

  test('recargada a mitad de volver a la sala de espera: termina de limpiar la sala', async () => {
    const sala = salaEn('final');
    sala.publico = clon(aPublico(acabada()));
    const { repo, anfitrion } = await arrancar({ sala }); // sin partida guardada: ya se había borrado
    await vi.waitFor(() => expect(repo.estados).toEqual(['espera']));
    expect(repo.sala.publico).toBeNull();
    expect(anfitrion.g()).toBeNull();
    expect(await anfitrion.empezar()).toEqual(LISTA);
    expect(repo.estados).toEqual(['espera', 'jugando']);
  });

  test('sin partida guardada, una sala en juego no se toca: puede ser otra pestaña que la está creando', async () => {
    const { repo } = await arrancar({ sala: salaEn('jugando') });
    await esperar();
    expect(repo.estados).toEqual([]);
  });

  test('si lo guardado es de otra pestaña, no limpia la sala', async () => {
    const otra = arrancar({ estado: acabada(), sala: salaEn('final') });
    const { repo } = await otra;
    repo.privadoTarde = true; // la nueva lee null al arrancar, pero en el servidor hay una partida ajena
    const guardado = repo.estado;
    repo.leerPrivado = async () => ({ estado: null, tokenMando: TOKEN });
    repo.reclamarPrivado = async () => null;
    await arrancar({ repo });
    await esperar();
    expect(repo.estado).toEqual(guardado);
    expect(repo.estados).toEqual([]);
  });
});
