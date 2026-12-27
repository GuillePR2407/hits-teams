// Todo el acceso a Firebase. Los permisos están en database.rules.json.
import {
  get, onDisconnect, onValue, push, ref, remove, serverTimestamp, set, update,
} from 'firebase/database';
import { iniciarFirebase, uidActual } from './firebase.js';
import { generarCodigo, nombreLibre, normalizarNombre } from './sala.js';

const INTENTOS = 5;
const HIJOS = ['meta', 'equipos', 'jugadores', 'publico']; // salas/{c} entera no se puede leer

const nodo = (ruta) => ref(iniciarFirebase().db, ruta);
const enSala = (c, ruta) => nodo(`salas/${c}/${ruta}`);
const leer = async (referencia) => (await get(referencia)).val();
// Sin sesión las reglas lo deniegan todo: antes de cada operación se espera al usuario anónimo.
const escribir = async (referencia, valor) => {
  await uidActual();
  await set(referencia, valor);
};

export async function leerMeta(c) {
  await uidActual();
  return leer(enSala(c, 'meta'));
}

export async function crearSala({ juego, opciones }) {
  const uid = await uidActual();
  const meta = {
    anfitrion: uid,
    juego,
    opciones: { ...opciones, meta: Number(opciones.meta) },
    estado: 'espera',
    creada: serverTimestamp(),
  };
  let ultimoError = new Error('No queda ningún código de sala libre');
  for (let intento = 0; intento < INTENTOS; intento++) {
    const c = generarCodigo();
    if (await leerMeta(c)) continue; // ocupado o caducado: se prueba con otro
    try {
      await set(enSala(c, 'meta'), meta);
    } catch (error) {
      // Alguien se ha adelantado, o quedan restos de una sala vieja con ese código.
      if (error.code !== 'PERMISSION_DENIED') throw error;
      ultimoError = error;
      continue;
    }
    // Escrituras separadas y en este orden: las reglas de privado miran la meta ya guardada.
    await set(nodo(`privado/${c}`), { tokenMando: crypto.randomUUID() });
    await set(nodo(`anfitriones/${uid}/${c}`), serverTimestamp());
    return c;
  }
  throw ultimoError;
}

// Hora del servidor, para que un reloj mal puesto no dé por caducada una sala.
export async function ahoraServidor() {
  const desfase = await new Promise((ok) => {
    onValue(nodo('.info/serverTimeOffset'), (s) => ok(s.val() ?? 0), { onlyOnce: true });
  });
  return Date.now() + desfase;
}

// Una escucha de presencia por sala.
const presencias = new Map();

// Al cortarse la conexión el servidor pone conectado a false; al volver hay que marcarlo otra vez.
async function marcarPresencia(c, uid) {
  const conectado = enSala(c, `jugadores/${uid}/conectado`);
  const marcar = async () => {
    await onDisconnect(conectado).set(false);
    await set(conectado, true);
  };
  await marcar();
  presencias.get(c)?.();
  presencias.set(c, onValue(nodo('.info/connected'), (s) => {
    // Si me han sacado de la sala, las reglas lo rechazan: no hay nada que hacer.
    if (s.val()) marcar().catch(() => {});
  }));
}

const nombres = (lista) => Object.values(lista ?? {}).map((x) => x.nombre);

export async function unirse(c, nombre) {
  const uid = await uidActual();
  const { [uid]: _yo, ...otros } = (await leer(enSala(c, 'jugadores'))) ?? {};
  await update(enSala(c, `jugadores/${uid}`), {
    nombre: nombreLibre(normalizarNombre(nombre, 'Jugador'), nombres(otros)),
    conectado: true,
  });
  await marcarPresencia(c, uid);
}

export async function crearEquipo(c, nombre) {
  await uidActual();
  const usados = nombres(await leer(enSala(c, 'equipos')));
  const equipo = push(enSala(c, 'equipos'));
  await set(equipo, { nombre: nombreLibre(normalizarNombre(nombre, 'Equipo'), usados) });
  return equipo.key;
}

export async function elegirEquipo(c, equipoId) {
  const uid = await uidActual();
  await set(enSala(c, `jugadores/${uid}/equipo`), equipoId);
}

export async function registrarToken(c, token) {
  const uid = await uidActual();
  await set(enSala(c, `solicitudes/${uid}`), token);
}

// Escucha varios nodos. Devuelve ya la función que los suelta, aunque la sesión aún no esté lista.
function escuchar(referencias, alLlegar) {
  let parado = false;
  let soltar = [];
  const fallo = (error) => console.error('No se puede escuchar la sala', error);
  uidActual().then(() => {
    if (parado) return;
    soltar = referencias().map(([clave, r]) => onValue(r, (s) => !parado && alLlegar(clave, s), fallo));
  }).catch(fallo);
  return () => {
    parado = true;
    soltar.forEach((off) => off());
  };
}

// cb recibe la sala completa en cuanto han llegado todos los hijos y después en cada cambio.
export function escucharSala(c, cb) {
  const sala = {};
  return escuchar(() => HIJOS.map((h) => [h, enSala(c, h)]), (hijo, s) => {
    const valor = s.val();
    sala[hijo] = hijo === 'publico' && valor !== null ? JSON.parse(valor) : valor;
    if (HIJOS.every((h) => h in sala)) cb({ ...sala });
  });
}

export async function enviarAccion(c, tipo, datos = {}) {
  const uid = await uidActual();
  await set(push(enSala(c, 'acciones')), { uid, tipo, datos, hora: serverTimestamp() });
}

export function escucharAcciones(c, cb) {
  return escuchar(() => [['acciones', enSala(c, 'acciones')]], (_, s) => {
    const acciones = [];
    // forEach recorre en orden de clave; devolver algo que no sea true lo deja seguir.
    s.forEach((hijo) => {
      acciones.push({ key: hijo.key, datos: {}, ...hijo.val() });
    });
    cb(acciones);
  });
}

export async function borrarAccion(c, key) {
  await uidActual();
  await remove(enSala(c, `acciones/${key}`));
}

export async function publicar(c, publico) {
  await escribir(enSala(c, 'publico'), JSON.stringify(publico));
}

export async function guardarPrivado(c, g) {
  await escribir(nodo(`privado/${c}/estado`), JSON.stringify(g));
}

export async function leerPrivado(c) {
  await uidActual();
  const privado = await leer(nodo(`privado/${c}`));
  return {
    estado: privado?.estado ? JSON.parse(privado.estado) : null,
    tokenMando: privado?.tokenMando ?? null,
  };
}

export async function anadirMando(c, uid) {
  await escribir(enSala(c, `meta/mandos/${uid}`), true);
}

export async function expulsar(c, uid) {
  await uidActual();
  await remove(enSala(c, `jugadores/${uid}`));
}

export async function ponerEstado(c, estado) {
  await escribir(enSala(c, 'meta/estado'), estado);
}
