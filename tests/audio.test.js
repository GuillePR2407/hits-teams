import { test, expect, vi } from 'vitest';
import { intentarReproducir } from '../src/ui/audio.js';

const fallo = name => ({ play: () => Promise.reject(Object.assign(new Error(), { name })) });

test('intentarReproducir devuelve true si suena', async () => {
  const bloqueo = vi.fn(), error = vi.fn();
  expect(await intentarReproducir({ play: () => Promise.resolve() }, bloqueo, error)).toBe(true);
  expect(bloqueo).not.toHaveBeenCalled(); expect(error).not.toHaveBeenCalled();
});

test('intentarReproducir avisa si el navegador bloquea', async () => {
  const bloqueo = vi.fn(), error = vi.fn();
  const audio = { play: () => Promise.reject(Object.assign(new Error(), { name: 'NotAllowedError' })) };
  expect(await intentarReproducir(audio, bloqueo, error)).toBe(false);
  expect(bloqueo).toHaveBeenCalledOnce(); expect(error).not.toHaveBeenCalled();
});

test('intentarReproducir ignora AbortError y llama a alError en otros fallos', async () => {
  const bloqueo = vi.fn(), error = vi.fn();
  expect(await intentarReproducir(fallo('AbortError'), bloqueo, error)).toBe(false);
  expect(bloqueo).not.toHaveBeenCalled(); expect(error).not.toHaveBeenCalled();
  expect(await intentarReproducir(fallo('NetworkError'), bloqueo, error)).toBe(false);
  expect(error).toHaveBeenCalledOnce(); expect(bloqueo).not.toHaveBeenCalled();
});
