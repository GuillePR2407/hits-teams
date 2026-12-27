import { test, expect, vi } from 'vitest';
import { enviarConEnter, enfocar } from '../src/ui/html.js';

// Contenedor falso: guarda el manejador de keydown para dispararlo a mano.
function montar() {
  const form = { requestSubmit: vi.fn() };
  const contenedor = { addEventListener: (tipo, f) => { contenedor[tipo] = f; } };
  enviarConEnter(contenedor);
  const tecla = (key, extra = {}) => {
    const ev = {
      key, isComposing: false, preventDefault: vi.fn(),
      target: { localName: 'md-outlined-text-field', closest: s => (s === 'form' ? form : null) },
      ...extra,
    };
    contenedor.keydown(ev);
    return ev;
  };
  return { form, tecla };
}

test('Enter en un md-outlined-text-field envía su formulario', () => {
  const { form, tecla } = montar();
  const ev = tecla('Enter');
  expect(form.requestSubmit).toHaveBeenCalledTimes(1);
  expect(ev.preventDefault).toHaveBeenCalled();
});

test('otras teclas, composición IME o campo fuera de formulario no envían', () => {
  const { form, tecla } = montar();
  tecla('a');
  tecla('Enter', { isComposing: true });
  tecla('Enter', { target: { localName: 'md-outlined-text-field', closest: () => null } });
  expect(form.requestSubmit).not.toHaveBeenCalled();
});

test('Enter en otro elemento (un botón) no envía: el botón ya hace lo suyo', () => {
  const { form, tecla } = montar();
  tecla('Enter', { target: { localName: 'md-filled-button', closest: () => form } });
  expect(form.requestSubmit).not.toHaveBeenCalled();
});

test('enfocar espera a que el componente Material termine de pintarse', async () => {
  const orden = [];
  let listo;
  const el = { updateComplete: new Promise(r => { listo = r; }), focus: o => orden.push(['focus', o]) };
  const p = enfocar(el);
  await Promise.resolve();
  expect(orden).toEqual([]);
  listo(true);
  await p;
  expect(orden).toEqual([['focus', { preventScroll: true }]]);
});

test('enfocar funciona con botones nativos (sin updateComplete) y con null', async () => {
  const el = { focus: vi.fn() };
  await enfocar(el);
  expect(el.focus).toHaveBeenCalledWith({ preventScroll: true });
  await expect(enfocar(null)).resolves.toBeUndefined();
});
