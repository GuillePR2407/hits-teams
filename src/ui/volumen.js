// El volumen de la música en la pantalla de sala: cuánto está puesto (se guarda en este navegador, nunca en
// Firebase) y la barra que lo cambia.
export const CLAVE_VOLUMEN = 'hits:volumen';
export const VOLUMEN_POR_DEFECTO = 80;

// Un entero de 0 a 100; si no es un número, VOLUMEN_POR_DEFECTO.
function recortar(valor) {
  const n = Number.parseFloat(valor);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : VOLUMEN_POR_DEFECTO;
}

// Con el almacenamiento bloqueado, con solo leer localStorage ya salta el error.
function almacenLocal() {
  try { return globalThis.localStorage; } catch { return undefined; }
}

export function leerVolumen(almacen = almacenLocal()) {
  try {
    return recortar(almacen?.getItem(CLAVE_VOLUMEN));
  } catch {
    return VOLUMEN_POR_DEFECTO;
  }
}

export function guardarVolumen(valor, almacen = almacenLocal()) {
  const volumen = recortar(valor);
  try {
    almacen?.setItem(CLAVE_VOLUMEN, String(volumen));
  } catch {
    // Lleno o bloqueado: vale igual, solo que no se recordará.
  }
  return volumen;
}

export function aplicarVolumen(audio, valor) {
  audio.volume = recortar(valor) / 100;
}

export const htmlVolumen = (valor) => `<div class="volumen">
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 7.97v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>
  <md-slider min="0" max="100" value="${valor}" aria-label="Volumen" labeled data-volumen></md-slider>
</div>`;
