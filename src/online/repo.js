// Todo el acceso a Firebase. Los permisos están en database.rules.json.
// Cada función que escribe espera a la sesión una sola vez y después escribe: así las escrituras salen
// en el orden en que se llaman (anfitrion.js publica y luego borra contando con ello).
import {
  get, onDisconnect, onValue, push, ref, remove, runTransaction, serverTimestamp, set, update,
} from 'firebase/database';
import { iniciarFirebase, uidActual } from './firebase.js';
import {
  estadoDeSala, generarCodigo, nombreLibre, normalizarNombre, salasCaducadas,
} from './sala.js';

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

// Borra una sala mía caducada y su entrada en anfitriones. Devuelve si ha borrado la sala.
async function limpiarSala(uid, c, ahora) {
  const meta = await leer(enSala(c, 'meta'));
  // Con ese código, otro anfitrión puede haber creado una sala después: esa no se toca.
  const mia = !meta || meta.anfitrion === uid;
  // Si es mía pero nueva, la estoy creando ahora desde otra pestaña y la entrada aún es la vieja.
  if (mia && estadoDeSala(meta, ahora) === 'abierta') return false;
  // Las dos a la vez: las reglas miran la meta de antes de borrar.
  if (mia) await update(nodo('/'), { [`salas/${c}`]: null, [`privado/${c}`]: null });
  await remove(nodo(`anfitriones/${uid}/${c}`));
  return mia;
}

// Borra mis salas caducadas y devuelve cuántas. La que falle se queda para otra vez.
export async function limpiarMisSalas() {
  const uid = await uidActual();
  const mias = await leer(nodo(`anfitriones/${uid}`));
  const ahora = await ahoraServidor();
  const limpiadas = await Promise.all(salasCaducadas(mias, ahora).map((c) => limpiarSala(uid, c, ahora)
    .catch((error) => {
      console.error(`No se puede limpiar la sala ${c}`, error);
      return false;
    })));
  return limpiadas.filter(Boolean).length;
}

export async function crearSala({ juego, opciones }) {
  const uid = await uidActual();
  // Limpiar es un extra: si falla, la sala se crea igual.
  await limpiarMisSalas().catch((error) => console.error('No se pueden limpiar las salas viejas', error));
  const meta = {
    anfitrion: uid,
    juego,
    // Solo el juego del año tiene meta (las cartas para ganar); el opening no la lleva.
    opciones: { ...opciones, ...(opciones.meta != null && { meta: Number(opciones.meta) }) },
    estado: 'espera',
    creada: serverTimestamp(),
  };
  // Antes de escribir nada: si no se puede generar (sin https), no queda una sala huérfana.
  const tokenMando = crypto.randomUUID();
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
    await set(nodo(`privado/${c}`), { tokenMando });
    await set(nodo(`anfitriones/${uid}/${c}`), serverTimestamp());
    return c;
  }
  throw ultimoError;
}

// Lo que va adelantado el reloj del servidor respecto al de este dispositivo, en ms.
export async function desfaseServidor() {
  return new Promise((ok) => {
    onValue(nodo('.info/serverTimeOffset'), (s) => ok(s.val() ?? 0), { onlyOnce: true });
  });
}

// Hora del servidor, para que un reloj mal puesto no dé por caducada una sala.
export async function ahoraServidor() {
  return Date.now() + await desfaseServidor();
}

// Presencia: la visita en curso a cada sala. salir() la quita, y lo que siga en vuelo de esa visita
// ya no registra nada.
const presencias = new Map();

// Al cortarse la conexión el servidor pone conectado a false; al volver hay que marcarlo otra vez.
async function marcarPresencia(c, visita) {
  const vigente = () => presencias.get(c) === visita;
  const conectado = enSala(c, `jugadores/${visita.uid}/conectado`);
  const marcar = async () => {
    if (!vigente()) return;
    await onDisconnect(conectado).set(false);
    if (vigente()) await set(conectado, true);
  };
  await marcar();
  if (!vigente()) return;
  visita.soltar?.();
  visita.soltar = onValue(nodo('.info/connected'), (s) => {
    // Si me han sacado de la sala, las reglas lo rechazan: no hay nada que hacer.
    if (s.val()) marcar().catch(() => {});
  });
}

const nombres = (lista) => Object.values(lista ?? {}).map((x) => x.nombre);

