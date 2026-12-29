// Bucle del anfitrión: la pantalla de sala es la única que cambia la partida. Los móviles dejan
// acciones; aquí se aplican una a una en orden, se borran y se publica el resultado. La partida
// completa se guarda en privado para seguir donde estaba si se recarga la pantalla.
//
// El juego concreto (quién participa, reglas, canciones, qué se publica, qué pasa con el tiempo) lo pone un
// adaptador de juegos/, según meta.juego. Un participante es { id, nombre }: un equipo o un jugador.
//
// Varias pestañas: cada bucle firma lo que guarda con su `sesion`. Guardar es una transacción que solo
// escribe si la partida sigue siendo de este bucle, y reclamarla (al recargar o al "Usar esta pestaña")
// es otra que se queda con lo que haya en el servidor en ese momento. Así ninguna pestaña pisa lo que
// otra ya ha guardado, y una acción solo se borra cuando lo que la aplica está guardado.
import { JUEGOS } from './juegos/index.js';
import { esMando } from './sala.js';

const LISTA = { ok: true };
const no = (motivo) => ({ ok: false, motivo });
const REINTENTAR_MS = 2000;
const RELOJ_MS = 100;
// El reloj en la hora del servidor. desfase: lo que va adelantado (repo.desfaseServidor()). unref (solo en
// Node): un bucle que no se para no deja vivo el proceso de las pruebas.
export function relojServidor(desfase) {
  return {
    ahora: () => Date.now() + desfase,
    cada: (ms, fn) => {
      const t = setInterval(fn, ms);
      t?.unref?.();
      return () => clearInterval(t);
    },
  };
}
const RELOJ = relojServidor(0);
// Firebase aborta así una transacción enviada si se corta la conexión: puede haberse guardado o no.
const esCorte = (error) => error?.message === 'disconnect';

