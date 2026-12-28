// Reglas del juego, sin nada de pantalla. Todas las funciones modifican `g` (la partida).
export const MAX_FICHAS = 5;
const FICHAS_INICIALES = 2;
export const PRECIO_CARTA = 3;

export function barajar(lista, azar = Math.random) {
  const a = lista.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Un hueco `pos` está antes de la carta `pos` de la línea.
export function encaja(linea, pos, year) {
  const antes = linea[pos - 1];
  const despues = linea[pos];
  return (!antes || antes.year <= year) && (!despues || despues.year >= year);
}

export function insertar(linea, carta) {
  let i = linea.findIndex(c => c.year > carta.year);
  if (i < 0) i = linea.length;
  linea.splice(i, 0, carta);
}

export const cartasNecesarias = (equipos, meta) => equipos * meta + 10;

function robarCarta(g) {
  if (!g.mazo.length) {
    g.mazo = barajar(g.descartes);
    g.descartes = [];
  }
  return g.mazo.pop() || null;
}

const equipoNuevo = e => ({ ...e, fichas: FICHAS_INICIALES, linea: [] });

export function crear({ equipos, meta, canciones }, azar) {
  const g = {
    equipos: equipos.map(equipoNuevo),
    meta, mazo: barajar(canciones, azar), descartes: [],
    turno: 0, ronda: 1, turnos: 0, fase: 'colocar', carta: null,
    pos: null, retos: [], resultado: null, ganador: null,
  };
  g.equipos.forEach(e => e.linea.push(robarCarta(g)));
  g.carta = robarCarta(g);
  return g;
}

export const activo = g => g.equipos[g.turno];

export const indiceEquipo = (g, id) => g.equipos.findIndex(e => e.id === id);

export function anadirEquipo(g, { id, nombre }) {
  if (g.fase === 'final' || indiceEquipo(g, id) >= 0) return false;
  // Antes de ganar, cada línea tiene como mucho meta - 1 cartas; además tiene que quedar una para sonar.
  // Por id: la carta ya revelada está también en una línea o en descartes, y tras recuperar la partida
  // guardada (JSON) son dos objetos distintos.
  const todas = [...g.mazo, ...g.descartes, ...g.equipos.flatMap(e => e.linea), g.carta];
  const cartas = new Set(todas.filter(Boolean).map(c => c.id)).size;
  if (cartas < (g.equipos.length + 1) * (g.meta - 1) + 1) return false;
  const equipo = equipoNuevo({ id, nombre });
  equipo.linea.push(robarCarta(g));
  g.equipos.push(equipo);
  return true;
}

// R13: turnos cuenta los cambios de turno de la partida; nunca se repite, así una orden de pasar el turno
// dice a cuál se refiere. Las partidas guardadas antes de tenerlo empiezan en 0.
export const numeroTurno = g => g.turnos ?? 0;

function avanzarTurno(g) {
  g.turnos = numeroTurno(g) + 1;
  g.turno = (g.turno + 1) % g.equipos.length;
  if (g.turno === 0) g.ronda++;
}

export function pasarTurno(g) {
  if (g.fase !== 'colocar') return false;
  avanzarTurno(g);
  g.pos = null;
  return true;
}

export function saltar(g) {
  if (g.fase !== 'colocar' || activo(g).fichas < 1) return false;
  activo(g).fichas--;
  g.descartes.push(g.carta);
  g.carta = robarCarta(g);
  g.pos = null;
  return true;
}

export function comprar(g) {
  const e = activo(g);
  if (g.fase !== 'colocar' || e.fichas < PRECIO_CARTA) return null;
  const carta = robarCarta(g);
  if (!carta) return null;
  e.fichas -= PRECIO_CARTA;
  insertar(e.linea, carta);
  comprobarGanador(g);
  return carta;
}

export function confirmar(g, pos) {
  if (g.fase !== 'colocar' || pos == null) return false;
  g.pos = pos;
  g.fase = 'retos';
  // Si nadie puede retar, se revela directamente.
  if (!g.equipos.some((e, i) => i !== g.turno && e.fichas > 0)) revelar(g);
  return true;
}

export function retar(g, equipo, pos) {
  if (g.fase !== 'retos' || equipo === g.turno || g.equipos[equipo].fichas < 1) return false;
  if (pos === g.pos || g.retos.some(r => r.pos === pos || r.equipo === equipo)) return false;
  g.equipos[equipo].fichas--;
  g.retos.push({ equipo, pos });
  return true;
}

export function revelar(g) {
  const linea = activo(g).linea;
  const { year } = g.carta;
  if (encaja(linea, g.pos, year)) {
    g.resultado = { tipo: 'acierto', equipo: g.turno };
    linea.splice(g.pos, 0, g.carta);
  } else {
    const reto = g.retos.find(r => encaja(linea, r.pos, year));
    if (reto) {
      g.resultado = { tipo: 'robo', equipo: reto.equipo };
      insertar(g.equipos[reto.equipo].linea, g.carta);
    } else {
      g.resultado = { tipo: 'fallo', equipo: null };
      g.descartes.push(g.carta);
    }
  }
  g.fase = 'revelada';
}

export function siguiente(g, nombreAcertado) {
  if (g.fase !== 'revelada') return false;
  const e = activo(g);
  if (nombreAcertado) e.fichas = Math.min(MAX_FICHAS, e.fichas + 1);
  if (comprobarGanador(g)) return true;
  avanzarTurno(g);
  Object.assign(g, { fase: 'colocar', pos: null, retos: [], resultado: null, carta: robarCarta(g) });
  return true;
}

function comprobarGanador(g) {
  const i = g.equipos.findIndex(e => e.linea.length >= g.meta);
  if (i < 0) return false;
  g.ganador = i;
  g.fase = 'final';
  return true;
}
