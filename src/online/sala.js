// Lógica de salas, sin Firebase ni pantalla.
export const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const CADUCIDAD_MS = 86400000;
export const MAX_JUGADORES = 12;
const MAX_NOMBRE = 24;

export function generarCodigo(azar = Math.random) {
  return Array.from({ length: 4 }, () => ALFABETO[Math.floor(azar() * ALFABETO.length)]).join('');
}

export function estadoDeSala(meta, ahora) {
  if (!meta) return 'no-existe';
  return ahora - meta.creada > CADUCIDAD_MS ? 'caducada' : 'abierta';
}

export const esMando = (meta, uid) => !!uid && (meta?.anfitrion === uid || !!meta?.mandos?.[uid]);

export const rolEnSala = (meta, uid) => (!!uid && meta?.anfitrion === uid ? 'pantalla' : 'jugador');

// Sin dejar un espacio al final ni medio emoji.
const recortar = (texto, max) => texto.slice(0, max).replace(/[\uD800-\uDBFF]$/, '').trimEnd();

export function normalizarNombre(texto, porDefecto) {
  const limpio = String(texto ?? '').trim().replace(/\s+/g, ' ');
  return recortar(limpio, MAX_NOMBRE) || porDefecto;
}

export function nombreLibre(nombre, usados) {
  const ocupados = new Set(usados.map(u => u.toLocaleLowerCase('es')));
  let candidato = nombre;
  for (let n = 2; ocupados.has(candidato.toLocaleLowerCase('es')); n++) {
    const sufijo = ` ${n}`;
    candidato = recortar(nombre, MAX_NOMBRE - sufijo.length) + sufijo;
  }
  return candidato;
}

// Firebase devuelve null cuando el nodo no existe.
export function equiposDesdeSala(equipos, jugadores) {
  const todos = Object.values(jugadores ?? {});
  return Object.entries(equipos ?? {})
    .map(([id, { nombre }]) => {
      const suyos = todos.filter(j => j.equipo === id);
      return { id, nombre, jugadores: suyos.map(j => j.nombre), conectados: suyos.filter(j => j.conectado).length };
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
}

// Sala de espera. Cada equipo de equiposDesdeSala lleva además sus miembros con la conexión de cada uno;
// quien no tiene equipo, o apunta a uno que no existe, va en sinEquipo.
export function repartoEspera(equipos, jugadores) {
  const porNombre = (a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true });
  const todos = Object.entries(jugadores ?? {})
    .map(([uid, j]) => ({ uid, nombre: j.nombre, conectado: !!j.conectado, equipo: j.equipo }))
    .sort(porNombre);
  const sinCampo = ({ equipo: _, ...m }) => m;
  const lista = equiposDesdeSala(equipos, jugadores)
    .map((e) => ({ ...e, miembros: todos.filter((j) => j.equipo === e.id).map(sinCampo) }));
  return { equipos: lista, sinEquipo: todos.filter((j) => !Object.hasOwn(equipos ?? {}, j.equipo ?? '')).map(sinCampo) };
}

export const puedeEmpezar = (equipos) => equipos.filter((e) => e.jugadores.length > 0).length >= 2;

// El límite es para entrar: quien ya está dentro (al recargar) sigue pudiendo volver.
export const salaLlena = (jugadores, uid) =>
  !jugadores?.[uid] && Object.keys(jugadores ?? {}).length >= MAX_JUGADORES;

export function nombreEquipoSugerido(jugador, usados) {
  return nombreLibre(normalizarNombre(jugador ? `Equipo de ${jugador}` : '', 'Equipo'), usados);
}
