import { describe, expect, test } from 'vitest';
import {
  ALFABETO, CADUCIDAD_MS, MAX_JUGADORES, equiposDesdeSala, esMando, estadoDeSala,
  equiposParaElegir, generarCodigo, jugadoresDesdeSala, nombreEquipoSugerido, nombreLibre, normalizarNombre, puedeEmpezar,
  repartoEspera, rolEnSala, salaLlena, salasCaducadas, vistaJugador,
} from '../src/online/sala.js';

test('constantes', () => {
  expect(ALFABETO).toBe('ABCDEFGHJKLMNPQRSTUVWXYZ');
  expect(CADUCIDAD_MS).toBe(86400000);
  expect(MAX_JUGADORES).toBe(12);
});

test('generarCodigo: 4 letras sin I ni O', () => {
  for (let i = 0; i < 500; i++) expect(generarCodigo()).toMatch(/^[A-HJ-NP-Z]{4}$/);
  expect(generarCodigo(() => 0)).toBe('AAAA');
  expect(generarCodigo(() => 0.9999999)).toBe('ZZZZ');
});

test('estadoDeSala', () => {
  expect(estadoDeSala(null, 0)).toBe('no-existe');
  expect(estadoDeSala({ creada: 0 }, CADUCIDAD_MS + 1)).toBe('caducada');
  expect(estadoDeSala({ creada: 0 }, 1000)).toBe('abierta');
});

test('salasCaducadas: solo los códigos de hace más de un día', () => {
  const ahora = CADUCIDAD_MS * 2;
  expect(salasCaducadas({ AAAA: 0, BBBB: ahora }, ahora)).toEqual(['AAAA']);
  expect(salasCaducadas({ CCCC: ahora - CADUCIDAD_MS }, ahora)).toEqual([]);
  expect(salasCaducadas(null, ahora)).toEqual([]);
});

test('normalizarNombre', () => {
  expect(normalizarNombre('   ', 'Jugador')).toBe('Jugador');
  expect(normalizarNombre('  Ana   María ', 'x')).toBe('Ana María');
  expect(normalizarNombre('x'.repeat(40), 'y')).toHaveLength(24);
  // El corte no deja un espacio final ni medio emoji.
  expect(normalizarNombre(`${'x'.repeat(23)} abc`, 'y')).toBe('x'.repeat(23));
  expect(normalizarNombre(`${'x'.repeat(23)}🎵`, 'y')).toBe('x'.repeat(23));
});

describe('nombreLibre', () => {
  test('añade el primer número libre sin distinguir mayúsculas', () => {
    expect(nombreLibre('ana', ['Ana', 'Ana 2'])).toBe('ana 3');
    expect(nombreLibre('Leo', ['Ana'])).toBe('Leo');
  });

  test('no pasa de 24 caracteres al añadir el número', () => {
    const largo = 'x'.repeat(24);
    expect(nombreLibre(largo, [largo])).toBe(`${'x'.repeat(22)} 2`);
    expect(nombreLibre(largo, [largo, `${'x'.repeat(22)} 2`])).toBe(`${'x'.repeat(22)} 3`);
    const conEspacio = `${'x'.repeat(21)} yz`;
    expect(nombreLibre(conEspacio, [conEspacio])).toBe(`${'x'.repeat(21)} 2`);
  });
});

test('esMando y rolEnSala', () => {
  const meta = { anfitrion: 'h', mandos: { m: true } };
  expect([rolEnSala(meta, 'h'), esMando(meta, 'h')]).toEqual(['pantalla', true]);
  expect([rolEnSala(meta, 'm'), esMando(meta, 'm')]).toEqual(['jugador', true]);
  expect([rolEnSala(meta, 'z'), esMando(meta, 'z')]).toEqual(['jugador', false]);
  expect(esMando({ anfitrion: 'h' }, 'z')).toBe(false);
});

test('equiposDesdeSala cuenta conectados y deja fuera a jugadores sin equipo', () => {
  const equipos = { b: { nombre: 'Equipo 10' }, a: { nombre: 'Equipo 2' } };
  const jugadores = {
    u1: { nombre: 'Ana', equipo: 'a', conectado: true },
    u2: { nombre: 'Leo', equipo: 'a', conectado: false },
    u3: { nombre: 'Sin', conectado: true },
    u4: { nombre: 'Otro', equipo: 'borrado', conectado: true },
  };
  expect(equiposDesdeSala(equipos, jugadores)).toEqual([
    { id: 'a', nombre: 'Equipo 2', jugadores: ['Ana', 'Leo'], conectados: 1 },
    { id: 'b', nombre: 'Equipo 10', jugadores: [], conectados: 0 },
  ]);
  // Firebase devuelve null cuando el nodo no existe.
  expect(equiposDesdeSala(null, null)).toEqual([]);
});

