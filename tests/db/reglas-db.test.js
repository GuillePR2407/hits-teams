// Pruebas de database.rules.json contra el emulador: `npm run test:db` (necesita Java 21).
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, test } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { get, push, ref, remove, serverTimestamp, set, update } from 'firebase/database';

const C = 'ABCD';
const HOST = 'host';
const ANA = 'ana';
const LEO = 'leo';
const DIA = 86400000;

let entorno;

beforeAll(async () => {
  entorno = await initializeTestEnvironment({
    projectId: 'demo-hits-teams',
    database: {
      rules: readFileSync(new URL('../../database.rules.json', import.meta.url), 'utf8'),
      host: '127.0.0.1',
      port: 9000,
    },
  });
});
beforeEach(() => entorno.clearDatabase());
afterAll(() => entorno?.cleanup());

const como = (uid) => entorno.authenticatedContext(uid).database();
const anonimo = () => entorno.unauthenticatedContext().database();
const sembrar = (datos) =>
  entorno.withSecurityRulesDisabled((ctx) => update(ref(ctx.database()), datos));

const meta = (extra = {}) => ({
  anfitrion: HOST, juego: 'anio', estado: 'espera', creada: Date.now() - 1000, ...extra,
});
const jugador = (nombre = 'Ana') => ({ nombre, conectado: true });
const accion = (uid) => ({ uid, tipo: 'confirmar', datos: { pos: 0 }, hora: serverTimestamp() });
const sala = (extra) => sembrar({ [`salas/${C}/meta`]: meta(extra) });

test('sin autenticar no se lee la sala', async () => {
  await sala();
  await assertFails(get(ref(anonimo(), `salas/${C}`)));
  await assertFails(get(ref(anonimo(), `salas/${C}/meta`)));
  // se lee hijo a hijo: un permiso en salas/{c} dejaría ver las solicitudes
  for (const hijo of ['meta', 'publico', 'equipos', 'jugadores', 'acciones']) {
    await assertSucceeds(get(ref(como(ANA), `salas/${C}/${hijo}`)));
  }
  await assertFails(get(ref(como(ANA), `salas/${C}`)));
});

test('crear meta con mi uid como anfitrión', async () => {
  await assertSucceeds(set(ref(como(HOST), `salas/${C}/meta`), meta({ creada: serverTimestamp() })));
  await assertSucceeds(set(ref(como(HOST), `salas/${C}/meta/estado`), 'jugando'));
  await assertSucceeds(set(ref(como(HOST), `salas/${C}/meta/mandos/${ANA}`), true));
});

test('no se sobrescribe una meta ajena, ni siendo mando', async () => {
  await sala({ mandos: { [ANA]: true } });
  await assertFails(set(ref(como(ANA), `salas/${C}/meta`), meta({ anfitrion: ANA })));
  await assertFails(set(ref(como(ANA), `salas/${C}/meta/estado`), 'jugando'));
  await assertFails(set(ref(como(LEO), `salas/${C}/meta/mandos/${LEO}`), true));
  await assertFails(remove(ref(como(ANA), `salas/${C}/meta`)));
});

test('no se crea meta con otro anfitrión ni con fecha futura', async () => {
  await assertFails(set(ref(como(ANA), `salas/${C}/meta`), meta()));
  await assertFails(set(ref(como(HOST), `salas/${C}/meta`), meta({ creada: Date.now() + DIA })));
});

test('solo el anfitrión escribe publico', async () => {
  await sala();
  await assertSucceeds(set(ref(como(HOST), `salas/${C}/publico`), '{}'));
  await assertFails(set(ref(como(ANA), `salas/${C}/publico`), '{}'));
});

test('solo el anfitrión lee y escribe privado', async () => {
  await sala();
  await assertSucceeds(set(ref(como(HOST), `privado/${C}`), { estado: '{}', tokenMando: 't1' }));
  await assertSucceeds(get(ref(como(HOST), `privado/${C}`)));
  await assertFails(get(ref(como(ANA), `privado/${C}`)));
  await assertFails(set(ref(como(ANA), `privado/${C}/tokenMando`), 't2'));
});

test('cada jugador escribe solo su nodo', async () => {
  await sala();
  await assertSucceeds(set(ref(como(ANA), `salas/${C}/jugadores/${ANA}`), jugador()));
  await assertSucceeds(set(ref(como(ANA), `salas/${C}/jugadores/${ANA}/equipo`), 'e1'));
  await assertFails(set(ref(como(ANA), `salas/${C}/jugadores/${LEO}`), jugador('Leo')));
});

test('el anfitrión expulsa a un jugador y no queda un nodo a medias', async () => {
  await sala();
  await sembrar({ [`salas/${C}/jugadores/${LEO}`]: jugador('Leo') });
  await assertFails(remove(ref(como(ANA), `salas/${C}/jugadores/${LEO}`)));
  await assertSucceeds(remove(ref(como(HOST), `salas/${C}/jugadores/${LEO}`)));
  // lo que haría el onDisconnect del expulsado
  await assertFails(set(ref(como(LEO), `salas/${C}/jugadores/${LEO}/conectado`), false));
});

test('el nombre del jugador tiene como mucho 24 caracteres', async () => {
  await sala();
  const nodo = ref(como(ANA), `salas/${C}/jugadores/${ANA}`);
  await assertFails(set(nodo, jugador('x'.repeat(25))));
  await assertSucceeds(set(nodo, jugador('x'.repeat(24))));
});

