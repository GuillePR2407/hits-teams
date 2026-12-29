import { enviarConEnter, crearAviso } from './ui/html.js';
import { decada } from './ui/linea.js';
import { ir } from './router.js';
import { crearSala } from './online/repo.js';
import { MAX_JUGADORES } from './online/sala.js';
import { CANCIONES } from './juego-anio/canciones.js';
import { cabida } from './juego-anio/musica.js';
import {
  CANCIONES_POR_DEFECTO, DESDE_POR_DEFECTO, INICIOS, INICIO_POR_DEFECTO, MODOS, MODO_POR_DEFECTO, OPCIONES_CANCIONES,
  POPULARIDADES, POPULARIDAD_POR_DEFECTO, TIPOS, TIPOS_POR_DEFECTO, opcionesValidas,
} from './juego-opening/reglas.js';
import { AÑO_ACTUAL, AÑO_MIN, contarFranquicias } from './juego-opening/filtros.js';
import { cargarIndice } from './juego-opening/catalogo.js';
import { NOMBRE_INICIO, NOMBRE_POPULARIDAD, NOMBRE_TIPOS, textoSeleccion } from './ui/opening.js';
import './inicio.css';

// Una línea de muestra: dice de un vistazo de qué va el juego.
const MUESTRA = [1965, 1978, 1984, 1997, 2008, 2021];

export function montarInicio(contenedor) {
  const app = document.createElement('main');
  app.className = 'inicio';
  app.innerHTML = `
    <header>
      <h1 class="display-large">¿De qué año es?</h1>
      <ol class="muestra" aria-hidden="true">${MUESTRA.map(y => `<li style="${decada(y)}">${y}</li>`).join('')}</ol>
      <p class="title-large entrada">Escuchad la canción y colocadla en vuestra línea de tiempo. Gana el primer equipo que complete la suya.</p>
    </header>
    <section class="modo" aria-labelledby="t-sala">
      <h2 id="t-sala" class="headline-small">Con móviles</h2>
      <p class="nota">Una pantalla pone la música y cada equipo juega desde su móvil.</p>
      <md-filled-button data-a="crear">Crear sala</md-filled-button>
      <form class="unirse" novalidate>
        <md-outlined-text-field name="codigo" label="Código de sala" maxlength="4" autocomplete="off"
          autocapitalize="characters" spellcheck="false" supporting-text="4 letras"></md-outlined-text-field>
        <md-outlined-button type="submit">Unirse con código</md-outlined-button>
      </form>
    </section>
    <section class="modo" aria-labelledby="t-aqui">
      <h2 id="t-aqui" class="headline-small">En este dispositivo</h2>
      <p class="nota">Un solo dispositivo para todos: un portátil, la tele o un móvil que se va pasando.</p>
      <md-filled-tonal-button data-a="aqui">Jugar aquí</md-filled-tonal-button>
    </section>`;
  contenedor.replaceChildren(app);

  const campo = app.querySelector('[name="codigo"]');
  campo.addEventListener('input', () => {
    campo.value = campo.value.toUpperCase().replace(/[^A-Z]/g, '');
    campo.error = false;
  });
  enviarConEnter(app);
  app.querySelector('.unirse').addEventListener('submit', ev => {
    ev.preventDefault();
    if (/^[A-Z]{4}$/.test(campo.value)) return ir(`#/sala/${campo.value}`);
    campo.errorText = 'El código son 4 letras.';
    campo.error = true;
    campo.focus();
  });
  app.addEventListener('click', ev => {
    const a = ev.target.closest('[data-a]')?.dataset.a;
    if (a === 'crear') ir('#/crear');
    else if (a === 'aqui') ir('#/aqui');
  });
}

const op = (v, actual, texto, apoyo = '') => `<md-select-option value="${v}" ${v === actual ? 'selected' : ''}><div slot="headline">${texto}</div>${apoyo ? `<div slot="supporting-text">${apoyo}</div>` : ''}</md-select-option>`;