test('sin uid no se es mando ni pantalla, aunque la meta esté vacía', () => {
  for (const meta of [null, {}, { mandos: { undefined: true, null: true } }]) {
    for (const uid of [undefined, null, '']) {
      expect(esMando(meta, uid)).toBe(false);
      expect(rolEnSala(meta, uid)).toBe('jugador');
    }
  }
});

describe('sala de espera', () => {
  const equipos = { b: { nombre: 'Rojos' }, a: { nombre: 'Azules' }, v: { nombre: 'Vacío' } };
  const jugadores = {
    u1: { nombre: 'Leo', equipo: 'a', conectado: true },
    u2: { nombre: 'Ana', equipo: 'a', conectado: false },
    u3: { nombre: 'Eva', equipo: 'b', conectado: true },
    u4: { nombre: 'Sin', conectado: true },
    u5: { nombre: 'Otro', equipo: 'constructor' },
  };

  test('repartoEspera: miembros por equipo con su conexión, y los que no tienen equipo aparte', () => {
    const { equipos: lista, sinEquipo } = repartoEspera(equipos, jugadores);
    expect(lista.map((e) => e.nombre)).toEqual(['Azules', 'Rojos', 'Vacío']);
    // Los desconectados siguen en su equipo.
    expect(lista[0].miembros).toEqual([
      { uid: 'u2', nombre: 'Ana', conectado: false },
      { uid: 'u1', nombre: 'Leo', conectado: true },
    ]);
    expect(lista[0]).toMatchObject({ id: 'a', jugadores: ['Leo', 'Ana'], conectados: 1 });
    expect(lista[2].miembros).toEqual([]);
    // Un equipo que no existe cuenta como no tener equipo.
    expect(sinEquipo).toEqual([
      { uid: 'u5', nombre: 'Otro', conectado: false },
      { uid: 'u4', nombre: 'Sin', conectado: true },
    ]);
    expect(repartoEspera(null, null)).toEqual({ equipos: [], sinEquipo: [] });
  });

  test('jugadoresDesdeSala: por nombre, con su conexión', () => {
    expect(jugadoresDesdeSala({ b: { nombre: 'Zoe', conectado: false }, a: { nombre: 'Ana', conectado: true }, c: { nombre: 'Leo' } }))
      .toEqual([{ uid: 'a', nombre: 'Ana', conectado: true }, { uid: 'c', nombre: 'Leo', conectado: false }, { uid: 'b', nombre: 'Zoe', conectado: false }]);
    expect(jugadoresDesdeSala(null)).toEqual([]);
  });

  test('puedeEmpezar: hacen falta dos equipos con jugadores', () => {
    const { equipos: lista } = repartoEspera(equipos, jugadores);
    expect(puedeEmpezar(lista)).toBe(true);
    expect(puedeEmpezar(lista.filter((e) => e.id !== 'b'))).toBe(false); // uno con gente y uno vacío
    expect(puedeEmpezar(equiposDesdeSala(equipos, { u1: jugadores.u1 }))).toBe(false);
    expect(puedeEmpezar([])).toBe(false);
  });

  test('salaLlena: solo para quien todavía no está dentro', () => {
    const llena = Object.fromEntries(Array.from({ length: MAX_JUGADORES }, (_, i) => [`u${i}`, { nombre: `J${i}` }]));
    expect(salaLlena(llena, 'nuevo')).toBe(true);
    expect(salaLlena(llena, 'u3')).toBe(false); // recarga de alguien que ya estaba
    const { u0: _, ...casi } = llena;
    expect(salaLlena(casi, 'nuevo')).toBe(false);
    expect(salaLlena(null, 'nuevo')).toBe(false);
  });

  test('nombreEquipoSugerido: a partir del jugador y sin repetir', () => {
    expect(nombreEquipoSugerido('Ana', [])).toBe('Equipo de Ana');
    expect(nombreEquipoSugerido('Ana', ['equipo de ana'])).toBe('Equipo de Ana 2');
    expect(nombreEquipoSugerido('x'.repeat(24), [])).toHaveLength(24);
    expect(nombreEquipoSugerido('', ['Equipo'])).toBe('Equipo 2');
  });
});

