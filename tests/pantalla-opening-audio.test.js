// Cuándo empieza a sonar el opening en la pantalla de sala: sin esperar a la duración desde el principio;
// con inicio al azar, al saberse la duración o, si no llega (iOS no carga sin un toque), a los 1500 ms.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ESPERA_DURACION_MS, montarOpeningPantalla, puntoDeInicio } from '../src/online/pantalla/opening.js';

// Lo justo del DOM para montar la pantalla en Node.
class Falso extends EventTarget {
  atributos = new Map(); clases = new Set(); currentTime = 0; duration = NaN; paused = true; ended = false;
  classList = { add: (c) => this.clases.add(c), remove: (c) => this.clases.delete(c), toggle() {}, contains: (c) => this.clases.has(c) };
  constructor(tipo) { super(); this.tipo = tipo; this.play = vi.fn(() => { this.paused = false; return Promise.resolve(); }); }
  get src() { return this.atributos.get('src') ?? ''; }
  set src(v) { this.atributos.set('src', String(v)); }
  getAttribute(n) { return this.atributos.get(n) ?? null; }
  setAttribute(n, v) { this.atributos.set(n, String(v)); }
  removeAttribute(n) { this.atributos.delete(n); }
  pause() { this.paused = true; }
  load() {}
  append(...hijos) { this.hijos = [...(this.hijos ?? []), ...hijos]; }
  replaceChildren(...hijos) { this.hijos = hijos; }
  insertAdjacentHTML() { this.lastElementChild = new Falso('div'); }
  querySelector(sel) { return sel === '[data-volumen]' ? new Falso('md-slider') : null; }
  querySelectorAll() { return []; }
  contains() { return false; }
}

let creados;
beforeEach(() => {
  vi.useFakeTimers();
  creados = [];
  vi.stubGlobal('localStorage', undefined); // sin él, Node avisa al leer el volumen
  vi.stubGlobal('document', { activeElement: null, createElement: (tipo) => { const el = new Falso(tipo); creados.push(el); return el; } });
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

const partida = (inicio) => ({
  fase: 'sonando', modo: 'hablada', numero: 1, total: 5, mazo: [],
  jugadores: [{ uid: 'u1', nombre: 'Ana', puntos: 0 }],
  actual: { id: 7, anime: 'A', cancion: 'C', artistas: ['X'], audio: 'https://a.animethemes.moe/7.ogg', inicio },
  reproduciendo: { pausado: false },
  ronda: { pendientes: ['cancion', 'anime'], respuestas: [], bloqueados: [] },
});
const montar = (g) => {
  creados = [];
  const p = montarOpeningPantalla(new Falso('div'), { g: () => g, accionLocal: vi.fn(), ahora: () => 0 });
  const audio = creados.find((el) => el.tipo === 'audio'); // el primero es el del reproductor; el segundo, la precarga
  p.pintar(g);
  return { p, audio };
};

test('desde el principio: suena al pintar, sin esperar a la duración', () => {
  const { p, audio } = montar(partida(0));
  expect(audio.play).toHaveBeenCalledTimes(1);
  p.desmontar();
});

test('una partida sin inicio (antigua) también suena al pintar', () => {
  const { p, audio } = montar(partida(undefined));
  expect(audio.play).toHaveBeenCalledTimes(1);
  p.desmontar();
});

test('al azar sin duración: no suena antes de 1500 ms; después, sí (iOS enseña la capa)', () => {
  const { p, audio } = montar(partida(0.4));
  expect(ESPERA_DURACION_MS).toBe(1500);
  vi.advanceTimersByTime(ESPERA_DURACION_MS - 1);
  expect(audio.play).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(audio.play).toHaveBeenCalledTimes(1);
  p.desmontar();
});

test('al azar con la duración: salta al punto sorteado y suena una vez', () => {
  const { p, audio } = montar(partida(0.4));
  audio.duration = 90;
  audio.dispatchEvent(new Event('loadedmetadata'));
  expect(audio.currentTime).toBe(puntoDeInicio(0.4, 90));
  vi.advanceTimersByTime(ESPERA_DURACION_MS * 2);
  expect(audio.play).toHaveBeenCalledTimes(1);
  p.desmontar();
});

test('al azar en pausa (han pulsado): la espera no lo pone a sonar; al seguir, sí', () => {
  const g = partida(0.4);
  const { p, audio } = montar(g);
  p.pintar({ ...g, fase: 'pulsado', reproduciendo: { pausado: true } });
  vi.advanceTimersByTime(ESPERA_DURACION_MS);
  expect(audio.play).not.toHaveBeenCalled();
  p.pintar({ ...g, reproduciendo: { pausado: false } });
  expect(audio.play).toHaveBeenCalledTimes(1);
  p.desmontar();
});

test('desmontada o cambiada la canción, la espera no suena', () => {
  const g = partida(0.4);
  const { p, audio } = montar(g);
  p.desmontar();
  vi.advanceTimersByTime(ESPERA_DURACION_MS);
  expect(audio.play).not.toHaveBeenCalled();

  const otra = montar(g);
  vi.advanceTimersByTime(ESPERA_DURACION_MS - 500);
  otra.p.pintar({ ...g, numero: 2, actual: { ...g.actual, id: 8, audio: 'https://a.animethemes.moe/8.ogg' } });
  vi.advanceTimersByTime(600); // la primera espera habría vencido aquí
  expect(otra.audio.play).not.toHaveBeenCalled();
  vi.advanceTimersByTime(ESPERA_DURACION_MS);
  expect(otra.audio.play).toHaveBeenCalledTimes(1);
  otra.p.desmontar();
});
