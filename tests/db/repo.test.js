// repo.js contra los emuladores: `npm run test:db` (necesita Java 21).
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { deleteApp, getApps } from 'firebase/app';
import { goOffline, goOnline, onValue, ref, set } from 'firebase/database';
import * as anfitrion from '../../src/online/repo.js';
import { iniciarFirebase, uidActual } from '../../src/online/firebase.js';

// Otro usuario = otra copia de los módulos sobre una app de Firebase con su propio nombre (y sesión).
async function otroUsuario(nombre) {
  vi.resetModules();
  vi.doMock('firebase/app', async () => {
    const real = await vi.importActual('firebase/app');
    return { ...real, initializeApp: (config) => real.initializeApp(config, nombre) };
  });
  const repo = await import('../../src/online/repo.js');
  const firebase = await import('../../src/online/firebase.js');
  vi.doUnmock('firebase/app');
  return { repo, uid: await firebase.uidActual(), db: firebase.iniciarFirebase().db };
}

// Espera a que una escucha entregue un valor que cumpla la condición.
const hasta = (escuchar, cumple) => new Promise((ok) => {
  const parar = escuchar((v) => {
    if (!cumple(v)) return;
    ok(v);
    queueMicrotask(() => parar());
  });
});

const jugadorEn = async (id, cumple = () => true) => {
  const { jugadores } = await hasta(
    (cb) => anfitrion.escucharSala(codigo, cb),
    (s) => s.jugadores?.[id] && cumple(s.jugadores[id]),
  );
  return jugadores[id];
};
// Corta y recupera la conexión, y deja tiempo a lo que se dispare al volver.
async function reconectar(usuario) {
  goOffline(usuario.db);
  goOnline(usuario.db);
  await usuario.repo.registrarToken(codigo, 'x'); // no se resuelve hasta que el servidor contesta
  await new Promise((ok) => setTimeout(ok, 500));
}

let uid;
let ana;
let codigo;
const opciones = { meta: '10', musica: 'todo', epoca: '0' };

beforeAll(async () => {
  uid = await uidActual();
  ana = await otroUsuario('ana');
  codigo = await anfitrion.crearSala({ juego: 'anio', opciones });
});
afterAll(() => Promise.all(getApps().map((app) => deleteApp(app))));

