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