const APOYO_MODO = { hablada: 'En persona: se responde en voz alta', escrita: 'En Discord: se escribe en el móvil' };
const NOMBRE_MODO_CORTO = { hablada: 'Hablada', escrita: 'Escrita' };
const ANIOS = Array.from({ length: AÑO_ACTUAL - AÑO_MIN + 1 }, (_, i) => AÑO_MIN + i);
const anios = actual => ANIOS.map(a => op(a, actual, a)).join('');
const deNombres = (lista, nombres, actual) => lista.map(v => op(v, actual, nombres[v])).join('');
const ENTRADA = {
  anio: 'Este dispositivo pondrá la música y cada equipo jugará desde su móvil.',
  opening: 'Este dispositivo pondrá la música y cada uno jugará desde su móvil.',
};

// "Crear sala": se elige el juego y sus opciones. Las del año son las de "Jugar aquí", sin equipos (se forman
// desde los móviles).
export function montarCrear(contenedor) {
  let montada = true;
  const app = document.createElement('main');
  app.className = 'inicio crear';
  app.innerHTML = `
    <md-text-button class="volver" data-a="inicio">Volver al inicio</md-text-button>
    <h1 class="display-small">Crear sala</h1>
    <p class="title-large entrada">${ENTRADA.anio}</p>
    <form novalidate>
      <div class="opciones">
        <md-outlined-select name="juego" label="Juego">${op('anio', 'anio', '¿De qué año es?')}${op('opening', 'anio', 'Adivina el opening')}</md-outlined-select>
      </div>
      <div class="opciones opciones-anio">
        <md-outlined-select name="musica" label="Música">${op('todo', 'todo', 'Todo mezclado')}${op('int', 'todo', 'Internacional')}${op('es', 'todo', 'En español y latina')}</md-outlined-select>
        <md-outlined-select name="epoca" label="Época">${op(0, 0, 'Todas')}${op(1980, 0, 'Desde los 80')}${op(2000, 0, 'Desde el 2000')}</md-outlined-select>
        <md-outlined-select name="meta" label="Cartas para ganar">${op(5, 10, '5, partida corta')}${op(7, 10, '7')}${op(10, 10, '10, partida normal')}</md-outlined-select>
      </div>
      <div class="opciones opciones-opening" hidden>
        <md-outlined-select name="canciones" label="Número de canciones">${OPCIONES_CANCIONES.map((n) => op(n, CANCIONES_POR_DEFECTO, n)).join('')}</md-outlined-select>
        <md-outlined-select name="modo" label="Respuesta">${MODOS.map((m) => op(m, MODO_POR_DEFECTO, NOMBRE_MODO_CORTO[m], APOYO_MODO[m])).join('')}</md-outlined-select>
        <div class="anios" role="group" aria-label="Años">
          <md-outlined-select name="desde" label="Desde">${anios(DESDE_POR_DEFECTO)}</md-outlined-select>
          <md-outlined-select name="hasta" label="Hasta">${anios(AÑO_ACTUAL)}</md-outlined-select>
        </div>
        <md-outlined-select name="tipos" label="Canciones">${deNombres(TIPOS, NOMBRE_TIPOS, TIPOS_POR_DEFECTO)}</md-outlined-select>
        <md-outlined-select name="popularidad" label="Popularidad">${deNombres(POPULARIDADES, NOMBRE_POPULARIDAD, POPULARIDAD_POR_DEFECTO)}</md-outlined-select>
        <md-outlined-select name="inicio" label="Inicio">${deNombres(INICIOS, NOMBRE_INICIO, INICIO_POR_DEFECTO)}</md-outlined-select>
      </div>
      <p class="nota cabida" aria-live="polite"></p>
      <md-filled-button type="submit">Crear sala</md-filled-button>
    </form>`;
  contenedor.replaceChildren(app);
  const avisar = crearAviso(app);
  const boton = app.querySelector('[type="submit"]');

  const valor = nombre => app.querySelector(`[name="${nombre}"]`).value;
  const juego = () => valor('juego');
  const opciones = () => ({ meta: valor('meta'), musica: valor('musica'), epoca: valor('epoca') });
  const opcionesOpening = () => opcionesValidas({
    canciones: valor('canciones'), modo: valor('modo'), desde: valor('desde'), hasta: valor('hasta'),
    tipos: valor('tipos'), popularidad: valor('popularidad'), inicio: valor('inicio'),
  });
  const nota = app.querySelector('.cabida');
  const entrada = app.querySelector('.entrada');
  // Cuántos equipos caben con las opciones elegidas: solo se dice si son menos que jugadores caben en la sala
  // (con las que vienen puestas, todo mezclado y 10 cartas, caben todos).
  const notaAnio = () => {
    const { vale, equipos } = cabida(CANCIONES, opciones());
    nota.textContent = vale && equipos < MAX_JUGADORES ? `Con estas opciones caben hasta ${equipos} equipos.` : '';
  };
  // El opening cuenta los animes con el índice, que se descarga aparte y una sola vez. Si no carga, la
  // selección es null y se deja crear la sala: el anfitrión no empieza con menos de MIN_OPENINGS (5) y, con
  // 5 o más pero menos que canciones, la partida simplemente es más corta. El siguiente cambio lo reintenta.
  let indice;
  const seleccion = async () => {
    indice ??= cargarIndice().catch(error => {
      console.error('No se ha podido cargar el índice de openings', error);
      indice = undefined;
      return null;
    });
    const cargado = await indice;
    if (!cargado) return null;
    const o = opcionesOpening();
    return textoSeleccion(contarFranquicias(cargado, o), o.canciones);
  };
  const notaOpening = async () => {
    const s = await seleccion();
    if (montada && juego() === 'opening') nota.textContent = s?.texto ?? '';
  };
  // Solo se ven las opciones del juego elegido, y la nota es la de ese juego.
  app.querySelector('[name="juego"]').addEventListener('change', () => {
    const anio = juego() === 'anio';
    app.querySelector('.opciones-anio').hidden = !anio;
    app.querySelector('.opciones-opening').hidden = anio;
    entrada.textContent = ENTRADA[anio ? 'anio' : 'opening'];
    if (anio) notaAnio();
    else notaOpening();
  });
  app.querySelector('.opciones-anio').addEventListener('change', notaAnio);
  app.querySelector('.opciones-opening').addEventListener('change', notaOpening);

  app.querySelector('form').addEventListener('submit', async ev => {
    ev.preventDefault();
    if (boton.disabled) return;
    // Como "Jugar aquí": una sala con la que no se puede empezar ni se crea. En el opening, si no hay tantos
    // animes como canciones (se espera al índice si aún no ha llegado).
    const anio = juego() === 'anio';
    const { vale, hay, hacenFalta } = anio ? cabida(CANCIONES, opciones()) : { vale: true };
    if (!vale) return avisar(`Con esos filtros hay ${hay} canciones y hacen falta ${hacenFalta}. Elegid más música o menos cartas para ganar.`);
    boton.disabled = true;
    boton.textContent = 'Creando la sala…';
    try {
      const s = anio ? null : await seleccion();
      if (!montada) return; // «Volver al inicio» mientras llegaba el índice: no se crea la sala
      if (s && !s.vale) {
        boton.disabled = false;
        boton.textContent = 'Crear sala';
        return avisar(s.texto);
      }
      const codigo = await crearSala(anio ? { juego: 'anio', opciones: opciones() } : { juego: 'opening', opciones: opcionesOpening() });
      if (montada) ir(`#/sala/${codigo}`);
    } catch (error) {
      console.error('No se ha podido crear la sala', error);
      boton.disabled = false;
      boton.textContent = 'Crear sala';
      avisar('No se ha podido crear la sala. Comprueba la conexión y vuelve a intentarlo.');
    }
  });
  app.addEventListener('click', ev => {
    if (ev.target.closest('[data-a="inicio"]')) ir('#/');
  });
  return () => { montada = false; };
}
