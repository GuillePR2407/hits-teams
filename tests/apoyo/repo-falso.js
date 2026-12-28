// Repositorio en memoria para probar el bucle del anfitrión, y lo que lo acompaña.
export const C = 'ABCD';
export const TOKEN = 'token-del-mando';
const opciones = { meta: 5, musica: 'todo', epoca: '0' };
export const clon = (x) => (x == null ? x : structuredClone(x));
export const esperar = () => new Promise((ok) => setTimeout(ok));

export const salaBase = () => ({
  meta: { anfitrion: 'host', mandos: { m1: true }, juego: 'anio', opciones, estado: 'espera' },
  equipos: { ea: { nombre: 'Azules' }, eb: { nombre: 'Rojos' }, ev: { nombre: 'Amarillos' } },
  jugadores: {
    u1: { nombre: 'Ana', equipo: 'ea', conectado: true },
    u2: { nombre: 'Leo', equipo: 'ea', conectado: true },
    u3: { nombre: 'Eva', equipo: 'eb', conectado: true },
    m1: { nombre: 'Mando', conectado: true },
    ux: { nombre: 'Ian', equipo: 'fantasma', conectado: true }, // su equipo no existe
  },
  publico: null,
});

// Repositorio en memoria con las funciones de repo.js que usa el anfitrión. Como Firebase, avisa a
// todas las escuchas en cuanto se escribe, también dentro del propio bucle. Varios bucles pueden
// compartirlo (varias pestañas).
// salaTarde: escucharSala avisa la primera vez más tarde, como en Firebase (espera a todos los hijos).
// privadoTarde: los avisos de privado se quedan en cola hasta entregarPrivado(), como una red lenta.
// Las transacciones sobre privado se resuelven en el "servidor" (este objeto) en el momento de la llamada.
export function repoFalso({ estado = null, sala = salaBase(), salaTarde = false, privadoTarde = false } = {}) {
  const oyentes = { sala: new Set(), acciones: new Set(), solicitudes: new Set(), privado: new Set() };
  const valor = {
    sala: () => clon(r.sala),
    acciones: () => [...r.acciones],
    solicitudes: () => ({ ...r.solicitudes }),
    privado: () => clon(r.estado),
  };
  const enCola = [];
  const avisarYa = (tipo) => [...oyentes[tipo]].forEach((cb) => cb(valor[tipo]()));
  const avisar = (tipo) => {
    if (tipo === 'privado' && r.privadoTarde) {
      const v = valor.privado();
      enCola.push(() => [...oyentes.privado].forEach((cb) => cb(clon(v))));
    } else avisarYa(tipo);
  };
  const escuchar = (tipo) => (_, cb) => {
    oyentes[tipo].add(cb);
    if (tipo === 'sala' && salaTarde) setTimeout(() => oyentes.sala.has(cb) && cb(valor.sala()));
    else cb(valor[tipo]());
    return () => oyentes[tipo].delete(cb);
  };
  const falla = (nombre) => {
    if (r.fallar.has(nombre)) throw new Error(`falla ${nombre}`);
  };
  let n = 0;
  const r = {
    sala, estado: clon(estado), acciones: [], solicitudes: {}, fallar: new Set(), privadoTarde,
    entregarPrivado: () => enCola.splice(0).forEach((f) => f()),
    borrarTarde: false, borradosEnCola: [],
    confirmarBorrados: () => r.borradosEnCola.splice(0).forEach((ok) => ok()),
    orden: [], rechazadas: [], reclamos: [], publicados: [], privados: [], mandos: [], expulsados: [], estados: [], borradas: [], solicitudesBorradas: [],
    leerPrivado: async () => ({ estado: clon(r.estado), tokenMando: TOKEN }),
    escucharSala: escuchar('sala'),
    escucharAcciones: escuchar('acciones'),
    escucharSolicitudes: escuchar('solicitudes'),
    escucharPrivado: escuchar('privado'),
    guardarPrivadoSi: async (_, g, sesion) => {
      falla('guardarPrivado');
      if (r.estado && r.estado.sesion !== sesion) {
        r.rechazadas.push(clon(g));
        return false;
      }
      r.orden.push('privado');
      r.privados.push(clon(g));
      r.estado = clon(g);
      avisar('privado');
      return true;
    },
    reclamarPrivado: async (_, sesion) => {
      if (!r.estado) return null;
      r.estado = { ...clon(r.estado), sesion };
      r.reclamos.push(sesion);
      avisar('privado');
      return clon(r.estado);
    },
    publicar: async (_, p) => {
      falla('publicar');
      r.orden.push('publico');
      r.publicados.push(clon(p));
      r.sala.publico = clon(p);
      avisar('sala');
    },
    ponerEstado: async (_, e) => {
      r.orden.push('estado');
      r.estados.push(e);
      r.sala.meta.estado = e;
      avisar('sala');
    },
    anadirMando: async (_, uid) => { r.mandos.push(uid); },
    expulsar: async (_, uid) => {
      r.expulsados.push(uid);
      r.cambiarSala((s) => {
        delete s.jugadores[uid];
        delete s.meta.mandos?.[uid];
      });
    },
    borrarAccion: async (_, key) => {
      if (r.borrarTarde) await new Promise((ok) => r.borradosEnCola.push(ok)); // sin confirmar aún
      r.orden.push('borrar');
      r.borradas.push(key);
      r.acciones = r.acciones.filter((a) => a.key !== key);
      avisar('acciones');
    },
    borrarSolicitud: async (_, uid) => {
      r.solicitudesBorradas.push(uid);
      delete r.solicitudes[uid];
      avisar('solicitudes');
    },
    // Lo que harían los móviles
    enviar(...lista) {
      // [uid, tipo, datos, hora]: la hora (opcional) es la que el móvil pone en la acción.
      for (const [uid, tipo, datos = {}, hora] of lista) {
        r.acciones.push({ key: `k${String(n++).padStart(3, '0')}`, uid, tipo, datos, ...(hora != null && { hora }) });
      }
      avisar('acciones');
      return esperar(); // lo que hace el bucle después de guardar va en otra vuelta
    },
    cambiarSala(cambio) {
      cambio(r.sala);
      avisar('sala');
      return esperar();
    },
    pedirMando(uid, token) {
      r.solicitudes[uid] = token;
      avisar('solicitudes');
      return esperar();
    },
    escuchando: () => Object.values(oyentes).some((s) => s.size > 0),
    ultimoPublico: () => r.publicados.at(-1),
  };
  return r;
}
