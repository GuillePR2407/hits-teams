import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import { connectDatabaseEmulator, getDatabase } from 'firebase/database';
import { firebaseConfig } from './config.js';

// Proyecto ficticio de los emuladores (ver firebase.json).
const CONFIG_EMULADOR = {
  apiKey: 'demo-api-key',
  projectId: 'demo-hits-teams',
  databaseURL: 'https://demo-hits-teams-default-rtdb.firebaseio.com',
};

let instancia = null;
let sesion = null;

export function iniciarFirebase() {
  if (instancia) return instancia;
  // 'test' son las pruebas; 'emulador', `npm run dev:emulador` para probar las pantallas sin proyecto real.
  const emulador = import.meta.env.MODE === 'test' || import.meta.env.MODE === 'emulador';
  const app = initializeApp(emulador ? CONFIG_EMULADOR : firebaseConfig);
  const db = getDatabase(app);
  const auth = getAuth(app); // en el navegador la persistencia por defecto ya es local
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