describe('con la partida empezada', () => {
  const equipos = { a: { nombre: 'Azules' }, b: { nombre: 'Rojos' }, n: { nombre: 'Nuevos' } };
  const sala = (estado, yo, extra = {}) => ({
    meta: { anfitrion: 'pantalla', estado, ...extra.meta },
    equipos,
    jugadores: { yo: { nombre: 'Yo', conectado: true, ...yo } },
    publico: extra.publico ?? null,
  });

  test('vistaJugador: quien no tiene equipo en la partida va a elegirlo', () => {
    expect(vistaJugador(sala('espera', { equipo: 'a' }), 'yo')).toBe('espera');
    expect(vistaJugador(sala(undefined, {}), 'yo')).toBe('espera');
    expect(vistaJugador(sala('jugando', {}), 'yo')).toBe('espera');
    expect(vistaJugador(sala('jugando', { equipo: 'borrado' }), 'yo')).toBe('espera');
    expect(vistaJugador(sala('jugando', { equipo: 'n' }, { publico: { rechazados: ['n'] } }), 'yo')).toBe('espera');
    // Con equipo, a la partida: aunque la pantalla aún no lo haya sumado.
    expect(vistaJugador(sala('jugando', { equipo: 'a' }), 'yo')).toBe('partida');
    expect(vistaJugador(sala('jugando', { equipo: 'n' }, { publico: { rechazados: [] } }), 'yo')).toBe('partida');
    // Al acabar, todos ven el final; el mando lleva la partida aunque no juegue.
    expect(vistaJugador(sala('final', {}), 'yo')).toBe('partida');
    expect(vistaJugador(sala('jugando', {}, { meta: { mandos: { yo: true } } }), 'yo')).toBe('partida');
  });

  test('vistaJugador: el mando sin equipo va a elegirlo solo si lo pide', () => {
    const mando = { meta: { mandos: { yo: true } } };
    expect(vistaJugador(sala('jugando', {}, mando), 'yo', { elegir: true })).toBe('espera');
    const rechazado = { ...mando, publico: { rechazados: ['n'] } };
    expect(vistaJugador(sala('jugando', { equipo: 'n' }, rechazado), 'yo')).toBe('partida');
    expect(vistaJugador(sala('jugando', { equipo: 'n' }, rechazado), 'yo', { elegir: true })).toBe('espera');
    // En cuanto tiene un equipo que juega, vuelve a la partida.
    expect(vistaJugador(sala('jugando', { equipo: 'a' }, mando), 'yo', { elegir: true })).toBe('partida');
    expect(vistaJugador(sala('final', {}, mando), 'yo', { elegir: true })).toBe('partida');
  });

  const reparto = repartoEspera(equipos, {});

  test('equiposParaElegir: en la sala de espera, todos y el color por orden', () => {
    const { lista, cabenMas } = equiposParaElegir(reparto.equipos, null);
    expect(lista.map((e) => [e.id, e.color, e.enPartida])).toEqual([['a', 0, false], ['n', 1, false], ['b', 2, false]]);
    expect(cabenMas).toBe(true);
  });

  test('equiposParaElegir: con la partida, primero los que juegan con su color de la partida', () => {
    const publico = { equipos: [{ id: 'b' }, { id: 'a' }], rechazados: [] };
    const { lista, cabenMas } = equiposParaElegir(reparto.equipos, publico);
    expect(lista.map((e) => [e.id, e.color, e.enPartida])).toEqual([['b', 0, true], ['a', 1, true], ['n', 2, false]]);
    expect(cabenMas).toBe(true);
  });

  test('equiposParaElegir: si ya se ha rechazado un equipo, no caben más: solo los que juegan', () => {
    const publico = { equipos: [{ id: 'b' }, { id: 'a' }], rechazados: ['n'] };
    const { lista, cabenMas } = equiposParaElegir(reparto.equipos, publico);
    expect(lista.map((e) => e.id)).toEqual(['b', 'a']);
    expect(cabenMas).toBe(false);
  });
});

test('vistaJugador en el opening: sin equipo, a la partida en cuanto empieza', () => {
  const s = (estado) => ({ meta: { juego: 'opening', estado, anfitrion: 'h' }, equipos: null, jugadores: { yo: { nombre: 'Ana' } }, publico: null });
  expect(vistaJugador(s('espera'), 'yo')).toBe('espera'); expect(vistaJugador(s(undefined), 'yo')).toBe('espera');
  expect(vistaJugador(s('jugando'), 'yo')).toBe('partida'); expect(vistaJugador(s('final'), 'yo')).toBe('partida');
});
