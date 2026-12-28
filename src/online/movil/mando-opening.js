// Panel del mando en Adivina el opening: lo que va en el cuerpo de htmlPanelMando (mando.js). Sin equipos:
// para empezar basta con un jugador en la sala.
import { jugadoresDesdeSala } from '../sala.js';

const desactivado = (si) => (si ? 'disabled' : '');

// p: el publico (o null); sala: la de escucharSala.
export function htmlCuerpoMandoOpening(p, sala, { enviando = false } = {}) {
  if (p) return ''; // con la partida empezada, de momento nada
  if ((sala.meta?.estado ?? 'espera') !== 'espera') return '<p class="nota">Preparando la partida…</p>';
  const listo = jugadoresDesdeSala(sala.jugadores).length > 0;
  return `<div class="botones-mando">
      <md-filled-button data-a="m-empezar" ${desactivado(!listo || enviando)}>Empezar la partida</md-filled-button>
    </div>
    ${listo ? '' : '<p class="nota">Hace falta al menos un jugador en la sala.</p>'}`;
}