describe('repo', () => {
  test('crearSala da un código de 4 letras y deja meta y privado', async () => {
    expect(codigo).toMatch(/^[A-HJ-NP-Z]{4}$/);
    expect(await anfitrion.leerMeta(codigo)).toMatchObject({
      anfitrion: uid, juego: 'anio', estado: 'espera', opciones: { meta: 10, musica: 'todo', epoca: '0' },
    });
    const privado = await anfitrion.leerPrivado(codigo);
    expect(privado.estado).toBeNull();
    expect(privado.tokenMando).toMatch(/^[0-9a-f-]{36}$/);
    expect(await anfitrion.leerMeta('ZZZI')).toBeNull();
  });

  test('crearSala prueba otro código si el primero está ocupado', async () => {
    const letra = (l) => (l.charCodeAt(0) - 65 - (l > 'I') - (l > 'O') + 0.5) / 24;
    const azar = [...codigo].map(letra);
    const espia = vi.spyOn(Math, 'random').mockImplementation(() => azar.shift() ?? 0.99);
    const otro = await ana.repo.crearSala({ juego: 'anio', opciones });
    espia.mockRestore();
    expect(otro).toBe('ZZZZ'); // lo que sale de 0.99
    expect((await anfitrion.leerMeta(codigo)).anfitrion).toBe(uid);
  });

  test('las reglas se aplican: un jugador no publica ni lee lo privado', async () => {
    await expect(ana.repo.publicar(codigo, {})).rejects.toThrow(/permission/i);
    await expect(ana.repo.leerPrivado(codigo)).rejects.toThrow(/permission/i);
  });

  test('unirse: el anfitrión lo ve conectado, y la presencia sobrevive a un corte', async () => {
    await ana.repo.unirse(codigo, '  Ana  ');
    const escuchar = (cb) => anfitrion.escucharSala(codigo, cb);
    const sala = await hasta(escuchar, (s) => s.jugadores?.[ana.uid]);
    expect(sala.jugadores[ana.uid]).toEqual({ nombre: 'Ana', conectado: true });
    expect(sala.meta.anfitrion).toBe(uid);
    expect(sala.equipos).toBeNull();
    expect(sala.publico).toBeNull();

    goOffline(ana.db);
    await hasta(escuchar, (s) => s.jugadores[ana.uid].conectado === false);
    goOnline(ana.db);
    await hasta(escuchar, (s) => s.jugadores[ana.uid].conectado === true);
  });

  test('nombres repetidos: se numeran, y volver a entrar conserva el propio', async () => {
    const leo = await otroUsuario('leo');
    await leo.repo.unirse(codigo, 'ana');
    await ana.repo.unirse(codigo, 'Ana');
    const { jugadores } = await hasta((cb) => anfitrion.escucharSala(codigo, cb), (s) => s.jugadores?.[leo.uid]);
    expect(jugadores[leo.uid].nombre).toBe('ana 2');
    expect(jugadores[ana.uid].nombre).toBe('Ana');
  });

  test('equipos, token de mando y publico', async () => {
    const id = await ana.repo.crearEquipo(codigo, 'Rojos');
    const id2 = await ana.repo.crearEquipo(codigo, 'rojos');
    await ana.repo.elegirEquipo(codigo, id);
    await ana.repo.registrarToken(codigo, 't1');
    await anfitrion.publicar(codigo, { fase: 'colocar', retos: [] });
    const sala = await hasta(
      (cb) => anfitrion.escucharSala(codigo, cb),
      (s) => s.publico && s.jugadores?.[ana.uid]?.equipo,
    );
    expect(sala.equipos).toEqual({ [id]: { nombre: 'Rojos' }, [id2]: { nombre: 'rojos 2' } });
    expect(sala.jugadores[ana.uid].equipo).toBe(id);
    expect(sala.publico).toEqual({ fase: 'colocar', retos: [] });
  });

  test('escucharSolicitudes ve el token pedido y borrarSolicitud lo quita', async () => {
    const pedidas = await hasta((cb) => anfitrion.escucharSolicitudes(codigo, cb), (s) => s[ana.uid]);
    expect(pedidas[ana.uid]).toBe('t1');
    await anfitrion.borrarSolicitud(codigo, ana.uid);
    await hasta((cb) => anfitrion.escucharSolicitudes(codigo, cb), (s) => !s[ana.uid]);
    // borrar la de otro jugador es cosa del anfitrión
    await ana.repo.registrarToken(codigo, 't2');
    await expect(ana.repo.borrarSolicitud(codigo, ana.uid)).rejects.toThrow(/permission/i);
    await anfitrion.borrarSolicitud(codigo, ana.uid);
  });

  test('enviarAccion llega a escucharAcciones en orden, y borrarAccion la quita', async () => {
    const recibidas = hasta((cb) => anfitrion.escucharAcciones(codigo, cb), (l) => l.length === 2);
    await ana.repo.enviarAccion(codigo, 'confirmar', { pos: 0 });
    await ana.repo.enviarAccion(codigo, 'saltar');
    const [a, b] = await recibidas;
    expect(a).toMatchObject({ uid: ana.uid, tipo: 'confirmar', datos: { pos: 0 } });
    expect(a.hora).toEqual(expect.any(Number));
    expect(b).toMatchObject({ tipo: 'saltar', datos: {} });
    expect(a.key < b.key).toBe(true);

    await anfitrion.borrarAccion(codigo, a.key);
    await anfitrion.borrarAccion(codigo, b.key);
    await hasta((cb) => anfitrion.escucharAcciones(codigo, cb), (l) => l.length === 0);
  });

  test('guardarPrivado, ponerEstado, anadirMando y expulsar', async () => {
    const { tokenMando } = await anfitrion.leerPrivado(codigo);
    await anfitrion.guardarPrivado(codigo, { ronda: 1 });
    expect(await anfitrion.leerPrivado(codigo)).toEqual({ estado: { ronda: 1 }, tokenMando });
    const guardada = hasta((cb) => anfitrion.escucharPrivado(codigo, cb), (e) => e?.ronda === 2);
    await anfitrion.guardarPrivado(codigo, { ronda: 2, sesion: 's' });
    expect(await guardada).toEqual({ ronda: 2, sesion: 's' });
    // un jugador no puede escucharla
    const error = await new Promise((ok) => ana.repo.escucharPrivado(codigo, () => {}, ok));
    expect(error).toBeInstanceOf(Error);
    await anfitrion.ponerEstado(codigo, 'jugando');
    await anfitrion.anadirMando(codigo, ana.uid);
    expect(await anfitrion.leerMeta(codigo)).toMatchObject({ estado: 'jugando', mandos: { [ana.uid]: true } });

    await anfitrion.expulsar(codigo, ana.uid);
    const sala = await hasta((cb) => anfitrion.escucharSala(codigo, cb), (s) => !s.jugadores?.[ana.uid]);
    expect(Object.keys(sala.jugadores)).toHaveLength(1);
    expect((await anfitrion.leerMeta(codigo)).mandos).toBeUndefined(); // también pierde el mando
    // el expulsado no puede dejar un nodo a medias
    await expect(set(ref(ana.db, `salas/${codigo}/jugadores/${ana.uid}/conectado`), true)).rejects.toThrow(/permission/i);
    expect(iniciarFirebase().db).not.toBe(ana.db);
  });

  test('guardarPrivadoSi solo guarda si la partida es de esa sesión, y reclamarPrivado se la queda', async () => {
    const otra = await anfitrion.crearSala({ juego: 'anio', opciones });
    // sin partida: se puede guardar la primera, y reclamar no encuentra nada
    expect(await anfitrion.reclamarPrivado(otra, 'b')).toBeNull();
    expect((await anfitrion.leerPrivado(otra)).estado).toBeNull();
    expect(await anfitrion.guardarPrivadoSi(otra, { ronda: 1, sesion: 'a' }, 'a')).toBe(true);
    expect(await anfitrion.guardarPrivadoSi(otra, { ronda: 2, sesion: 'a' }, 'a')).toBe(true);
    // B se la queda tal como está en el servidor
    expect(await anfitrion.reclamarPrivado(otra, 'b')).toEqual({ ronda: 2, sesion: 'b' });
    // A ya no puede guardar encima
    expect(await anfitrion.guardarPrivadoSi(otra, { ronda: 3, sesion: 'a' }, 'a')).toBe(false);
    expect((await anfitrion.leerPrivado(otra)).estado).toEqual({ ronda: 2, sesion: 'b' });
    expect(await anfitrion.guardarPrivadoSi(otra, { ronda: 3, sesion: 'b' }, 'b')).toBe(true);
    // y un jugador no puede ni reclamarla
    await expect(ana.repo.reclamarPrivado(otra, 'x')).rejects.toThrow(/permission/i);
  });

  test('volver a la sala de espera: con null se borra la partida (solo la propia) y la publicada', async () => {
    const otra = await anfitrion.crearSala({ juego: 'anio', opciones });
    await anfitrion.guardarPrivadoSi(otra, { fase: 'final', sesion: 'a' }, 'a');
    await anfitrion.publicar(otra, { fase: 'final' });
    await anfitrion.ponerEstado(otra, 'final');
    // otra sesión no la borra
    expect(await anfitrion.guardarPrivadoSi(otra, null, 'b')).toBe(false);
    expect((await anfitrion.leerPrivado(otra)).estado).toEqual({ fase: 'final', sesion: 'a' });
    // la suya sí, y el token del mando se queda
    expect(await anfitrion.guardarPrivadoSi(otra, null, 'a')).toBe(true);
    const { estado, tokenMando } = await anfitrion.leerPrivado(otra);
    expect(estado).toBeNull();
    expect(tokenMando).toEqual(expect.any(String));
    await anfitrion.publicar(otra, null);
    await anfitrion.ponerEstado(otra, 'espera');
    const sala = await hasta((cb) => anfitrion.escucharSala(otra, cb), (s) => s.meta.estado === 'espera');
    expect(sala.publico).toBeNull();
    // y se puede empezar otra
    expect(await anfitrion.guardarPrivadoSi(otra, { fase: 'colocar', sesion: 'b' }, 'b')).toBe(true);
  });

  test('salir libera la presencia y una reconexión no la recupera', async () => {
    const eva = await otroUsuario('eva');
    await eva.repo.unirse(codigo, 'Eva');
    await eva.repo.salir(codigo);
    expect((await jugadorEn(eva.uid, (j) => !j.conectado)).conectado).toBe(false);
    await reconectar(eva);
    expect((await jugadorEn(eva.uid)).conectado).toBe(false);
  });

  test('salir mientras se está entrando no deja presencia', async () => {
    const ian = await otroUsuario('ian');
    // antes de escribir: no se llega a crear el jugador
    const antes = ian.repo.unirse(codigo, 'Ian');
    await Promise.all([antes, ian.repo.salir(codigo)]);
    await reconectar(ian);
    const { jugadores } = await hasta((cb) => anfitrion.escucharSala(codigo, cb), () => true);
    expect(jugadores[ian.uid]).toBeUndefined();

    // con la escritura ya enviada: Firebase la avisa en local antes de que conteste el servidor
    let salida;
    const parar = onValue(ref(ian.db, `salas/${codigo}/jugadores/${ian.uid}`), (s) => {
      if (s.exists()) salida ??= ian.repo.salir(codigo);
    });
    await ian.repo.unirse(codigo, 'Ian');
    expect(salida).toBeDefined();
    await salida;
    parar();
    await reconectar(ian);
    expect((await jugadorEn(ian.uid)).conectado).toBe(false);
  });

  test('escucharSala avisa si no puede escuchar', async () => {
    const error = await new Promise((ok) => anfitrion.escucharSala('A.B', () => {}, ok));
    expect(error).toBeInstanceOf(Error);
  });
});
