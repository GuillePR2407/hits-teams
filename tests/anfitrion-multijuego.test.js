// El bucle del anfitrión con cualquier juego: participantes, reloj y hora de cada acción.
import { describe, expect, test, vi } from 'vitest';
import { arrancarAnfitrion } from '../src/online/anfitrion.js';
import { juegoAnio } from '../src/online/juegos/anio.js';
import { C, esperar, repoFalso } from './apoyo/repo-falso.js';

const LISTA = { ok: true };
const conAudio = (lista) => lista.map((c) => ({ ...c, audio: `a${c.id}` }));

function relojFalso() {
  const r = { t: 0, fns: [], soltados: 0,
    ahora: () => r.t,
    cada: (ms, fn) => { r.ms = ms; r.fns.push(fn); return () => { r.soltados++; r.fns = r.fns.filter((f) => f !== fn); }; },
    avanzar(ms) { r.t += ms; r.fns.forEach((f) => f()); } };
  return r;
}

async function arrancar(anio = juegoAnio) {
  const repo = repoFalso();
  const reloj = relojFalso();
  const o = {
    cargar: vi.fn(async (lista) => conAudio(lista)),
    alCambiar: vi.fn(),
    alFallar: vi.fn(),
    juegos: { anio },
    reloj,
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
