// El bucle del anfitrión con cualquier juego: participantes, reloj y hora de cada acción.
import { describe, expect, test, vi } from 'vitest';
import { arrancarAnfitrion } from '../src/online/anfitrion.js';
import { juegoAnio } from '../src/online/juegos/anio.js';
import { crearPartida } from '../src/online/partida-anio.js';
import { CANCIONES } from '../src/juego-anio/canciones.js';
import { C, esperar, repoFalso, salaBase } from './apoyo/repo-falso.js';

const LISTA = { ok: true };
const conAudio = (lista) => lista.map((c) => ({ ...c, audio: `a${c.id}` }));

function relojFalso() {
  const r = { t: 0, fns: [], soltados: 0,
    ahora: () => r.t,
    cada: (ms, fn) => { r.ms = ms; r.fns.push(fn); return () => { r.soltados++; r.fns = r.fns.filter((f) => f !== fn); }; },
    avanzar(ms) { r.t += ms; r.fns.forEach((f) => f()); } };
  return r;
}

// Una partida guardada por otra pestaña (o por esta antes de recargar), y su sala.
const guardada = (cambios = {}) => Object.assign(
  crearPartida([{ id: 'ea', nombre: 'Azules' }, { id: 'eb', nombre: 'Rojos' }], { meta: 5 }, conAudio(CANCIONES)),
  { rechazados: [], sesion: 'antes-de-recargar' }, cambios,
);
const salaEn = (estado) => Object.assign(salaBase(), { meta: { ...salaBase().meta, estado } });

// Las transacciones sobre privado se quedan en cola hasta soltar(), y entonces se resuelven en orden,
// como en Firebase con una red lenta.
function retrasarGuardados(repo) {
  const original = repo.guardarPrivadoSi;
  const cola = [];
  repo.guardarPrivadoSi = (...args) => new Promise((ok, mal) => cola.push(() => original(...args).then(ok, mal)));
  return {
    cola,
    async soltar() {
      while (cola.length) await cola.shift()();
    },
  };
}

async function arrancar(anio = juegoAnio, { repo = repoFalso(), reloj = relojFalso(), reintentarMs } = {}) {
  const o = {
    cargar: vi.fn(async (lista) => conAudio(lista)),
    alCambiar: vi.fn(),
    alFallar: vi.fn(),
    juegos: { anio },
    reloj,
    ...(reintentarMs != null && { reintentarMs }),
  };
  const anfitrion = await arrancarAnfitrion(C, repo, o);
  return { repo, reloj, anfitrion, ...o };
}

async function empezada(anio) {
  const x = await arrancar(anio);
  expect(await x.anfitrion.empezar()).toEqual(LISTA);
  await esperar();
  return x;
}

