import { test, expect, vi, beforeEach, afterEach } from 'vitest';

const almacen = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

// BroadcastChannel falso: entrega solo por onmessage, a los otros canales con el mismo nombre.
function bus() {
  const canales = new Set();
  return class {
    constructor(n) { this.n = n; this.onmessage = null; canales.add(this); }
    postMessage(d) { for (const c of canales) if (c !== this && c.n === this.n) queueMicrotask(() => c.onmessage?.({ data: d })); }
    close() { canales.delete(this); }
  };
}

// Firebase falso: apunta las llamadas sin conectar con nada.
function espiarFirebase() {
  const auth = { authStateReady: async () => {}, currentUser: { uid: 'u' } };
  const llamadas = {
    initializeApp: vi.fn(() => ({})),
    getAuth: vi.fn(() => auth),
    initializeAuth: vi.fn(() => auth),
    connectAuthEmulator: vi.fn(),
    signInAnonymously: vi.fn(async () => ({ user: { uid: 'u' } })),
    signOut: vi.fn(),
    setPersistence: vi.fn(),
    getDatabase: vi.fn(() => ({})),
    connectDatabaseEmulator: vi.fn(),
  };
  vi.doMock('firebase/app', () => ({ initializeApp: llamadas.initializeApp }));
  vi.doMock('firebase/auth', () => ({
    getAuth: llamadas.getAuth,
    initializeAuth: llamadas.initializeAuth,
    connectAuthEmulator: llamadas.connectAuthEmulator,
    signInAnonymously: llamadas.signInAnonymously,
    signOut: llamadas.signOut,
    setPersistence: llamadas.setPersistence,
    browserSessionPersistence: 'sesion',
  }));
  vi.doMock('firebase/database', () => ({
    getDatabase: llamadas.getDatabase,
    connectDatabaseEmulator: llamadas.connectDatabaseEmulator,
  }));
  return llamadas;
}

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('sessionStorage', almacen());
  vi.stubGlobal('location', { hash: '#/sala/ABCD', reload: vi.fn() });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.doUnmock('firebase/app');
  vi.doUnmock('firebase/auth');
  vi.doUnmock('firebase/database');
});

test('salaDePestana: solo en la sala marcada; en otra ruta se borra la marca', async () => {
  const f = await import('../src/online/firebase.js');
  expect(f.salaDePestana()).toBe(null);
  f.jugarEnEstaPestana('ABCD');
  expect(location.reload).toHaveBeenCalledOnce();
  expect(f.salaDePestana()).toBe('ABCD');
  location.hash = '#/';
  expect(f.salaDePestana()).toBe(null);
  expect(sessionStorage.getItem(f.CLAVE_PESTANA)).toBe(null);
  expect(f.dejarPestana()).toBe(false);
});

test('dejarPestana borra la marca y dice si la había', async () => {
  const f = await import('../src/online/firebase.js');
  f.jugarEnEstaPestana('ABCD');
  expect(f.dejarPestana()).toBe(true);
  expect(f.salaDePestana()).toBe(null);
});

test('sin sessionStorage (Node), no hay pestaña de jugador', async () => {
  vi.stubGlobal('sessionStorage', undefined);
  expect((await import('../src/online/firebase.js')).salaDePestana()).toBe(null);
});

test('sin location (Node), no hay pestaña de jugador aunque haya marca', async () => {
  sessionStorage.setItem('hits-teams:jugador-de-sala', 'ABCD');
  vi.stubGlobal('location', undefined);
  expect((await import('../src/online/firebase.js')).salaDePestana()).toBe(null);
});

test('la pestaña de jugador usa su propia app con sesión y no toca la identidad de la pantalla', async () => {
  const llamadas = espiarFirebase();
  sessionStorage.setItem('hits-teams:jugador-de-sala', 'ABCD');
  (await import('../src/online/firebase.js')).iniciarFirebase();
  expect(llamadas.initializeApp.mock.calls[0][1]).toBe('pestana');
  expect(llamadas.initializeAuth).toHaveBeenCalledWith(expect.anything(), { persistence: 'sesion' });
  expect(llamadas.getAuth).not.toHaveBeenCalled();
  expect(llamadas.signOut).not.toHaveBeenCalled();
  expect(llamadas.setPersistence).not.toHaveBeenCalled();
  expect(llamadas.connectDatabaseEmulator).toHaveBeenCalledOnce(); // modo test: los mismos emuladores
  expect(llamadas.connectAuthEmulator).toHaveBeenCalledOnce();
});

test('sin marca, la app por defecto como hoy', async () => {
  const llamadas = espiarFirebase();
  (await import('../src/online/firebase.js')).iniciarFirebase();
  expect(llamadas.initializeApp.mock.calls[0]).toHaveLength(1);
  expect(llamadas.getAuth).toHaveBeenCalledOnce();
  expect(llamadas.initializeAuth).not.toHaveBeenCalled();
});

test('hayOtraPantalla: sí con una pantalla anunciada, no sin ella ni sin BroadcastChannel; ceder llega a la otra', async () => {
  const { anunciarPantalla, hayOtraPantalla, pedirPantalla } = await import('../src/online/pestanas.js');
  const Canal = bus();
  expect(await hayOtraPantalla('ABCD', { Canal, esperaMs: 20 })).toBe(false);
  const alCeder = vi.fn();
  const soltar = anunciarPantalla('ABCD', { alCeder, Canal });
  expect(await hayOtraPantalla('ABCD', { Canal, esperaMs: 20 })).toBe(true);
  expect(await hayOtraPantalla('ZZZZ', { Canal, esperaMs: 20 })).toBe(false);
  pedirPantalla('ABCD', { Canal });
  await Promise.resolve();
  expect(alCeder).toHaveBeenCalledOnce();
  soltar();
  expect(await hayOtraPantalla('ABCD', { Canal, esperaMs: 20 })).toBe(false);
  vi.stubGlobal('BroadcastChannel', undefined);
  expect(await hayOtraPantalla('ABCD')).toBe(false);
  expect(() => pedirPantalla('ABCD')).not.toThrow();
  expect(anunciarPantalla('ABCD')).toBeTypeOf('function');
});

test('pestanas.js cierra todos los canales que abre', async () => {
  const { anunciarPantalla, hayOtraPantalla, pedirPantalla } = await import('../src/online/pestanas.js');
  const Base = bus();
  const abiertos = new Set();
  class Canal extends Base {
    constructor(n) { super(n); abiertos.add(this); }
    close() { super.close(); abiertos.delete(this); }
  }
  const soltar = anunciarPantalla('ABCD', { Canal });
  await hayOtraPantalla('ABCD', { Canal, esperaMs: 20 });
  pedirPantalla('ABCD', { Canal });
  expect(abiertos.size).toBe(1); // solo el del anuncio
  soltar();
  expect(abiertos.size).toBe(0);
});

test('htmlOtraPestana: usar, jugar e inicio', async () => {
  const h = (await import('../src/online/pestanas.js')).htmlOtraPestana();
  expect([...h.matchAll(/data-a="(\w+)"/g)].map((m) => m[1])).toEqual(['usar', 'jugar', 'inicio']);
  expect(h).toContain('Jugar en esta pestaña');
  expect(h).toContain('Para jugar desde este ordenador, entra como un jugador más.');
});
