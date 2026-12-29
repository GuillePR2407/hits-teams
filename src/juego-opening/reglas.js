// Reglas puras de Adivina el opening. Sin DOM ni Firebase: g es JSON puro y se guarda tal cual.
import { acierta } from './comparar.js';
import { AÑO_ACTUAL, AÑO_MIN, TIPOS_DE } from './filtros.js';

export const PUNTOS = Object.freeze({ cancion: 2, artista: 1, anime: 3 });
export const PARTES = Object.freeze(['cancion', 'artista', 'anime']);
export const OPCIONES_CANCIONES = Object.freeze([5, 10, 15, 20, 30]);
export const CANCIONES_POR_DEFECTO = 15;
export const MODOS = Object.freeze(['hablada', 'escrita']);
export const MODO_POR_DEFECTO = 'hablada';
export const DESDE_POR_DEFECTO = 2000;
export const TIPOS = Object.freeze(Object.keys(TIPOS_DE));
export const TIPOS_POR_DEFECTO = 'op';
export const POPULARIDADES = Object.freeze(['conocidos', 'todos']);
export const POPULARIDAD_POR_DEFECTO = 'conocidos';
export const INICIOS = Object.freeze(['principio', 'azar']);
export const INICIO_POR_DEFECTO = 'principio';
export const VENTANA_MS = 300;
export const TIEMPO_ESCRITA_MS = 20000;
export const MARGEN_MS = 1500;
export const TIEMPO_HABLADA_MS = 10000;
export const FRAGMENTO_MS = 30000;
export const MAX_RESPUESTA = 80;

const EN_JUEGO = ['sonando', 'pulsado', 'respondiendo'];

const deLista = (lista, valor, porDefecto) => (lista.includes(valor) ? valor : porDefecto);

// Un año que no es entero toma su valor por defecto; uno fuera de [AÑO_MIN, AÑO_ACTUAL] se recorta.
// null, '' o true no son años (Number los daría por 0 o 1).
function anio(valor, porDefecto) {
  const n = typeof valor === 'number' || (typeof valor === 'string' && valor.trim() !== '') ? Number(valor) : NaN;
  if (!Number.isInteger(n)) return porDefecto;
  return Math.min(AÑO_ACTUAL, Math.max(AÑO_MIN, n));
}

export function opcionesValidas(o) {
  const canciones = Number(o?.canciones);
  let desde = anio(o?.desde, DESDE_POR_DEFECTO);
  let hasta = anio(o?.hasta, AÑO_ACTUAL);
  if (desde > hasta) [desde, hasta] = [hasta, desde];
  return {
    canciones: OPCIONES_CANCIONES.includes(canciones) ? canciones : CANCIONES_POR_DEFECTO,
    modo: deLista(MODOS, o?.modo, MODO_POR_DEFECTO),
    desde,
    hasta,
    tipos: deLista(TIPOS, o?.tipos, TIPOS_POR_DEFECTO),
    popularidad: deLista(POPULARIDADES, o?.popularidad, POPULARIDAD_POR_DEFECTO),
    inicio: deLista(INICIOS, o?.inicio, INICIO_POR_DEFECTO),
  };
}

// Los nombres que valen para acertar una parte, sin vacíos. El nombre de la saga vale para el anime.
export function candidatos(opening, parte) {
  if (parte === 'cancion') return [opening.cancion].filter(Boolean);
  if (parte === 'anime') {
    return [opening.anime, opening.ingles, ...(opening.sinonimos ?? []), ...(opening.saga ?? [])].filter(Boolean);
  }
  if (parte === 'artista') return (opening.artistas ?? []).filter(Boolean);
  return [];
}

// Un opening sin intérprete no juega la parte del artista (máximo 5 puntos).
const partesDe = (opening) => PARTES.filter((p) => candidatos(opening, p).length > 0);

const rondaNueva = (opening) => ({
  pendientes: partesDe(opening), bloqueados: [], ventana: null, turno: null, respuestas: [], solucionVisible: false,
});

export function crear({ jugadores, modo, openings }) {
  const [actual, ...mazo] = openings;
  return {
    juego: 'opening',
    modo,
    total: openings.length,
    numero: 1,
    actual,
    mazo,
    fase: 'sonando',
    jugadores: jugadores.map(({ uid, nombre }) => ({ uid, nombre, puntos: 0 })),
    ronda: rondaNueva(actual),
    reproduciendo: { fuente: 'animethemes', id: actual.id, inicio: null, pausado: false },
  };
}

