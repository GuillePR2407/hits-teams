// Reglas del juego, sin nada de pantalla. Todas las funciones modifican `g` (la partida).
var Reglas = (function () {
  'use strict';
  const MAX_FICHAS = 5;
  const FICHAS_INICIALES = 2;
  const PRECIO_CARTA = 3;

  function barajar(lista, azar = Math.random) {
    const a = lista.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(azar() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Un hueco `pos` está antes de la carta `pos` de la línea.
  function encaja(linea, pos, year) {
    const antes = linea[pos - 1];
    const despues = linea[pos];
    return (!antes || antes.year <= year) && (!despues || despues.year >= year);
  }

  function insertar(linea, carta) {
    let i = linea.findIndex(c => c.year > carta.year);
    if (i < 0) i = linea.length;
    linea.splice(i, 0, carta);
  }

  const cartasNecesarias = (equipos, meta) => equipos * meta + 10;

  function robarCarta(g) {
    if (!g.mazo.length) {
      g.mazo = barajar(g.descartes);
      g.descartes = [];
    }
    return g.mazo.pop() || null;
  }

  function crear({ equipos, meta, canciones }, azar) {
    const g = {
      equipos: equipos.map(e => ({ ...e, fichas: FICHAS_INICIALES, linea: [] })),
      meta, mazo: barajar(canciones, azar), descartes: [],
      turno: 0, ronda: 1, fase: 'colocar', carta: null,
      pos: null, retos: [], resultado: null, ganador: null,
    };
    g.equipos.forEach(e => e.linea.push(robarCarta(g)));
    g.carta = robarCarta(g);
    return g;
  }

  const activo = g => g.equipos[g.turno];

  function saltar(g) {
    if (g.fase !== 'colocar' || activo(g).fichas < 1) return false;
    activo(g).fichas--;
    g.descartes.push(g.carta);
    g.carta = robarCarta(g);
    g.pos = null;
    return true;
  }

  function comprar(g) {
    const e = activo(g);
    if (g.fase !== 'colocar' || e.fichas < PRECIO_CARTA) return null;
    const carta = robarCarta(g);
    if (!carta) return null;
    e.fichas -= PRECIO_CARTA;
    insertar(e.linea, carta);
    comprobarGanador(g);
    return carta;
  }

  function confirmar(g, pos) {
    if (g.fase !== 'colocar' || pos == null) return false;
    g.pos = pos;
    g.fase = 'retos';
    // Si nadie puede retar, se revela directamente.
    if (!g.equipos.some((e, i) => i !== g.turno && e.fichas > 0)) revelar(g);
    return true;
  }

  function retar(g, equipo, pos) {
    if (g.fase !== 'retos' || equipo === g.turno || g.equipos[equipo].fichas < 1) return false;
    if (pos === g.pos || g.retos.some(r => r.pos === pos || r.equipo === equipo)) return false;
    g.equipos[equipo].fichas--;
    g.retos.push({ equipo, pos });
    return true;
  }

  function revelar(g) {
    const linea = activo(g).linea;
    const { year } = g.carta;
    if (encaja(linea, g.pos, year)) {
      g.resultado = { tipo: 'acierto', equipo: g.turno };
      linea.splice(g.pos, 0, g.carta);
    } else {
      const reto = g.retos.find(r => encaja(linea, r.pos, year));
      if (reto) {
        g.resultado = { tipo: 'robo', equipo: reto.equipo };
        insertar(g.equipos[reto.equipo].linea, g.carta);
      } else {
        g.resultado = { tipo: 'fallo', equipo: null };
        g.descartes.push(g.carta);
      }
    }
    g.fase = 'revelada';
  }

  function siguiente(g, nombreAcertado) {
    if (g.fase !== 'revelada') return false;
    const e = activo(g);
    if (nombreAcertado) e.fichas = Math.min(MAX_FICHAS, e.fichas + 1);
    if (comprobarGanador(g)) return true;
    g.turno = (g.turno + 1) % g.equipos.length;
    if (g.turno === 0) g.ronda++;
    Object.assign(g, { fase: 'colocar', pos: null, retos: [], resultado: null, carta: robarCarta(g) });
    return true;
  }

  function comprobarGanador(g) {
    const i = g.equipos.findIndex(e => e.linea.length >= g.meta);
    if (i < 0) return false;
    g.ganador = i;
    g.fase = 'final';
    return true;
  }

  return { MAX_FICHAS, PRECIO_CARTA, barajar, encaja, insertar, cartasNecesarias, crear, activo, saltar, comprar, confirmar, retar, revelar, siguiente };
})();
if (typeof module !== 'undefined') module.exports = Reglas;
