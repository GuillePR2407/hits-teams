// Bucle del anfitrión: la pantalla de sala es la única que cambia la partida. Los móviles dejan
// acciones; aquí se aplican una a una en orden, se borran y se publica el resultado. La partida
// completa se guarda en privado para seguir donde estaba si se recarga la pantalla.
import * as R from '../juego-anio/reglas.js';
import { CANCIONES } from '../juego-anio/canciones.js';
import { cargarCanciones, filtrarCanciones } from '../juego-anio/musica.js';
import { aPublico, crearPartida, procesarAccion } from './partida-anio.js';
import { equiposDesdeSala, esMando } from './sala.js';

const fallo = (que) => (error) => console.error(`No se ha podido ${que}`, error);

// `repo` se inyecta (repo.js o uno falso en las pruebas).
export async function arrancarAnfitrion(c, repo, { alCambiar = () => {}, cargar = cargarCanciones } = {}) {
  const { estado, tokenMando } = await repo.leerPrivado(c);
  // `procesadas`: las acciones del último lote guardado. Si se recargó antes de borrarlas, ya están aplicadas.
  const { procesadas = [], ...recuperada } = estado ?? {};
  let g = estado ? recuperada : null;
  const yaAplicadas = new Set(procesadas);
  // Las reglas no impiden que un expulsado vuelva a escribir su nodo: se le ignora aquí.
  const expulsados = new Set(g?.expulsados ?? []);
  const vistas = new Set(); // acciones ya atendidas: hasta que se borran, siguen llegando
  const concedidos = new Set(); // mandos ya dados en esta visita
  const locales = []; // acciones de la propia pantalla
  let sala = null;
  let acciones = [];
  let solicitudes = {};
  let empezando = null;
  let parado = false;

  /* ---------- quién es quién ---------- */
  const jugadores = () => Object.fromEntries(Object.entries(sala.jugadores ?? {}).filter(([uid]) => !expulsados.has(uid)));
  // Un equipo que ya no está en `equipos` no vale: ese jugador no tiene equipo.
  const equipoDe = (uid) => {
    const id = jugadores()[uid]?.equipo;
    return id && Object.hasOwn(sala.equipos ?? {}, id) ? id : null;
  };
  // En el orden de la sala de espera (por nombre), así los colores no cambian al empezar.
  const equiposConJugadores = () => equiposDesdeSala(sala.equipos, jugadores())
    .filter((e) => e.jugadores.length > 0)
    .map(({ id, nombre }) => ({ id, nombre }));

  /* ---------- guardar ---------- */
  // En este orden: si se recarga a medias, lo guardado ya incluye lo que aún no se ha borrado.
  function guardar(lote = []) {
    repo.publicar(c, aPublico(g)).catch(fallo('publicar la partida'));
    repo.guardarPrivado(c, { ...g, procesadas: lote }).catch(fallo('guardar la partida'));
  }

  /* ---------- lo que cambia la partida ---------- */
  // Equipos que aparecen con la partida empezada: van al final. Si no quedan cartas para uno más,
  // va a `rechazados` (es público) para que sus jugadores sepan por qué no entran.
  function sumarLlegados() {
    if (!g || g.fase === 'final') return false;
    let cambio = false;
    for (const equipo of equiposConJugadores()) {
      if (R.indiceEquipo(g, equipo.id) >= 0 || g.rechazados.includes(equipo.id)) continue;
      if (!R.anadirEquipo(g, equipo)) g.rechazados.push(equipo.id);
      cambio = true;
    }
    return cambio;
  }

  function expulsar(uid) {
    if (typeof uid !== 'string' || !uid || uid === sala.meta?.anfitrion || expulsados.has(uid)) return false;
    expulsados.add(uid);
    repo.expulsar(c, uid).catch(fallo('expulsar al jugador'));
    if (!g) return false;
    g.expulsados = [...expulsados];
    return true;
  }

  // Devuelve si la partida ha cambiado.
  function aplicar({ uid, tipo, datos }, local = false) {
    if (!local && (expulsados.has(uid) || !sala.jugadores?.[uid])) return false;
    const mando = local || esMando(sala.meta, uid);
    const d = datos ?? {};
    if (tipo === 'empezar') {
      if (mando) empezar().catch(fallo('empezar la partida'));
      return false;
    }
    if (tipo === 'expulsar') return mando && expulsar(d.uid);
    if (!g) return false;
    return procesarAccion(g, { uid, tipo, datos: d }, { equipoDe, esMando: mando }).ok;
  }

  // R7: quien trae el token de mando lo pide en solicitudes; se le da una vez y se borra siempre.
  function atenderSolicitudes() {
    for (const [uid, token] of Object.entries(solicitudes)) {
      if (token === tokenMando && !expulsados.has(uid) && !concedidos.has(uid) && !sala.meta?.mandos?.[uid]) {
        concedidos.add(uid);
        repo.anadirMando(c, uid).catch(fallo('dar el mando'));
      }
      repo.borrarSolicitud(c, uid).catch(fallo('borrar la solicitud de mando'));
    }
    solicitudes = {};
  }

  function paso() {
    if (!sala || parado) return;
    let cambio = sumarLlegados();
    const lote = [];
    for (const accion of acciones) {
      if (vistas.has(accion.key)) continue;
      vistas.add(accion.key);
      lote.push(accion.key);
      if (!yaAplicadas.has(accion.key) && aplicar(accion)) cambio = true;
    }
    while (locales.length) if (aplicar(locales.shift(), true)) cambio = true;
    atenderSolicitudes();
    if (cambio && g) {
      guardar(lote);
      alCambiar(g);
    }
    lote.forEach((key) => repo.borrarAccion(c, key).catch(fallo('borrar una acción')));
  }

  // Escribir en Firebase avisa a las escuchas al momento, dentro de paso(): esa vuelta se hace después,
  // para no saltarse el orden de las acciones.
  let ocupado = false;
  let otraVez = false;
  function tick() {
    if (ocupado) {
      otraVez = true;
      return;
    }
    ocupado = true;
    try {
      do {
        otraVez = false;
        paso();
      } while (otraVez);
    } finally {
      ocupado = false;
    }
  }

  /* ---------- empezar ---------- */
  async function crear() {
    const opciones = sala?.meta?.opciones;
    if (!opciones || equiposConJugadores().length < 2) return false;
    const canciones = await cargar(filtrarCanciones(CANCIONES, opciones));
    // Mientras cargaba pueden haber cambiado los equipos.
    const equipos = equiposConJugadores();
    if (parado || g || equipos.length < 2) return !!g;
    if (canciones.length < R.cartasNecesarias(equipos.length, opciones.meta)) return false;
    // Todas las canciones: así caben más equipos que lleguen tarde.
    g = crearPartida(equipos, { meta: opciones.meta }, canciones);
    g.expulsados = [...expulsados];
    g.rechazados = [];
    guardar();
    repo.ponerEstado(c, 'jugando').catch(fallo('marcar la sala como en juego'));
    alCambiar(g);
    tick();
    return true;
  }

  // true si al terminar hay partida. Las llamadas mientras carga esperan a la misma carga.
  function empezar() {
    if (g) return Promise.resolve(true);
    empezando ??= crear().finally(() => { empezando = null; });
    return empezando;
  }

  /* ---------- arranque ---------- */
  // Por si la recarga llegó a guardar la partida pero no a publicarla.
  if (g) repo.publicar(c, aPublico(g)).catch(fallo('publicar la partida'));

  const soltar = [
    repo.escucharSala(c, (s) => { sala = s; tick(); }),
    repo.escucharAcciones(c, (lista) => { acciones = lista; tick(); }),
    repo.escucharSolicitudes(c, (s) => { solicitudes = s; tick(); }),
  ];

  return {
    empezar,
    accionLocal(tipo, datos = {}) {
      locales.push({ uid: null, tipo, datos });
      tick();
    },
    parar() {
      parado = true;
      soltar.forEach((off) => off());
    },
    g: () => g,
  };
}
