// Móvil, juego del año: qué puede hacer este móvil con lo publicado, y el candado que evita enviar dos
// veces la misma jugada. Lógica pura, sin Firebase ni pantalla.
import * as R from '../../juego-anio/reglas.js';
import { ocupanteHueco, puedenRetar } from '../../ui/anio.js';

// Lo que se espera a que el anfitrión conteste antes de dejar volver a intentarlo.
export const ESPERA_MS = 8000;

// p: el publico de la sala (o null); equipoId: el equipo del jugador en la sala (o null).
// Devuelve { vista, mio, conEquipo, rechazado, saltar, comprar, huecos }:
// - vista: 'cargando' | 'colocar' | 'retar' | 'esperar' | 'revelada' | 'final'
// - mio: índice de mi equipo en p.equipos (su color, R11), buscado por id; -1 si no juega.
// - conEquipo: si el jugador tiene equipo en la sala, aunque aún no juegue; rechazado: si ese no cabe.
// - huecos: los huecos que puedo elegir ahora (en colocar, todos; en retar, los libres).
export function queHago(p, equipoId) {
  const mio = p && equipoId ? p.equipos.findIndex((e) => e.id === equipoId) : -1;
  const rechazado = mio < 0 && !!equipoId && !!p?.rechazados?.includes(equipoId);
  const que = { vista: 'esperar', mio, conEquipo: !!equipoId, rechazado, saltar: false, comprar: false, huecos: [] };
  if (!p) return { ...que, vista: 'cargando' };
  if (p.fase === 'final' || p.fase === 'revelada') return { ...que, vista: p.fase };
  if (mio < 0) return que;
  const todos = Array.from({ length: R.activo(p).linea.length + 1 }, (_, i) => i);
  if (p.fase === 'colocar' && mio === p.turno) {
    const { fichas } = p.equipos[mio];
    return { ...que, vista: 'colocar', saltar: fichas >= 1, comprar: fichas >= R.PRECIO_CARTA, huecos: todos };
  }
  if (p.fase === 'retos' && puedenRetar(p).includes(mio)) {
    return { ...que, vista: 'retar', huecos: todos.filter((i) => !ocupanteHueco(p, i)) };
  }
  return que;
}

// Los datos de una jugada: el hueco (confirmar, retar) o la carta que suena (saltar, R12: si ya no es esa,
// el anfitrión no cobra otra ficha). Con el mando jugando por otro equipo, además comoEquipo. carta: la que
// se veía al pintar el botón, si no es la de p (la pantalla, que repinta antes del segundo toque).
export function datosJugada(tipo, p, { pos = null, jugandoPor = null, carta = p?.carta?.id } = {}) {
  const datos = tipo === 'saltar' ? { carta } : tipo === 'confirmar' || tipo === 'retar' ? { pos } : {};
  return jugandoPor ? { ...datos, comoEquipo: jugandoPor } : datos;
}

// Tras enviar algo, cerrar(publico que se veía). Se abre al llegar un publico distinto (otro objeto: la
// sala lo vuelve a leer en cada cambio) o, si no llega nada en ESPERA_MS, solo, y entonces avisa.
export function crearCandado({ espera = ESPERA_MS, alCaducar = () => {} } = {}) {
  let visto = null;
  let cerrado = false;
  let reloj = null;
  const abrir = () => {
    cerrado = false;
    visto = null;
    clearTimeout(reloj);
  };
  return {
    cerrado: () => cerrado,
    cerrar(publico) {
      abrir();
      cerrado = true;
      visto = publico;
      reloj = setTimeout(() => {
        abrir();
        alCaducar();
      }, espera);
    },
    // Devuelve si lo ha abierto.
    llega(publico) {
      if (!cerrado || publico === visto) return false;
      abrir();
      return true;
    },
    abrir,
    soltar: abrir,
  };
}
