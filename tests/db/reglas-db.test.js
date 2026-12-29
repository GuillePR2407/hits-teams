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

const enviar = (extra) => set(push(ref(como(ANA), `salas/${C}/acciones`)), { ...accion(ANA), ...extra });

test('datos de una acción: solo los campos previstos', async () => {
  await sala();
  await assertSucceeds(enviar({ datos: { pos: 2 } }));
  await assertSucceeds(enviar({ datos: { acierto: true, uid: LEO, comoEquipo: 'e1' } }));
  await assertSucceeds(enviar({ datos: { carta: 1440833098 } }));
  await assertSucceeds(enviar({ datos: { carta: 'c12' } }));
  await assertFails(enviar({ datos: { carta: 'x'.repeat(41) } }));
  await assertFails(enviar({ datos: { carta: true } }));
  await assertFails(enviar({ datos: { carta: 1, basura: 'x' } }));
  // R13: el turno que quiere pasar pasarTurno.
  await assertSucceeds(enviar({ datos: { turno: 7 } }));
  await assertFails(enviar({ datos: { turno: '7' } }));
  await assertFails(enviar({ datos: { turno: true } }));
  await assertFails(enviar({ datos: { turno: { n: 7 } } }));
  await assertFails(enviar({ datos: { pos: 2, basura: 'x' } }));
  await assertFails(enviar({ datos: 'x'.repeat(1000) }));
  await assertFails(enviar({ datos: { pos: 'x'.repeat(1000) } }));
  await assertFails(enviar({ datos: { acierto: 'si' } }));
  await assertFails(enviar({ datos: { uid: 'x'.repeat(129) } }));
  await assertFails(enviar({ datos: { comoEquipo: 'x'.repeat(41) } }));
});

test('datos de una acción del opening', async () => {
  await sala({ juego: 'opening' });
  await assertSucceeds(enviar({ tipo: 'pulsar', datos: { carta: 9139 } }));
  await assertSucceeds(enviar({ tipo: 'responder', datos: { carta: 9139, cancion: 'Gurenge', artista: '', anime: 'x'.repeat(80) } }));
  await assertSucceeds(enviar({ tipo: 'puntuar', datos: { carta: 9139, turno: 0, cancion: true, artista: false, anime: true } }));
  await assertSucceeds(enviar({ tipo: 'corregir', datos: { carta: 9139, respuesta: 0, parte: 'anime', valor: true } }));
  await assertSucceeds(enviar({ tipo: 'corregir', datos: { carta: 9139, respuesta: 3, parte: 'cancion', valor: false } }));
  await assertSucceeds(enviar({ tipo: 'corregir', datos: { carta: 9139, respuesta: 1, parte: 'artista', valor: true } }));
  const malos = [
    { cancion: 'x'.repeat(81) },
    { artista: 'x'.repeat(81) },
    { anime: 3 },
    { cancion: { a: 1 } },
    { respuesta: '0' },
    { respuesta: 0.5 },
    { respuesta: -1 },
    { respuesta: true },
    { parte: 'otra' },
    { parte: true },
    { valor: 'si' },
    { valor: 1 },
    { carta: 1, texto: 'x' },
  ];
  for (const datos of malos) await assertFails(enviar({ tipo: 'corregir', datos }));
});

test('la hora de una acción es la del servidor', async () => {
  await sala();
  await assertFails(enviar({ hora: 1 }));
  await assertSucceeds(enviar({ hora: serverTimestamp() }));
});

test('meta solo admite los campos y valores previstos', async () => {
  const nodo = ref(como(HOST), `salas/${C}/meta`);
  const opciones = { meta: 10, musica: 'todo', epoca: '0', respuesta: 'escrita', rapido: true, rondas: 3 };
  await assertSucceeds(set(nodo, meta({ opciones })));
  await assertSucceeds(set(nodo, meta({ juego: 'opening', opciones: { canciones: 15, modo: 'escrita', epoca: '2010s' } })));
  await assertSucceeds(set(nodo, meta({ juego: 'opening', opciones: { canciones: 15, modo: 'escrita', desde: 1980, hasta: 2026, tipos: 'op-ed', popularidad: 'conocidos', inicio: 'principio' } })));
  for (const estado of ['jugando', 'final', 'espera']) {
    await assertSucceeds(set(ref(como(HOST), `salas/${C}/meta/estado`), estado));
  }
  const malos = {
    estado: 'otro',
    juego: 'x'.repeat(21),
    basura: 'x',
    'mandos/ana': false,
    mandos: 'x'.repeat(100),
    opciones: 'x'.repeat(100),
    'opciones/meta': '10',
    'opciones/musica': 'x'.repeat(21),
    'opciones/epoca': 'x'.repeat(21),
    'opciones/nueva': 'x'.repeat(21),
    'opciones/honda': { a: 1 },
  };
  for (const [campo, valor] of Object.entries(malos)) {
    await assertFails(set(ref(como(HOST), `salas/${C}/meta/${campo}`), valor));
  }
});