describe('reloj', () => {
  const conReloj = () => ({
    ...juegoAnio,
    alPasarTiempo: vi.fn((g, ahora) => (ahora >= 500 && !g.pasado ? (g.pasado = true) : false)),
  });

  test('el reloj llama a alPasarTiempo del juego y guarda si cambia', async () => {
    const anio = conReloj();
    const { repo, reloj, alCambiar } = await empezada(anio);
    expect(reloj.ms).toBe(100);
    const guardados = repo.privados.length;
    const publicados = repo.publicados.length;

    reloj.avanzar(100);
    await esperar();
    expect(anio.alPasarTiempo).toHaveBeenCalled();
    expect(repo.privados).toHaveLength(guardados);

    alCambiar.mockClear();
    reloj.avanzar(400);
    await esperar();
    expect(anio.alPasarTiempo).toHaveBeenLastCalledWith(expect.any(Object), 500);
    expect(repo.privados).toHaveLength(guardados + 1);
    expect(repo.privados.at(-1).pasado).toBe(true);
    expect(repo.publicados.length).toBeGreaterThan(publicados);
    expect(alCambiar).toHaveBeenCalled();

    reloj.avanzar(100);
    await esperar();
    expect(repo.privados).toHaveLength(guardados + 1);
  });

  test('sin partida el reloj no hace nada', async () => {
    const anio = conReloj();
    const { repo, reloj } = await arrancar(anio);
    reloj.avanzar(1000);
    await esperar();
    expect(anio.alPasarTiempo).not.toHaveBeenCalled();
    expect(repo.privados).toEqual([]);
  });

  test('al ceder la partida a otra pestaña el reloj se suelta', async () => {
    const repo = repoFalso({ estado: guardada(), sala: salaEn('jugando') });
    const anioA = conReloj();
    const a = await arrancar(anioA, { repo });
    await esperar();
    await arrancar(conReloj(), { repo }); // b se la queda
    await esperar();
    expect(a.reloj.soltados).toBe(1);
    anioA.alPasarTiempo.mockClear();
    a.reloj.avanzar(1000);
    expect(anioA.alPasarTiempo).not.toHaveBeenCalled();
  });

  test('mientras se reclama la partida guardada el reloj no hace nada', async () => {
    const repo = repoFalso({ estado: guardada(), sala: salaEn('jugando') });
    let reclamada;
    const reclamar = repo.reclamarPrivado;
    repo.reclamarPrivado = (...args) => new Promise((ok) => { reclamada = () => reclamar(...args).then(ok); });
    const anio = conReloj();
    const reloj = relojFalso();
    const arrancando = arrancar(anio, { repo, reloj });
    await vi.waitFor(() => expect(reclamada).toBeDefined());
    reloj.avanzar(1000);
    expect(anio.alPasarTiempo).not.toHaveBeenCalled();
    await reclamada();
    await arrancando;
    reloj.avanzar(100);
    expect(anio.alPasarTiempo).toHaveBeenCalledWith(expect.any(Object), 1100);
  });

  test('con la partida terminada el reloj no guarda: una revancha en vuelo no se pisa con la vieja', async () => {
    const repo = repoFalso({ estado: guardada({ fase: 'final' }), sala: salaEn('final') });
    const anio = { ...juegoAnio, alPasarTiempo: vi.fn((g) => { g.tics = (g.tics ?? 0) + 1; return true; }) };
    const { anfitrion, reloj } = await arrancar(anio, { repo });
    await esperar();
    const lenta = retrasarGuardados(repo);
    const revancha = anfitrion.revancha();
    await vi.waitFor(() => expect(lenta.cola).toHaveLength(1)); // la nueva, aún sin confirmar
    reloj.avanzar(100);
    await lenta.soltar();
    expect(await revancha).toEqual(LISTA);
    await esperar();
    await lenta.soltar();
    expect(repo.privados.at(-1).fase).not.toBe('final');
    expect(repo.ultimoPublico().fase).not.toBe('final');
    expect(anio.alPasarTiempo.mock.calls.every(([g]) => g.fase !== 'final')).toBe(true);
  });

  test('un fallo del reloj se avisa una vez por error, no en cada vuelta', async () => {
    const anio = { ...juegoAnio, alPasarTiempo: vi.fn(() => { throw new Error('roto'); }) };
    const { reloj, alFallar } = await empezada(anio);
    const deReloj = () => alFallar.mock.calls.filter(([, que]) => que === 'reloj');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    reloj.avanzar(100);
    reloj.avanzar(100);
    reloj.avanzar(100);
    expect(deReloj()).toHaveLength(1);
    anio.alPasarTiempo.mockImplementation(() => { throw new Error('otro'); });
    reloj.avanzar(100);
    reloj.avanzar(100);
    expect(deReloj()).toHaveLength(2);
    console.error.mockRestore();
  });

  test('parar suelta el reloj', async () => {
    const { reloj, anfitrion } = await arrancar(conReloj());
    anfitrion.parar();
    expect(reloj.soltados).toBe(1);
    expect(reloj.fns).toEqual([]);
  });
});