// `repo` se inyecta (repo.js o uno falso en las pruebas); `cargar`, para no ir a iTunes en las pruebas.
// alFallar(error, que): una escritura o una acción ha fallado; con que 'empezar', error.motivo dice por qué no
// ha empezado (si no, es un error). alOtraPestana(): otra pestaña lleva la sala. alEmpezando(si): empieza o
// deja de cargar la partida, la empiece la pantalla o un mando. reintentarMs: tras un corte, cuándo guardar otra vez.
// reloj: { ahora(), cada(ms, fn) → soltar }, la hora y el paso del tiempo (uno falso en las pruebas).
export async function arrancarAnfitrion(c, repo, {
  alCambiar = () => {}, alFallar = () => {}, alOtraPestana = () => {}, alEmpezando = () => {}, cargar, juegos = JUEGOS,
  reintentarMs = REINTENTAR_MS, reloj = RELOJ,
} = {}) {
  const sesion = crypto.randomUUID();
  let g = null;
  let duenio = false; // lo guardado en privado lleva la firma de este bucle
  let reclamando = false;
  let porPublicar = false; // partida adoptada: falta publicarla
  let yaAplicadas = new Set(); // `procesadas` de la partida adoptada
  const sinBorrar = new Set(); // acciones aplicadas y guardadas cuyo borrado aún no se ha confirmado
  const sinGuardar = new Set(); // acciones aplicadas en g cuyo guardado aún no se ha confirmado
  let reintento = null; // el guardado que espera tras un corte
  const vistas = new Set(); // acciones ya atendidas: hasta que se borran, siguen llegando
  const concedidos = new Set(); // mandos ya dados en esta visita
  const locales = []; // acciones de la propia pantalla
  let sala = null;
  let acciones = [];
  let solicitudes = {};
  let empezando = null;
  let revanchando = null;
  let volviendo = null;
  let estadoEnVuelo = null; // el meta.estado que este bucle está escribiendo
  let limpiando = false;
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
    clearTimeout(reintento);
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

  /* ---------- guardar ---------- */
  const publico = () => structuredClone({ ...juego().aPublico(g), rechazados: g.rechazados });

  function borrar(key) {
    sinBorrar.add(key);
    repo.borrarAccion(c, key).then(() => sinBorrar.delete(key), fallo('borrar-accion'));
  }

  // Primero se guarda; solo si se ha guardado se publica y se borran las acciones. Si otra pestaña se ha
  // quedado la partida, no se escribe nada y las acciones quedan para ella.
  // procesadas lleva todo lo aplicado en g que aún no se ha borrado: también lo de un guardado que no se ha
  // confirmado, porque g ya lo lleva. Así cualquier guardado que entre es coherente, aunque otro anterior no.
  function guardar(lote = []) {
    lote.forEach((key) => sinGuardar.add(key));
    const estas = [...sinGuardar];
    const procesadas = [...new Set([...sinBorrar, ...estas])];
    const visible = publico(); // ahora: g sigue cambiando mientras se guarda
    repo.guardarPrivadoSi(c, { ...g, procesadas, sesion }, sesion).then((guardada) => {
      if (parado) return;
      if (!guardada) return ceder();
      duenio = true;
      repo.publicar(c, visible).catch(fallo('publicar'));
      estas.filter((key) => sinGuardar.delete(key)).forEach(borrar);
    }, (error) => {
      // Sin borrar: tras un corte se vuelve a guardar g; si no, al recargar se aplican sobre lo último guardado.
      if (esCorte(error) && !parado) reintentar(error);
      else fallo('guardar')(error);
    });
  }

  // Tras un corte se vuelve a guardar la partida tal como está ahora: si la de antes sí se guardó, esta la
  // incluye. Firebase espera a tener conexión para enviarla; si se vuelve a cortar, se repite.
  // Con una revancha en vuelo se espera otra vuelta: guardar ahora la partida vieja pisaría a la nueva, que
  // ya está enviada. Si la revancha sale, se guarda la nueva (lleva sinGuardar); si no, la vieja.
  function reintentar(error) {
    if (reintento) return;
    avisar(alFallar, error, 'conexion');
    const otraVuelta = () => {
      reintento = null;
      if (parado || !g) return;
      if (revanchando) reintento = setTimeout(otraVuelta, reintentarMs);
      else guardar();
    };
    reintento = setTimeout(otraVuelta, reintentarMs);
  }

  function ponerEstado(estado) {
    estadoEnVuelo = estado;
    return repo.ponerEstado(c, estado).catch(fallo('estado')).finally(() => {
      if (estadoEnVuelo === estado) estadoEnVuelo = null;
    });
  }

  // meta.estado sigue a la partida: 'jugando' mientras dura y 'final' cuando el juego dice que ha
  // terminado. Se compara con lo que hay en la sala: también la pone al día si se recargó entre marcarla y
  // guardar la partida (o al revés), o si otro la ha cambiado.
  function ajustarEstado() {
    if (!g) return;
    const quiere = juego().terminada(g) ? 'final' : 'jugando';
    if (sala.meta.estado === quiere || estadoEnVuelo === quiere) return;
    ponerEstado(quiere);
  }

  // Sin partida, una sala en 'final' es una vuelta a la sala de espera a medias (se recargó tras borrar la
  // partida guardada): se termina. Solo si lo guardado sigue vacío o es de este bucle, por el mismo camino
  // que guardar. Una sala en 'jugando' sin partida no se toca: puede ser otra pestaña que la está creando.
  function terminarVuelta() {
    if (g || limpiando || empezando || volviendo || sala.meta.estado !== 'final') return;
    limpiando = true;
    repo.guardarPrivadoSi(c, null, sesion)
      .then((vacia) => (vacia && !parado && !g && !empezando ? dejarEnEspera() : null), fallo('estado'))
      .finally(() => { limpiando = false; });
  }

  // Primero lo publicado y después el estado: si se recarga entre medias, la sala sigue en 'final'.
  async function dejarEnEspera() {
    await repo.publicar(c, null).catch(fallo('publicar'));
    await ponerEstado('espera');
  }

  /* ---------- lo que cambia la partida ---------- */
  // Participantes que ya no están en la sala: el juego los saca, si sabe (quitarSalidos). Los que aparecen
  // con la partida empezada van al final. Si no caben, van a `rechazados` (es público) para que sepan por
  // qué no entran. No se reintenta: no van a caber luego.
  function sumarLlegados() {
    if (!g || juego().terminada(g)) return false;
    const lista = juego().participantes(sala);
    let cambio = juego().quitarSalidos?.(g, lista.map((p) => p.id)) === true;
    for (const p of lista) {
      if (juego().tiene(g, p.id) || g.rechazados.includes(p.id)) continue;
      if (juego().sumar(g, p) !== true) g.rechazados.push(p.id);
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
  function aplicar({ uid, tipo, datos, hora }, local = false) {
    if (!local && !sala.jugadores?.[uid]) return false;
    const mando = local || esMando(sala.meta, uid);
    const d = datos ?? {};
    if (tipo === 'empezar') {
      if (mando) empezarDesdeMando();
      return false;
    }
    if (tipo === 'expulsar') {
      if (mando) expulsar(d.uid);
      return false;
    }
    if (!g) return false;
    return juego().procesar(g, { uid, tipo, datos: d, hora }, { equipoDe, esMando: mando, ahora: reloj.ahora() }).ok;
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
        repo.anadirMando(c, uid).catch((error) => {
          concedidos.delete(uid); // si lo vuelve a pedir, se intenta otra vez
          fallo('mando')(error);
        });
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
      terminarVuelta();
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

  // El reloj: el juego que lo necesita (alPasarTiempo) cambia g al pasar el tiempo, y se guarda por el
  // mismo camino que una acción. No mientras se reclama la partida, ni con la partida terminada: durante una
  // revancha, guardar la vieja pisaría a la nueva, cuya transacción va antes. Un fallo se avisa una vez por
  // error, no en cada vuelta.
  let falloReloj = null;
  function pasarTiempo() {
    if (!g || parado || reclamando || revanchando || !juego()?.alPasarTiempo || juego().terminada(g)) return;
    try {
      const cambio = juego().alPasarTiempo(g, reloj.ahora());
      falloReloj = null;
      if (cambio !== true) return;
    } catch (error) {
      if (error?.message !== falloReloj) fallo('reloj')(error);
      falloReloj = error?.message;
      return;
    }
    guardar();
    ajustarEstado();
    cambiado();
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
    const creada = await elegido.crear(() => elegido.participantes(sala), sala.meta.opciones ?? {}, cargar ? { cargar } : {});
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
    ponerEstado('jugando');
    guardar();
    cambiado();
    tick();
  }

  // { ok } o { ok: false, motivo }. Las llamadas mientras carga esperan a la misma carga.
  function empezar() {
    if (volviendo) return volviendo.then(empezar);
    if (g) return Promise.resolve(LISTA);
    if (parado) return Promise.resolve(no('ya-empezada'));
    if (!empezando) {
      empezando = crear().finally(() => {
        empezando = null;
        if (!parado) avisar(alEmpezando, false);
      });
      avisar(alEmpezando, true);
    }
    return empezando;
  }

  // Un mando no ve la respuesta de empezar: si no empieza, se dice por qué en la pantalla.
  function empezarDesdeMando() {
    empezar().then(({ ok, motivo }) => {
      if (!ok) fallo('empezar')(Object.assign(new Error(`No empieza: ${motivo}`), { motivo }));
    }, fallo('empezar'));
  }

  /* ---------- después de la partida ---------- */
  // Revancha: otra partida, barajada de nuevo, con los participantes de la que ha terminado (en su orden, así
  // conservan el color). Los que lleguen después entran como en cualquier partida.
  // Hasta que la nueva no está guardada (sigue siendo de este bucle), ni se cambia la sala ni se pinta.
  async function nuevaPartida() {
    const vieja = g;
    const lista = juego().participantesDe(vieja);
    const creada = await juego().crear(() => lista, sala.meta.opciones ?? {}, cargar ? { cargar } : {});
    if (parado) return no('parada');
    if (g !== vieja) return no('otra-partida');
    if (creada.error) return no(creada.error);
    const nueva = Object.assign(creada.g, { rechazados: [] });
    const guardada = await repo.guardarPrivadoSi(c, { ...nueva, procesadas: [...new Set([...sinBorrar, ...sinGuardar])], sesion }, sesion);
    if (parado) return no('parada');
    if (!guardada) {
      ceder();
      return no('otra-pestana');
    }
    if (g !== vieja) return no('otra-partida');
    g = nueva;
    duenio = true;
    ajustarEstado();
    repo.publicar(c, publico()).catch(fallo('publicar'));
    cambiado();
    tick();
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
    yaAplicadas = new Set();
    await dejarEnEspera();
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
    reloj.cada(RELOJ_MS, pasarTiempo),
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
    ahora: () => reloj.ahora(),
  };
}
