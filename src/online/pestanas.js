// Pestañas del mismo navegador en una sala: la pantalla abierta se anuncia por un BroadcastChannel, y una
// pestaña nueva pregunta antes de arrancar otro anfitrión. Sin BroadcastChannel no hay nada que preguntar.
export const ESPERA_PANTALLA_MS = 300;

const nombre = (c) => `hits-teams-sala-${c}`;
const abrirCanal = (c, Canal) => {
  const Clase = Canal ?? globalThis.BroadcastChannel;
  return typeof Clase === 'function' ? new Clase(nombre(c)) : null;
};

// La pantalla contesta a quien pregunta y deja la sala si otra pestaña se la pide. Devuelve cómo soltarlo.
export function anunciarPantalla(c, { alCeder = () => {}, Canal } = {}) {
  const canal = abrirCanal(c, Canal);
  if (!canal) return () => {};
  canal.onmessage = ({ data }) => {
    if (data?.tipo === 'hay') canal.postMessage({ tipo: 'aqui' });
    else if (data?.tipo === 'ceder') alCeder();
  };
  return () => {
    canal.onmessage = null;
    canal.close();
  };
}

export function hayOtraPantalla(c, { esperaMs = ESPERA_PANTALLA_MS, Canal } = {}) {
  const canal = abrirCanal(c, Canal);
  if (!canal) return Promise.resolve(false);
  return new Promise((ok) => {
    const acabar = (si) => {
      clearTimeout(espera);
      canal.onmessage = null;
      canal.close();
      ok(si);
    };
    const espera = setTimeout(() => acabar(false), esperaMs);
    canal.onmessage = ({ data }) => { if (data?.tipo === 'aqui') acabar(true); };
    canal.postMessage({ tipo: 'hay' });
  });
}

export function pedirPantalla(c, { Canal } = {}) {
  const canal = abrirCanal(c, Canal);
  if (!canal) return;
  canal.postMessage({ tipo: 'ceder' });
  canal.close();
}

export function htmlOtraPestana() {
  return `
      <h1 class="headline-large">Esta sala está abierta en otra pestaña</h1>
      <p class="nota">Solo una pantalla puede llevar la partida.</p>
      <p class="nota">Para jugar desde este ordenador, entra como un jugador más.</p>
      <div class="acciones">
        <md-filled-button data-a="usar">Usar esta pestaña</md-filled-button>
        <md-filled-tonal-button data-a="jugar">Jugar en esta pestaña</md-filled-tonal-button>
        <md-filled-tonal-button data-a="inicio">Volver al inicio</md-filled-tonal-button>
      </div>`;
}