test('publico tiene un tamaño máximo', async () => {
  await sala();
  const nodo = ref(como(HOST), `salas/${C}/publico`);
  await assertSucceeds(set(nodo, 'x'.repeat(99999)));
  await assertFails(set(nodo, 'x'.repeat(100000)));
});

const caducada = () => Date.now() - DIA - 60000;
const nueva = () => meta({ anfitrion: LEO, creada: serverTimestamp() });

test('una sala vigente no se borra ni se ocupa', async () => {
  await sala();
  await sembrar({ [`privado/${C}/tokenMando`]: 't1' });
  await assertFails(remove(ref(como(LEO), `salas/${C}`)));
  await assertFails(remove(ref(como(LEO), `privado/${C}`)));
  await assertFails(update(ref(como(LEO)), { [`salas/${C}/meta`]: nueva(), [`privado/${C}`]: null }));
});

test('un código caducado se reutiliza sin ver lo que dejó el anterior', async () => {
  await sala({ creada: caducada() });
  await sembrar({
    [`privado/${C}/tokenMando`]: 't1',
    [`salas/${C}/equipos/e1`]: { nombre: 'Rojos' },
  });
  // ni ocupando meta por encima, ni borrando solo lo privado
  await assertFails(set(ref(como(LEO), `salas/${C}/meta`), nueva()));
  await assertFails(update(ref(como(LEO)), { [`salas/${C}/meta`]: nueva(), [`privado/${C}`]: null }));
  await assertFails(get(ref(como(LEO), `privado/${C}`)));
  await assertSucceeds(update(ref(como(LEO)), { [`salas/${C}`]: null, [`privado/${C}`]: null }));
  await assertSucceeds(set(ref(como(LEO), `salas/${C}/meta`), nueva()));
  await assertSucceeds(get(ref(como(LEO), `privado/${C}`)));
});

test('un código caducado y sin restos se ocupa directamente', async () => {
  await sala({ creada: caducada() });
  await assertSucceeds(set(ref(como(LEO), `salas/${C}/meta`), nueva()));
});

test('lo privado que quedó sin meta no lo hereda quien cree la sala', async () => {
  await sembrar({ [`privado/${C}/tokenMando`]: 't1' });
  await assertFails(set(ref(como(LEO), `salas/${C}/meta`), nueva()));
  await assertSucceeds(remove(ref(como(LEO), `privado/${C}`)));
  await assertSucceeds(set(ref(como(LEO), `salas/${C}/meta`), nueva()));
});

test('en una sala caducada no se crean equipos', async () => {
  await sala({ creada: caducada() });
  await assertFails(set(ref(como(ANA), `salas/${C}/equipos/e1`), { nombre: 'Rojos' }));
});

test('un mando no escribe publico ni privado', async () => {
  await sala({ mandos: { [ANA]: true } });
  await assertFails(set(ref(como(ANA), `salas/${C}/publico`), '{}'));
  await assertFails(set(ref(como(ANA), `privado/${C}/estado`), '{}'));
  await assertFails(get(ref(como(ANA), `privado/${C}`)));
});

test('anfitriones/{uid} no admite un valor suelto', async () => {
  await assertFails(set(ref(como(HOST), `anfitriones/${HOST}`), 'x'.repeat(100)));
  await assertSucceeds(set(ref(como(HOST), `anfitriones/${HOST}`), { [C]: 1 }));
  await assertSucceeds(remove(ref(como(HOST), `anfitriones/${HOST}`)));
});
