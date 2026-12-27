const ENTIDADES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

// Escapa texto para meterlo en HTML o en un atributo.
export const esc = s => String(s).replace(/[&<>"']/g, c => ENTIDADES[c]);

// Solo deja pasar enlaces https (escapados); cualquier otra cosa da ''.
export const url = s => /^https:\/\//.test(s || '') ? esc(s) : '';

// Añade al contenedor un aviso flotante (snackbar) y devuelve la función que lo muestra 4 s.
export function crearAviso(contenedor) {
  const aviso = document.createElement('div');
  aviso.className = 'aviso';
  aviso.setAttribute('role', 'status');
  aviso.setAttribute('aria-live', 'polite');
  contenedor.append(aviso);
  let t;
  return texto => {
    aviso.textContent = texto;
    aviso.classList.add('visible');
    clearTimeout(t);
    t = setTimeout(() => aviso.classList.remove('visible'), 4000);
  };
}

// md-outlined-text-field guarda su <input> en el shadow DOM y Enter ya no envía el formulario de fuera.
// Se escucha en un contenedor estable (las vistas repintan el formulario con innerHTML).
export function enviarConEnter(contenedor) {
  contenedor.addEventListener('keydown', ev => {
    if (ev.key !== 'Enter' || ev.isComposing || ev.target?.localName !== 'md-outlined-text-field') return;
    const form = ev.target.closest('form');
    if (!form) return;
    ev.preventDefault();
    form.requestSubmit();
  });
}

// Devuelve el foco tras repintar. Los componentes Material (Lit) pintan su botón interno
// de forma asíncrona: hasta updateComplete, focus() no hace nada. Los nativos no lo tienen.
export async function enfocar(el) {
  if (!el) return;
  await el.updateComplete;
  el.focus({ preventScroll: true });
}