const jugador = (g, uid) => g.jugadores.find((j) => j.uid === uid);

function aRevelada(g) {
  g.fase = 'revelada';
  g.ronda.ventana = null;
  g.ronda.turno = null;
  g.reproduciendo.pausado = false;
}

// Rebote: el pulsador se reabre y la solución que vio el mando en el turno anterior se vuelve a ocultar
// (P14), porque aún pueden pulsar los demás.
function aSonando(g) {
  g.fase = 'sonando';
  g.ronda.ventana = null;
  g.ronda.turno = null;
  g.ronda.solucionVisible = false;
  g.reproduciendo.pausado = false;
}

// Solo cuentan los presentes (los expulsados ya no están en g.jugadores); los desconectados pueden pulsar.
const quedaQuienPulse = (g) => g.jugadores.some((j) => !g.ronda.bloqueados.includes(j.uid));

// aciertos(parte) → boolean, solo para las partes pendientes.
function resolver(g, uid, texto, aciertos) {
  const { ronda } = g;
  const marcas = {};
  let suma = 0;
  for (const parte of PARTES) {
    if (!ronda.pendientes.includes(parte)) { marcas[parte] = null; continue; }
    marcas[parte] = aciertos(parte) === true;
    if (marcas[parte]) suma += PUNTOS[parte];
  }
  ronda.respuestas.push({ uid, texto, marcas, puntos: suma });
  const j = jugador(g, uid);
  if (j) j.puntos += suma;
  if (!ronda.bloqueados.includes(uid)) ronda.bloqueados.push(uid);
  ronda.pendientes = ronda.pendientes.filter((p) => !marcas[p]);
  if (ronda.pendientes.length === 0 || !quedaQuienPulse(g)) aRevelada(g);
  else aSonando(g);
}

export function anadirJugador(g, { uid, nombre }) {
  if (g.fase === 'final' || jugador(g, uid)) return false;
  g.jugadores.push({ uid, nombre, puntos: 0 });
  return true;
}

export function quitarJugador(g, uid) {
  if (!jugador(g, uid)) return false;
  const { ronda } = g;
  if (g.fase === 'pulsado' && ronda.ventana) {
    ronda.ventana.pulsaciones = ronda.ventana.pulsaciones.filter((p) => p.uid !== uid);
    if (ronda.ventana.pulsaciones.length === 0) aSonando(g);
  }
  if (g.fase === 'respondiendo' && ronda.turno?.uid === uid) resolver(g, uid, null, () => false);
  g.jugadores = g.jugadores.filter((j) => j.uid !== uid);
  // Expulsar no es vetar (R9): si vuelve con el mismo uid, no pulsa otra vez en esta canción.
  if (!ronda.bloqueados.includes(uid)) ronda.bloqueados.push(uid);
  if (EN_JUEGO.includes(g.fase) && !quedaQuienPulse(g)) aRevelada(g);
  return true;
}

export function pulsar(g, uid, hora, ahora) {
  if (g.fase !== 'sonando' && g.fase !== 'pulsado') return false;
  const { ronda } = g;
  if (!jugador(g, uid) || ronda.bloqueados.includes(uid)) return false;
  if (ronda.ventana?.pulsaciones.some((p) => p.uid === uid)) return false;
  // En pulsado, una pulsación que llega tras ventana.hasta pero antes del siguiente tick del anfitrión aún
  // cuenta: la ventana solo se cierra en cerrarVentana, y gana la menor hora del servidor.
  if (!ronda.ventana) {
    ronda.ventana = { hasta: ahora + VENTANA_MS, pulsaciones: [] };
    g.fase = 'pulsado';
    g.reproduciendo.pausado = true;
  }
  ronda.ventana.pulsaciones.push({ uid, hora: Number.isFinite(hora) ? hora : ahora });
  return true;
}

