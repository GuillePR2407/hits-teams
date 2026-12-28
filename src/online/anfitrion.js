// Bucle del anfitrión: la pantalla de sala es la única que cambia la partida. Los móviles dejan
// acciones; aquí se aplican una a una en orden, se borran y se publica el resultado. La partida
// completa se guarda en privado para seguir donde estaba si se recarga la pantalla.
//
// El juego concreto (reglas, canciones, qué se publica) lo pone un adaptador de juegos/, según meta.juego.
//
// Varias pestañas: cada bucle firma lo que guarda con su `sesion`. Guardar es una transacción que solo
// escribe si la partida sigue siendo de este bucle, y reclamarla (al recargar o al "Usar esta pestaña")
// es otra que se queda con lo que haya en el servidor en ese momento. Así ninguna pestaña pisa lo que
// otra ya ha guardado, y una acción solo se borra cuando lo que la aplica está guardado.
import { JUEGOS } from './juegos/index.js';
import { equiposDesdeSala, esMando } from './sala.js';

const LISTA = { ok: true };
const no = (motivo) => ({ ok: false, motivo });

// `repo` se inyecta (repo.js o uno falso en las pruebas); `cargar`, para no ir a iTunes en las pruebas.
// alFallar(error, que): una escritura o una acción ha fallado. alOtraPestana(): otra pestaña lleva la sala.
export async function arrancarAnfitrion(c, repo, {
  alCambiar = () => {}, alFallar = () => {}, alOtraPestana = () => {}, cargar, juegos = JUEGOS,
} = {}) {
  const sesion = crypto.randomUUID();
  let g = null;
  let duenio = false; // lo guardado en privado lleva la firma de este bucle
  let reclamando = false;
  let porPublicar = false; // partida adoptada: falta publicarla
  let yaAplicadas = new Set(); // `procesadas` de la partida adoptada
  const sinBorrar = new Set(); // acciones aplicadas y guardadas cuyo borrado aún no se ha confirmado
  const vistas = new Set(); // acciones ya atendidas: hasta que se borran, siguen llegando
  const concedidos = new Set(); // mandos ya dados en esta visita
  const locales = []; // acciones de la propia pantalla
  let sala = null;
  let acciones = [];
  let solicitudes = {};
  let empezando = null;
  let revanchando = null;
  let volviendo = null;
  let estadoPuesto = null; // el último meta.estado que ha escrito este bucle
  let parado = false;
  let soltar = [];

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

  function parar() {
    parado = true;
    soltar.forEach((off) => off());
    soltar = [];
  }
  function ceder() {
    if (parado) return;
    parar();
    avisar(alOtraPestana);
  }

  // Se queda con la partida que haya guardada. `procesadas` son las acciones que ya están aplicadas en
  // ella pero que quizá aún no se han borrado: se borran sin aplicarlas otra vez.
  async function reclamar() {
    reclamando = true;
    try {
      const guardado = await repo.reclamarPrivado(c, sesion);
      if (!guardado || parado) return false;
      const { procesadas = [], sesion: _firma, ...partida } = guardado;
      g = partida;
      g.rechazados ??= [];
      yaAplicadas = new Set(procesadas);
      duenio = true;
      porPublicar = true;
      return true;
    } finally {
      reclamando = false;
    }
  }

  const { estado, tokenMando } = await repo.leerPrivado(c);
  if (estado) await reclamar(); // recargada: esta pestaña pasa a llevarla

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
  const publico = () => structuredClone({ ...juego().aPublico(g), rechazados: g.rechazados });

  function borrar(key) {
    sinBorrar.add(key);
    repo.borrarAccion(c, key).then(() => sinBorrar.delete(key), fallo('borrar-accion'));
  }

  // Primero se guarda; solo si se ha guardado se publica y se borran las acciones del lote. Si otra
  // pestaña se ha quedado la partida, no se escribe nada y las acciones quedan para ella.
  function guardar(lote = []) {
    const procesadas = [...new Set([...sinBorrar, ...lote])];
    const visible = publico(); // ahora: g sigue cambiando mientras se guarda
    repo.guardarPrivadoSi(c, { ...g, procesadas, sesion }, sesion).then((guardada) => {
      if (parado) return;
      if (!guardada) return ceder();
      duenio = true;
      repo.publicar(c, visible).catch(fallo('publicar'));
      lote.forEach(borrar);
    }, fallo('guardar')); // sin borrar: al reintentar se vuelven a aplicar sobre lo último guardado
  }

  // meta.estado sigue a la partida: 'jugando' mientras dura y 'final' cuando el juego dice que ha
  // terminado. También pone al día la sala si se recargó entre marcarla y guardar la partida (o al revés).
  function ajustarEstado() {
    if (!g) return;
    const quiere = juego().terminada(g) ? 'final' : 'jugando';
    if (estadoPuesto === quiere || sala.meta.estado === quiere) return;
    estadoPuesto = quiere;
    repo.ponerEstado(c, quiere).catch(fallo('estado'));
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
    // Mientras se reclama la partida no se aplica nada: aún no se sabe cuál es la última.
    if (!sala?.meta || parado || reclamando || (g && !juego())) return;
    const lote = [];
    let cambio = false;
    try {
      cambio = sumarLlegados();
      if (porPublicar && g) {
        porPublicar = false;
        repo.publicar(c, publico()).catch(fallo('publicar'));
        cambiado();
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
    } finally {
      // Siempre: una acción vista se guarda (y luego se borra) o, si no cambió nada, se borra ya.
      if (cambio && g) {
        guardar(lote);
        ajustarEstado();
        cambiado();
      } else lote.forEach(borrar);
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
  // Si la sala parece empezada pero no hay partida guardada (se perdió al guardar), se crea una.
  const yaEnMarcha = () => sala.publico != null || (sala.meta.estado ?? 'espera') !== 'espera';
  async function adoptarDeFuera() {
    if (!(await reclamar())) return false;
    tick();
    return true;
  }

  async function crear() {
    if (!sala?.meta) return no('pocos-equipos');
    const elegido = juego();
    if (!elegido) return no('juego-desconocido');
    if (yaEnMarcha() && (await adoptarDeFuera())) return LISTA;
    if (parado) return no('ya-empezada');
    const creada = await elegido.crear(equiposConJugadores, sala.meta.opciones ?? {}, cargar ? { cargar } : {});
    if (parado) return no('ya-empezada');
    if (g) return LISTA;
    if (yaEnMarcha() && (await adoptarDeFuera())) return LISTA;
    if (parado) return no('ya-empezada');
    if (g) return LISTA;
    if (creada.error) return no(creada.error);
    estrenar(creada.g);
    return LISTA;
  }

  // Una partida recién barajada: la sala se marca antes de guardarla.
  function estrenar(nueva) {
    g = nueva;
    g.rechazados = [];
    estadoPuesto = 'jugando';
    repo.ponerEstado(c, 'jugando').catch(fallo('estado'));
    guardar();
    cambiado();
    tick();
  }

  // { ok } o { ok: false, motivo }. Las llamadas mientras carga esperan a la misma carga.
  function empezar() {
    if (volviendo) return volviendo.then(empezar);
    if (g) return Promise.resolve(LISTA);
    if (parado) return Promise.resolve(no('ya-empezada'));
    empezando ??= crear().finally(() => { empezando = null; });
    return empezando;
  }

  /* ---------- después de la partida ---------- */
  // Revancha: otra partida, barajada de nuevo, con los equipos de la que ha terminado (en su orden, así
  // conservan el color). Los que lleguen después entran como en cualquier partida.
  async function nuevaPartida() {
    const vieja = g;
    const equipos = () => vieja.equipos.map(({ id, nombre }) => ({ id, nombre }));
    const creada = await juego().crear(equipos, sala.meta.opciones ?? {}, cargar ? { cargar } : {});
    if (parado) return no('parada');
    if (g !== vieja) return no('otra-partida');
    if (creada.error) return no(creada.error);
    estrenar(creada.g);
    return LISTA;
  }

  function revancha() {
    if (parado) return Promise.resolve(no('parada'));
    if (revanchando) return revanchando;
    if (!g || volviendo || !juego().terminada(g)) return Promise.resolve(no('no-terminada'));
    revanchando = nuevaPartida().finally(() => { revanchando = null; });
    return revanchando;
  }

  // Volver a la sala de espera: la partida guardada se borra por el mismo camino por el que se guarda (solo
  // si sigue siendo de este bucle); después, la publicada y el estado. Si falla, la partida sigue como estaba.
  async function aEspera() {
    const vieja = g;
    g = null; // mientras se borra no se aplica nada
    let borrada;
    try {
      borrada = await repo.guardarPrivadoSi(c, null, sesion);
    } catch (error) {
      if (!parado) g = vieja;
      throw error;
    }
    if (parado) return no('parada');
    if (!borrada) {
      g = vieja;
      ceder();
      return no('otra-pestana');
    }
    duenio = false;
    porPublicar = false;
    estadoPuesto = 'espera';
    yaAplicadas = new Set();
    await Promise.all([
      repo.publicar(c, null).catch(fallo('publicar')),
      repo.ponerEstado(c, 'espera').catch(fallo('estado')),
    ]);
    cambiado();
    tick();
    return LISTA;
  }

  function volverAEspera() {
    if (parado) return Promise.resolve(no('parada'));
    if (volviendo) return volviendo;
    if (!g || revanchando || !juego().terminada(g)) return Promise.resolve(no('no-terminada'));
    volviendo = aEspera().finally(() => { volviendo = null; });
    return volviendo;
  }

  /* ---------- arranque ---------- */
  // Una escucha puede avisar ya al engancharse (y hasta parar el bucle) antes de que estén todas.
  soltar = [
    repo.escucharSala(c, (s) => { sala = s; tick(); }),
    repo.escucharAcciones(c, (lista) => { acciones = lista; tick(); }),
    repo.escucharSolicitudes(c, (s) => { solicitudes = s; tick(); }),
    // Otra firma en lo guardado: otra pestaña ha empezado la partida o se la ha quedado.
    repo.escucharPrivado(c, (guardado) => {
      if (parado || reclamando || !guardado || guardado.sesion === sesion) return;
      if (duenio || !g) ceder();
    }),
  ];
  if (parado) parar();

  return {
    empezar,
    revancha,
    volverAEspera,
    accionLocal(tipo, datos = {}) {
      locales.push({ uid: null, tipo, datos });
      tick();
    },
    parar,
    g: () => g,
  };
}
