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