test('un jugador no puede guardar el token en su nodo', async () => {
  await sala();
  await assertSucceeds(set(ref(como(ANA), `salas/${C}/jugadores/${ANA}`), jugador()));
  await assertFails(set(ref(como(ANA), `salas/${C}/jugadores/${ANA}/token`), 't1'));
});

test('cada uno escribe solo su solicitud de mando', async () => {
  await sala();
  const mia = ref(como(ANA), `salas/${C}/solicitudes/${ANA}`);
  await assertSucceeds(set(mia, 't1'));
  await assertSucceeds(set(mia, 't2'));
  await assertFails(set(ref(como(ANA), `salas/${C}/solicitudes/${LEO}`), 't1'));
  await assertFails(set(ref(como(HOST), `salas/${C}/solicitudes/${LEO}`), 't1'));
  await assertFails(remove(mia));
  await assertFails(set(mia, 'x'.repeat(65)));
});

test('un jugador no lee las solicitudes de mando', async () => {
  await sala({ mandos: { [ANA]: true } });
  await sembrar({ [`salas/${C}/solicitudes/${LEO}`]: 't1' });
  await assertFails(get(ref(como(ANA), `salas/${C}/solicitudes/${LEO}`)));
  await assertFails(get(ref(como(ANA), `salas/${C}/solicitudes`)));
  await assertFails(get(ref(como(LEO), `salas/${C}/solicitudes/${LEO}`)));
  await assertFails(remove(ref(como(ANA), `salas/${C}/solicitudes/${LEO}`)));
});

test('el anfitrión lee y borra las solicitudes de mando', async () => {
  await sala();
  await sembrar({ [`salas/${C}/solicitudes/${ANA}`]: 't1', [`salas/${C}/solicitudes/${LEO}`]: 't2' });
  await assertSucceeds(get(ref(como(HOST), `salas/${C}/solicitudes`)));
  await assertSucceeds(remove(ref(como(HOST), `salas/${C}/solicitudes/${ANA}`)));
  await assertSucceeds(remove(ref(como(HOST), `salas/${C}/solicitudes`)));
});

test('crear una acción solo con mi uid', async () => {
  await sala();
  await assertSucceeds(set(push(ref(como(ANA), `salas/${C}/acciones`)), accion(ANA)));
  await assertFails(set(push(ref(como(ANA), `salas/${C}/acciones`)), accion(LEO)));
  await assertFails(set(push(ref(como(ANA), `salas/${C}/acciones`)), { ...accion(ANA), tipo: 1 }));
});

test('una acción no se modifica y solo la borra el anfitrión', async () => {
  await sala();
  await sembrar({ [`salas/${C}/acciones/a1`]: { uid: ANA, tipo: 'saltar', hora: 1 } });
  await assertFails(set(ref(como(ANA), `salas/${C}/acciones/a1/tipo`), 'comprar'));
  await assertFails(set(ref(como(HOST), `salas/${C}/acciones/a1/tipo`), 'comprar'));
  await assertFails(remove(ref(como(ANA), `salas/${C}/acciones/a1`)));
  await assertSucceeds(remove(ref(como(HOST), `salas/${C}/acciones/a1`)));
});

test('un jugador crea equipos pero no los sobrescribe', async () => {
  await sala();
  const nodo = `salas/${C}/equipos/e1`;
  await assertSucceeds(set(ref(como(ANA), nodo), { nombre: 'Rojos' }));
  await assertFails(set(ref(como(LEO), nodo), { nombre: 'Azules' }));
  await assertFails(set(ref(como(LEO), `${nodo}/nombre`), 'Azules'));
  await assertFails(remove(ref(como(LEO), nodo)));
  await assertSucceeds(set(ref(como(HOST), nodo), { nombre: 'Azules' }));
});

test('en una sala de más de 24 h no se escriben jugadores ni acciones', async () => {
  await sala({ creada: Date.now() - DIA - 60000 });
  await assertFails(set(ref(como(ANA), `salas/${C}/jugadores/${ANA}`), jugador()));
  await assertFails(set(push(ref(como(ANA), `salas/${C}/acciones`)), accion(ANA)));
});

test('en una sala que no existe no se escribe nada de jugador', async () => {
  await assertFails(set(ref(como(ANA), `salas/${C}/jugadores/${ANA}`), jugador()));
  await assertFails(set(push(ref(como(ANA), `salas/${C}/acciones`)), accion(ANA)));
  await assertFails(set(ref(como(ANA), `salas/${C}/equipos/e1`), { nombre: 'Rojos' }));
  await assertFails(set(ref(como(ANA), `salas/${C}/solicitudes/${ANA}`), 't1'));
});

test('solo el anfitrión borra la sala entera y su parte privada', async () => {
  await sala();
  await sembrar({ [`privado/${C}/tokenMando`]: 't1', [`anfitriones/${HOST}/${C}`]: 1 });
  await assertFails(remove(ref(como(ANA), `salas/${C}`)));
  await assertSucceeds(update(ref(como(HOST)), {
    [`salas/${C}`]: null, [`privado/${C}`]: null, [`anfitriones/${HOST}/${C}`]: null,
  }));
});

test('anfitriones/{uid} solo lo lee y escribe ese uid', async () => {
  await assertSucceeds(set(ref(como(HOST), `anfitriones/${HOST}/${C}`), Date.now()));
  await assertSucceeds(get(ref(como(HOST), `anfitriones/${HOST}`)));
  await assertFails(get(ref(como(ANA), `anfitriones/${HOST}`)));
  await assertFails(set(ref(como(ANA), `anfitriones/${HOST}/WXYZ`), Date.now()));
});
