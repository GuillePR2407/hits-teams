// Bucle del anfitrión: la pantalla de sala es la única que cambia la partida. Los móviles dejan
// acciones; aquí se aplican una a una en orden, se borran y se publica el resultado. La partida
// completa se guarda en privado para seguir donde estaba si se recarga la pantalla.
//
// El juego concreto (reglas, canciones, qué se publica) lo pone un adaptador de juegos/, según meta.juego.
//
// Orden de escritura: cada función de escritura de repo.js espera a la sesión exactamente una vez
// antes de escribir, así que las escrituras salen hacia Firebase en el mismo orden en que se llaman.
// Todo lo que sigue cuenta con ello: privado, luego publico, luego borrar las acciones.
import { JUEGOS } from './juegos/index.js';
import { equiposDesdeSala, esMando } from './sala.js';

const LISTA = { ok: true };
const no = (motivo) => ({ ok: false, motivo });

// `repo` se inyecta (repo.js o uno falso en las pruebas); `cargar`, para no ir a iTunes en las pruebas.
// alFallar(error, que): una escritura o una acción ha fallado. alOtraPestana(): otra pestaña lleva la sala.
export async function arrancarAnfitrion(c, repo, {
  alCambiar = () => {}, alFallar = () => {}, alOtraPestana = () => {}, cargar, juegos = JUEGOS,
} = {}) {
  // Cada bucle firma lo que guarda: si aparece otra firma, es que otra pestaña lleva la sala.
  const sesion = crypto.randomUUID();
  const { estado, tokenMando } = await repo.leerPrivado(c);
  let g = null;
  let yaAplicadas = new Set();
  let porReclamar = false; // partida adoptada: hay que guardarla con la firma de este bucle
  let esperandoEco = false; // hasta ver la propia firma, lo guardado es de antes de recargar
  const vistas = new Set(); // acciones ya atendidas: hasta que se borran, siguen llegando
  const concedidos = new Set(); // mandos ya dados en esta visita
  const locales = []; // acciones de la propia pantalla
  let sala = null;
  let acciones = [];
  let solicitudes = {};
  let empezando = null;
  let estadoPuesto = false;
  let parado = false;

  const avisar = (f, ...args) => {
    try {
      f(...args);
    } catch (error) {
      console.error('Falló un aviso del anfitrión', error);
    }
  };
  const fallo = (que) => (error) => {
    console.error(`El anfitrión no ha podido: ${que}`, error);
    if (!parado) avisar(alFallar, error, que);
  };
  const cambiado = () => avisar(alCambiar, g);
  const juego = () => juegos[sala?.meta?.juego];

  // `procesadas`: las acciones del último lote guardado. Si se recargó antes de borrarlas, ya están aplicadas.
  function adoptar(guardado) {
    const { procesadas = [], sesion: _firma, ...partida } = guardado;
    g = partida;
    g.rechazados ??= [];
    yaAplicadas = new Set(procesadas);
    porReclamar = true;
    esperandoEco = true;
  }
  if (estado) adoptar(estado);

  /* ---------- quién es quién ---------- */
  // Un equipo que ya no está en `equipos` no vale: ese jugador no tiene equipo.
  const equipoDe = (uid) => {
    const id = sala.jugadores?.[uid]?.equipo;
    return id && Object.hasOwn(sala.equipos ?? {}, id) ? id : null;
  };
  // En el orden de la sala de espera (por nombre), así los colores no cambian al empezar.
  const equiposConJugadores = () => equiposDesdeSala(sala.equipos, sala.jugadores)
    .filter((e) => e.jugadores.length > 0)
    .map(({ id, nombre }) => ({ id, nombre }));

  /* ---------- guardar ---------- */
  // Primero lo privado: los móviles no ven nunca un estado que luego no esté guardado.
  function guardar(lote = []) {
    repo.guardarPrivado(c, { ...g, procesadas: lote, sesion }).catch(fallo('guardar'));
    repo.publicar(c, { ...juego().aPublico(g), rechazados: g.rechazados }).catch(fallo('publicar'));
  }

  // Si se recargó entre guardar la partida y marcar la sala, la sala sigue en espera.
  function ajustarEstado() {
    if (!g || estadoPuesto || juego().terminada(g) || sala.meta.estado === 'jugando') return;
    estadoPuesto = true;
    repo.ponerEstado(c, 'jugando').catch(fallo('estado'));
  }

  /* ---------- lo que cambia la partida ---------- */
  // Equipos que aparecen con la partida empezada: van al final. Si no caben, van a `rechazados`
  // (es público) para que sus jugadores sepan por qué no entran. No se reintenta: no van a caber luego.
  function sumarLlegados() {
    if (!g || juego().terminada(g)) return false;
    let cambio = false;
    for (const equipo of equiposConJugadores()) {
      if (juego().tieneEquipo(g, equipo.id) || g.rechazados.includes(equipo.id)) continue;
      if (juego().sumarEquipo(g, equipo) !== true) g.rechazados.push(equipo.id);
      cambio = true;
    }
    return cambio;
  }

  // Expulsar saca al jugador y le quita el mando; si vuelve a entrar, es un jugador más.
  function expulsar(uid) {
    if (typeof uid !== 'string' || !uid || uid === sala.meta.anfitrion) return;
    repo.expulsar(c, uid).catch(fallo('expulsar'));
  }

  // Devuelve si la partida ha cambiado.
  function aplicar({ uid, tipo, datos }, local = false) {
    if (!local && !sala.jugadores?.[uid]) return false;
    const mando = local || esMando(sala.meta, uid);
    const d = datos ?? {};
    if (tipo === 'empezar') {
      if (mando) empezar().catch(fallo('empezar'));
      return false;
    }
    if (tipo === 'expulsar') {
      if (mando) expulsar(d.uid);
      return false;
    }
    if (!g) return false;
    return juego().procesar(g, { uid, tipo, datos: d }, { equipoDe, esMando: mando }).ok;
  }

  // Una acción que falla se descarta, y el resto del lote sigue.
  function aplicarSeguro(accion, local) {
    try {
      return aplicar(accion, local);
    } catch (error) {
      fallo('aplicar')(error);
      return false;
    }
  }

  // R7: quien trae el token de mando lo pide en solicitudes; se le da una vez y se borra siempre.
  function atenderSolicitudes() {
    for (const [uid, token] of Object.entries(solicitudes)) {
      if (token === tokenMando && !concedidos.has(uid) && !sala.meta.mandos?.[uid]) {
        concedidos.add(uid);
        repo.anadirMando(c, uid).catch(fallo('mando'));
      }
      repo.borrarSolicitud(c, uid).catch(fallo('solicitud'));
    }
    solicitudes = {};
  }

  function paso() {
    if (!sala?.meta || parado || (g && !juego())) return;
    const lote = [];
    try {
      let cambio = sumarLlegados();
      if (porReclamar && g) {
        porReclamar = false;
        cambio = true;
      }
      ajustarEstado();
      for (const accion of acciones) {
        if (vistas.has(accion.key)) continue;
        vistas.add(accion.key);
        lote.push(accion.key);
        if (!yaAplicadas.has(accion.key) && aplicarSeguro(accion)) cambio = true;
      }
      while (locales.length) if (aplicarSeguro(locales.shift(), true)) cambio = true;
      atenderSolicitudes();
      if (cambio && g) {
        guardar(lote);
        cambiado();
      }
    } finally {
      // Siempre, y después de guardar: una acción vista y sin borrar se volvería a aplicar al recargar.
      lote.forEach((key) => repo.borrarAccion(c, key).catch(fallo('borrar-accion')));
    }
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
  // Otra pestaña (o esta antes de recargar) ya la empezó: se adopta esa partida en vez de barajar otra.
  const yaEnMarcha = () => sala.publico != null || (sala.meta.estado ?? 'espera') !== 'espera';
  async function adoptarDeFuera() {
    const { estado: guardado } = await repo.leerPrivado(c);
    if (parado) return no('ya-empezada');
    if (!g && guardado) {
      adoptar(guardado);
      tick();
    }
    return g ? LISTA : no('ya-empezada');
  }

  async function crear() {
    if (!sala?.meta) return no('pocos-equipos');
    const elegido = juego();
    if (!elegido) return no('juego-desconocido');
    if (yaEnMarcha()) return adoptarDeFuera();
    const creada = await elegido.crear(equiposConJugadores, sala.meta.opciones ?? {}, cargar ? { cargar } : {});
    if (parado) return no('ya-empezada');
    if (g) return LISTA;
    if (yaEnMarcha()) return adoptarDeFuera();
    if (creada.error) return no(creada.error);
    g = creada.g;
    g.rechazados = [];
    estadoPuesto = true;
    repo.ponerEstado(c, 'jugando').catch(fallo('estado'));
    guardar();
    cambiado();
    tick();
    return LISTA;
  }

  // { ok } o { ok: false, motivo }. Las llamadas mientras carga esperan a la misma carga.
  function empezar() {
    if (g) return Promise.resolve(LISTA);
    if (parado) return Promise.resolve(no('ya-empezada'));
    empezando ??= crear().finally(() => { empezando = null; });
    return empezando;
  }

  /* ---------- arranque ---------- */
  let soltar = [];
  function parar() {
    parado = true;
    soltar.forEach((off) => off());
    soltar = [];
  }

  // Una escucha puede avisar ya al engancharse (y hasta parar el bucle) antes de que estén todas.
  soltar = [
    repo.escucharSala(c, (s) => { sala = s; tick(); }),
    repo.escucharAcciones(c, (lista) => { acciones = lista; tick(); }),
    repo.escucharSolicitudes(c, (s) => { solicitudes = s; tick(); }),
    repo.escucharPrivado(c, (guardado) => {
      if (parado || !guardado) return;
      if (guardado.sesion === sesion) esperandoEco = false;
      else if (!esperandoEco) {
        parar();
        avisar(alOtraPestana);
      }
    }),
  ];
  if (parado) parar();

  return {
    empezar,
    accionLocal(tipo, datos = {}) {
      locales.push({ uid: null, tipo, datos });
      tick();
    },
    parar,
    g: () => g,
  };
}
