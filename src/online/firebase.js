import { initializeApp } from 'firebase/app';
import {
  browserSessionPersistence, connectAuthEmulator, getAuth, initializeAuth, signInAnonymously,
} from 'firebase/auth';
import { connectDatabaseEmulator, getDatabase } from 'firebase/database';
import { parseRuta } from '../router.js';
import { firebaseConfig } from './config.js';

// Proyecto ficticio de los emuladores (ver firebase.json).
const CONFIG_EMULADOR = {
  apiKey: 'demo-api-key',
  projectId: 'demo-hits-teams',
  databaseURL: 'https://demo-hits-teams-default-rtdb.firebaseio.com',
};

// «Jugar en esta pestaña»: la pestaña marcada entra en su sala con una identidad propia, que dura lo que
// la pestaña (sessionStorage), sin tocar la de la pantalla, que comparten las demás pestañas.
export const CLAVE_PESTANA = 'hits-teams:jugador-de-sala';

const almacen = () => (typeof sessionStorage === 'undefined' ? null : sessionStorage);

// El código de la sala de esta pestaña de jugador, si la ruta sigue siendo esa sala; si no, se olvida.
export function salaDePestana() {
  const s = almacen();
  const marca = s?.getItem(CLAVE_PESTANA) ?? null;
  if (!marca || typeof location === 'undefined') return null; // en Node no hay location
  if (parseRuta(location.hash).codigo === marca) return marca;
  s.removeItem(CLAVE_PESTANA);
  return null;
}

export function jugarEnEstaPestana(c) {
  almacen()?.setItem(CLAVE_PESTANA, c);
  location.reload();
}

// Borra la marca; true si la había (y hay que recargar para volver a la identidad compartida).
export function dejarPestana() {
  const s = almacen();
  if (!s?.getItem(CLAVE_PESTANA)) return false;
  s.removeItem(CLAVE_PESTANA);
  return true;
}

let instancia = null;
let sesion = null;

export function iniciarFirebase() {
  if (instancia) return instancia;
  // 'test' son las pruebas; 'emulador', `npm run dev:emulador` para probar las pantallas sin proyecto real.
  const emulador = import.meta.env.MODE === 'test' || import.meta.env.MODE === 'emulador';
  const config = emulador ? CONFIG_EMULADOR : firebaseConfig;
  let app;
  let auth;
  if (salaDePestana()) {
    // Una app aparte, con la sesión solo en esta pestaña: la app por defecto (la pantalla) ni se toca.
    app = initializeApp(config, 'pestana');
    auth = initializeAuth(app, { persistence: browserSessionPersistence });
  } else {
    app = initializeApp(config);
    auth = getAuth(app); // en el navegador la persistencia por defecto ya es local
  }
  const db = getDatabase(app);
  if (emulador) {
    connectDatabaseEmulator(db, '127.0.0.1', 9000);
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  }
  instancia = { db, auth };
  return instancia;
}

async function entrar() {
  const { auth } = iniciarFirebase();
  await auth.authStateReady(); // espera a recuperar la sesión guardada
  const usuario = auth.currentUser ?? (await signInAnonymously(auth)).user;
  return usuario.uid;
}

export function uidActual() {
  sesion ??= entrar().catch((error) => {
    sesion = null; // para poder reintentar
    throw error;
  });
  return sesion;
}