describe('acciones', () => {
  test('aplicar pasa la hora de la acción y el ahora del reloj', async () => {
    const procesar = vi.fn(() => ({ ok: false }));
    const { repo, reloj } = await empezada({ ...juegoAnio, procesar });
    reloj.t = 777;
    await repo.enviar(['u1', 'confirmar', { pos: 0 }, 1234]);
    expect(procesar).toHaveBeenCalledWith(
      expect.any(Object),
      { uid: 'u1', tipo: 'confirmar', datos: { pos: 0 }, hora: 1234 },
      expect.objectContaining({ esMando: false, ahora: 777 }),
    );
  });
});

describe('participantes', () => {
  test('quitarSalidos recibe los ids de los participantes y su cambio se guarda', async () => {
    const sin = await empezada();
    const quitarSalidos = vi.fn().mockReturnValueOnce(true).mockReturnValue(false);
    const con = await empezada({ ...juegoAnio, quitarSalidos });
    expect(quitarSalidos).toHaveBeenCalledWith(expect.any(Object), ['ea', 'eb']);
    expect(con.repo.privados).toHaveLength(sin.repo.privados.length + 1);
  });

  test('participantes del juego, no equipos', async () => {
    const crear = vi.fn(async () => ({ error: 'x' }));
    const { anfitrion } = await arrancar({ ...juegoAnio, participantes: () => [{ id: 'x', nombre: 'X' }], crear });
    expect(await anfitrion.empezar()).toEqual({ ok: false, motivo: 'x' });
    expect(crear.mock.calls[0][0]()).toEqual([{ id: 'x', nombre: 'X' }]);
  });
});

describe('reintentar tras un corte', () => {
  // Un mando acaba la partida con una acción; su guardado se corta ('disconnect') y queda para reintentar.
  const acabable = { ...juegoAnio, procesar: (g, { tipo }) => (tipo === 'acabar' ? ((g.fase = 'final'), { ok: true }) : { ok: false }) };
  const esperarMs = (ms) => new Promise((ok) => setTimeout(ok, ms));
  async function cortada() {
    const repo = repoFalso({ estado: guardada(), sala: salaEn('jugando') });
    const x = await arrancar(acabable, { repo, reintentarMs: 20 });
    await esperar();
    const lenta = retrasarGuardados(repo);
    const enCola = repo.guardarPrivadoSi;
    let cortes = 1;
    repo.guardarPrivadoSi = (...args) => (cortes-- > 0 ? Promise.reject(new Error('disconnect')) : enCola(...args));
    await repo.enviar(['m1', 'acabar']);
    await vi.waitFor(() => expect(x.alFallar).toHaveBeenCalledWith(expect.any(Error), 'conexion'));
    return { ...x, lenta };
  }

  test('con una revancha en vuelo, el reintento no guarda la partida vieja detrás de la nueva', async () => {
    const { repo, anfitrion, lenta } = await cortada();
    const revancha = anfitrion.revancha();
    await vi.waitFor(() => expect(lenta.cola).toHaveLength(1)); // la nueva, aún sin confirmar
    await esperarMs(50); // el reintento salta mientras tanto
    expect(lenta.cola).toHaveLength(1);
    await lenta.soltar();
    expect(await revancha).toEqual(LISTA);
    await esperarMs(50); // el reintento, ya con la nueva
    await lenta.soltar();
    expect(repo.privados.length).toBeGreaterThan(0);
    expect(repo.privados.every((g) => g.fase !== 'final')).toBe(true);
    expect(repo.privados.at(-1).fase).not.toBe('final');
    expect(repo.ultimoPublico().fase).not.toBe('final');
  });

  test('sin revancha, el reintento sí guarda la partida terminada', async () => {
    const { repo, lenta } = await cortada();
    await vi.waitFor(() => expect(lenta.cola).toHaveLength(1), { timeout: 500 });
    await lenta.soltar();
    expect(repo.privados.at(-1).fase).toBe('final');
  });
});
