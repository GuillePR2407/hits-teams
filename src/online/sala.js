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

// Las de mis salas ({ [codigo]: creada }) que ya han caducado.
export const salasCaducadas = (mias, ahora) =>
  Object.entries(mias ?? {}).filter(([, creada]) => estadoDeSala({ creada }, ahora) === 'caducada').map(([c]) => c);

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

// Los jugadores de la sala por nombre, cada uno con su conexión.
export const jugadoresDesdeSala = (jugadores) => Object.entries(jugadores ?? {})
  .map(([uid, j]) => ({ uid, nombre: j.nombre, conectado: !!j.conectado }))
  .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));

// Sala de espera. Cada equipo de equiposDesdeSala lleva además sus miembros con la conexión de cada uno;
// quien no tiene equipo, o apunta a uno que no existe, va en sinEquipo.
export function repartoEspera(equipos, jugadores) {
  const todos = jugadoresDesdeSala(jugadores);
  const equipoDe = (j) => jugadores[j.uid].equipo;
  const lista = equiposDesdeSala(equipos, jugadores)
    .map((e) => ({ ...e, miembros: todos.filter((j) => equipoDe(j) === e.id) }));
  return { equipos: lista, sinEquipo: todos.filter((j) => !Object.hasOwn(equipos ?? {}, equipoDe(j) ?? '')) };
}

export const puedeEmpezar = (equipos) => equipos.filter((e) => e.jugadores.length > 0).length >= 2;

// El límite es para entrar: quien ya está dentro (al recargar) sigue pudiendo volver.
export const salaLlena = (jugadores, uid) =>
  !jugadores?.[uid] && Object.keys(jugadores ?? {}).length >= MAX_JUGADORES;

export function nombreEquipoSugerido(jugador, usados) {
  return nombreLibre(normalizarNombre(jugador ? `Equipo de ${jugador}` : '', 'Equipo'), usados);
}

// Qué ve un móvil que ya tiene nombre en la sala: 'espera' (elegir equipo) o 'partida'. Con la partida
// empezada, quien no tiene equipo, o tiene uno que la pantalla no ha podido meter (publico.rechazados), va
// a elegirlo: un equipo nuevo entra en la partida al llegar. Al acabar, todos ven el final. El mando sin
// equipo sigue en la partida, para llevarla, salvo que pida elegir uno (elegir: "Unirme a un equipo").
// El opening no tiene equipos: con la partida empezada, todos a ella (el anfitrión suma a quien llega).
export function vistaJugador(sala, uid, { elegir = false } = {}) {
  if (sala.meta?.juego === 'opening') return (sala.meta.estado ?? 'espera') === 'espera' ? 'espera' : 'partida';
  const estado = sala.meta?.estado ?? 'espera';
  if (estado === 'espera') return 'espera';
  if (estado === 'final') return 'partida';
  const equipo = sala.jugadores?.[uid]?.equipo;
  const valido = !!equipo && Object.hasOwn(sala.equipos ?? {}, equipo);
  if (valido && !sala.publico?.rechazados?.includes(equipo)) return 'partida';
  return esMando(sala.meta, uid) && !elegir ? 'partida' : 'espera';
}

// Los equipos que se pueden elegir (los de repartoEspera), cada uno con su color y si ya juega. Sin partida
// (publico null), todos, con el color por orden. Con ella, primero los que juegan, con su color de la
// partida (R11), y después los demás. Si ya se ha rechazado un equipo, no queda sitio para otro: solo se
// ofrecen los que juegan, y cabenMas es false (no se puede crear uno).
export function equiposParaElegir(equipos, publico) {
  if (!publico) return { lista: equipos.map((e, i) => ({ ...e, color: i, enPartida: false })), cabenMas: true };
  const enJuego = (publico.equipos ?? []).map((e) => e.id);
  const cabenMas = !publico.rechazados?.length;
  const juegan = enJuego.map((id) => equipos.find((e) => e.id === id)).filter(Boolean)
    .map((e) => ({ ...e, color: enJuego.indexOf(e.id), enPartida: true }));
  const otros = cabenMas ? equipos.filter((e) => !enJuego.includes(e.id)) : [];
  return {
    lista: [...juegan, ...otros.map((e, i) => ({ ...e, color: enJuego.length + i, enPartida: false }))],
    cabenMas,
  };
}