export function cerrarVentana(g, ahora) {
  const { ventana } = g.ronda;
  if (g.fase !== 'pulsado' || !ventana || ahora < ventana.hasta) return false;
  // reduce con "<" estricto: en empate se queda la que llegó antes.
  const gana = ventana.pulsaciones.reduce((a, b) => (b.hora < a.hora ? b : a));
  g.fase = 'respondiendo';
  g.ronda.turno = { uid: gana.uid, limite: g.modo === 'escrita' ? ahora + TIEMPO_ESCRITA_MS : null };
  g.ronda.ventana = null;
  return true;
}

const enPlazo = (g, ahora) => ahora <= g.ronda.turno.limite + MARGEN_MS;

export function responder(g, uid, texto, ahora) {
  if (g.fase !== 'respondiendo' || g.modo !== 'escrita' || g.ronda.turno?.uid !== uid || !enPlazo(g, ahora)) return false;
  const recortado = {};
  for (const parte of PARTES) {
    const t = texto?.[parte];
    recortado[parte] = typeof t === 'string' ? t.slice(0, MAX_RESPUESTA) : '';
  }
  resolver(g, uid, recortado, (parte) => acierta(recortado[parte], candidatos(g.actual, parte), { sinOrden: parte === 'artista' }));
  return true;
}

export function puntuar(g, marcas) {
  if (g.fase !== 'respondiendo' || g.modo !== 'hablada' || !g.ronda.turno) return false;
  resolver(g, g.ronda.turno.uid, null, (parte) => marcas?.[parte] === true);
  return true;
}

export function vencerTurno(g, ahora) {
  if (g.fase !== 'respondiendo' || g.modo !== 'escrita' || !g.ronda.turno || enPlazo(g, ahora)) return false;
  resolver(g, g.ronda.turno.uid, null, () => false);
  return true;
}

// Solo con alguien respondiendo: en sonando o pulsado aún pulsa quien la vea en la pantalla (P14).
export function verRespuesta(g) {
  if (g.fase !== 'respondiendo' || g.ronda.solucionVisible) return false;
  g.ronda.solucionVisible = true;
  return true;
}

export function finTiempo(g) {
  if (g.fase !== 'sonando') return false;
  aRevelada(g);
  return true;
}

export function revelar(g) {
  if (!EN_JUEGO.includes(g.fase)) return false;
  aRevelada(g);
  return true;
}

export function siguiente(g) {
  if (g.fase !== 'revelada') return false;
  if (g.numero >= g.total || g.mazo.length === 0) {
    g.fase = 'final';
    g.reproduciendo.pausado = true;
    return true;
  }
  g.actual = g.mazo.shift();
  g.numero += 1;
  g.ronda = rondaNueva(g.actual);
  g.fase = 'sonando';
  g.reproduciendo = { fuente: 'animethemes', id: g.actual.id, inicio: null, pausado: false };
  return true;
}

export function corregir(g, indice, parte, valor) {
  if (!EN_JUEGO.includes(g.fase) && g.fase !== 'revelada') return false;
  if (!PARTES.includes(parte) || typeof valor !== 'boolean') return false;
  const { ronda } = g;
  const r = Number.isInteger(indice) ? ronda.respuestas[indice] : undefined;
  const j = r && jugador(g, r.uid);
  if (!j) return false;
  const actual = r.marcas[parte];
  if (actual === null || actual === undefined || actual === valor) return false;
  if (valor && ronda.respuestas.some((otra) => otra !== r && otra.marcas[parte] === true)) return false;
  const diferencia = valor ? PUNTOS[parte] : -PUNTOS[parte];
  if (j.puntos + diferencia < 0) return false; // p. ej. expulsado y vuelto a entrar con 0 puntos
  r.marcas[parte] = valor;
  r.puntos += diferencia;
  j.puntos += diferencia;
  ronda.pendientes = partesDe(g.actual).filter((p) => !ronda.respuestas.some((otra) => otra.marcas[p] === true));
  if (g.fase !== 'revelada' && ronda.pendientes.length === 0) aRevelada(g);
  return true;
}

export function ranking(g) {
  const orden = [...g.jugadores].sort((a, b) => b.puntos - a.puntos || a.nombre.localeCompare(b.nombre, 'es'));
  return orden.map(({ uid, nombre, puntos }) => ({
    uid, nombre, puntos, puesto: 1 + orden.filter((o) => o.puntos > puntos).length,
  }));
}