export async function unirse(c, nombre) {
  if (!presencias.has(c)) presencias.set(c, {});
  const visita = presencias.get(c);
  const uid = await uidActual();
  const { [uid]: _yo, ...otros } = (await leer(enSala(c, 'jugadores'))) ?? {};
  if (presencias.get(c) !== visita) return; // se ha salido antes de escribir nada
  visita.uid = uid;
  await update(enSala(c, `jugadores/${uid}`), {
    nombre: nombreLibre(normalizarNombre(nombre, 'Jugador'), nombres(otros)),
    conectado: true,
  });
  await marcarPresencia(c, visita);
}

// Al dejar la sala: se deja de marcar la presencia y el jugador queda desconectado.
export async function salir(c) {
  const visita = presencias.get(c);
  if (!visita) return;
  presencias.delete(c);
  visita.soltar?.();
  if (!visita.uid) return;
  const conectado = enSala(c, `jugadores/${visita.uid}/conectado`);
  // Las dos órdenes salen ya, sin esperar entre ellas: una entrada posterior va detrás.
  await Promise.all([onDisconnect(conectado).cancel(), set(conectado, false)]);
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
function escuchar(referencias, alLlegar, alFallar) {
  let parado = false;
  let soltar = [];
  const fallo = (error) => {
    console.error('No se puede escuchar la sala', error);
    if (!parado) alFallar?.(error);
  };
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
export function escucharSala(c, cb, alFallar) {
  const sala = {};
  return escuchar(() => HIJOS.map((h) => [h, enSala(c, h)]), (hijo, s) => {
    const valor = s.val();
    sala[hijo] = hijo === 'publico' && valor !== null ? JSON.parse(valor) : valor;
    if (HIJOS.every((h) => h in sala)) cb({ ...sala });
  }, alFallar);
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

// Solicitudes de mando (R7): { [uid]: token }. Solo las lee y las borra el anfitrión.
export function escucharSolicitudes(c, cb) {
  return escuchar(() => [['solicitudes', enSala(c, 'solicitudes')]], (_, s) => cb(s.val() ?? {}));
}

export async function borrarSolicitud(c, uid) {
  await uidActual();
  await remove(enSala(c, `solicitudes/${uid}`));
}

export async function borrarAccion(c, key) {
  await uidActual();
  await remove(enSala(c, `acciones/${key}`));
}

// null la borra (al volver a la sala de espera).
export async function publicar(c, publico) {
  await escribir(enSala(c, 'publico'), publico == null ? null : JSON.stringify(publico));
}

export async function guardarPrivado(c, g) {
  await escribir(nodo(`privado/${c}/estado`), JSON.stringify(g));
}

// Guarda la partida solo si sigue siendo de esta pestaña (o aún no hay ninguna); con null la borra. Es una
// transacción: si otra pestaña la ha reclamado, no escribe nada y devuelve false.
export async function guardarPrivadoSi(c, g, sesion) {
  const texto = g == null ? null : JSON.stringify(g); // ya: g sigue cambiando mientras se espera
  await uidActual();
  const { committed } = await runTransaction(nodo(`privado/${c}/estado`), (actual) => {
    if (actual !== null && JSON.parse(actual).sesion !== sesion) return undefined; // de otra: no se toca
    return texto;
  }, { applyLocally: false });
  return committed;
}

// Se queda con la partida guardada, la que haya en el servidor en ese momento, y la firma con su sesión.
// Devuelve esa partida, o null si no hay ninguna.
export async function reclamarPrivado(c, sesion) {
  await uidActual();
  const { committed, snapshot } = await runTransaction(nodo(`privado/${c}/estado`), (actual) => {
    // La primera vez puede llegar null aunque haya algo: si es así, Firebase repite con lo de verdad.
    if (actual === null) return null;
    return JSON.stringify({ ...JSON.parse(actual), sesion });
  }, { applyLocally: false });
  const valor = snapshot.val();
  return committed && valor ? JSON.parse(valor) : null;
}

// La partida guardada, cada vez que cambia (para ver si otra pestaña lleva la sala).
export function escucharPrivado(c, cb, alFallar) {
  return escuchar(() => [['estado', nodo(`privado/${c}/estado`)]], (_, s) => {
    const valor = s.val();
    cb(valor ? JSON.parse(valor) : null);
  }, alFallar);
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

// Lo saca de la sala y le quita el mando, si lo tenía.
export async function expulsar(c, uid) {
  await uidActual();
  await Promise.all([remove(enSala(c, `jugadores/${uid}`)), remove(enSala(c, `meta/mandos/${uid}`))]);
}

export async function ponerEstado(c, estado) {
  await escribir(enSala(c, 'meta/estado'), estado);
}
