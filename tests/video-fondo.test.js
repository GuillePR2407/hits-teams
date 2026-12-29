import { expect, test } from 'vitest';
import { ajustarVideo, crearVideoFondo, videoQueToca } from '../src/online/pantalla/video-fondo.js';

class Falso extends EventTarget {
  currentTime = 0; src = ''; cargas = 0; clases = new Set();
  classList = { add: (c) => this.clases.add(c), remove: (c) => this.clases.delete(c), contains: (c) => this.clases.has(c) };
  removeAttribute(n) { if (n === 'src') this.src = ''; } load() { this.cargas++; } play() { return Promise.resolve(); } pause() {}
}
const montar = () => { const v = new Falso(); const audio = new Falso(); return { v, audio, f: crearVideoFondo({ append() {} }, audio, { crear: () => v }) }; };
const enviar = (el, tipo) => el.dispatchEvent(new Event(tipo));
const visible = (v) => v.classList.contains('visible');
test('videoQueToca: solo en revelada', () => {
  const g = (fase) => ({ fase, actual: { id: 1, video: 'v.webm' } });
  expect(['sonando', 'pulsado', 'respondiendo', 'final'].map((f) => videoQueToca(g(f)))).toEqual([null, null, null, null]);
  expect(videoQueToca(g('revelada'))).toBe('v.webm'); expect(videoQueToca({ fase: 'revelada', actual: { id: 1 } })).toBe(null);
});
test('ajustarVideo corrige solo pasado el margen', () => {
  const v = { currentTime: 10.2 }; expect(ajustarVideo(v, { currentTime: 10 })).toBe(false);
  v.currentTime = 10.4; expect(ajustarVideo(v, { currentTime: 10 })).toBe(true); expect(v.currentTime).toBe(10);
});
test('mostrar(null) sin haber mostrado nada no carga nada', () => {
  const { v, f } = montar(); f.mostrar(null); expect(v.src).toBe(''); expect(v.cargas).toBe(0);
});
test('se ve al empezar a reproducirse, en el punto del audio; el mismo src no recarga', () => {
  const { v, audio, f } = montar(); audio.currentTime = 42; f.mostrar('v.webm');
  expect(v.src).toBe('v.webm'); enviar(v, 'loadedmetadata'); expect(v.currentTime).toBe(42);
  expect(visible(v)).toBe(false); enviar(v, 'playing'); expect(visible(v)).toBe(true);
  f.mostrar('v.webm'); expect(v.cargas).toBe(0);
});
test('si falla, no se ve y se corta la descarga', () => {
  const { v, f } = montar(); f.mostrar('v.webm'); enviar(v, 'error');
  expect(visible(v)).toBe(false); expect(v.src).toBe(''); expect(v.cargas).toBe(1);
});
test('siguiente canción mientras carga: se corta la descarga y nunca llega a verse', () => {
  const { v, f } = montar(); f.mostrar('v.webm'); f.mostrar(null); enviar(v, 'playing');
  expect(visible(v)).toBe(false); expect(v.src).toBe(''); expect(v.cargas).toBe(1);
});
test('mientras se ve, se resincroniza con el audio', () => {
  const { v, audio, f } = montar(); f.mostrar('v.webm'); enviar(v, 'loadedmetadata'); enviar(v, 'playing');
  audio.currentTime = 50; v.currentTime = 49; enviar(audio, 'timeupdate'); expect(v.currentTime).toBe(50);
});
