import { enviarConEnter, crearAviso } from './ui/html.js';
import { decada } from './ui/linea.js';
import { ir } from './router.js';
import { crearSala } from './online/repo.js';
import { MAX_JUGADORES } from './online/sala.js';
import { CANCIONES } from './juego-anio/canciones.js';
import { cabida } from './juego-anio/musica.js';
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

const op = (v, actual, texto) => `<md-select-option value="${v}" ${v === actual ? 'selected' : ''}><div slot="headline">${texto}</div></md-select-option>`;

// "Crear sala": las mismas opciones que "Jugar aquí", sin equipos (se forman desde los móviles).
export function montarCrear(contenedor) {
  let montada = true;
  const app = document.createElement('main');
  app.className = 'inicio crear';
  app.innerHTML = `
    <md-text-button class="volver" data-a="inicio">Volver al inicio</md-text-button>
    <h1 class="display-small">Crear sala</h1>
    <p class="title-large entrada">Este dispositivo pondrá la música y cada equipo jugará desde su móvil.</p>
    <form novalidate>
      <div class="opciones">
        <md-outlined-select name="musica" label="Música">${op('todo', 'todo', 'Todo mezclado')}${op('int', 'todo', 'Internacional')}${op('es', 'todo', 'En español y latina')}</md-outlined-select>
        <md-outlined-select name="epoca" label="Época">${op(0, 0, 'Todas')}${op(1980, 0, 'Desde los 80')}${op(2000, 0, 'Desde el 2000')}</md-outlined-select>
        <md-outlined-select name="meta" label="Cartas para ganar">${op(5, 10, '5, partida corta')}${op(7, 10, '7')}${op(10, 10, '10, partida normal')}</md-outlined-select>
      </div>
      <p class="nota cabida" aria-live="polite"></p>
      <md-filled-button type="submit">Crear sala</md-filled-button>
    </form>`;
  contenedor.replaceChildren(app);
  const avisar = crearAviso(app);
  const boton = app.querySelector('[type="submit"]');

  const valor = nombre => app.querySelector(`[name="${nombre}"]`).value;
  const opciones = () => ({ meta: valor('meta'), musica: valor('musica'), epoca: valor('epoca') });
  // Cuántos equipos caben con las opciones elegidas: solo se dice si son menos que jugadores caben en la sala
  // (con las que vienen puestas, todo mezclado y 10 cartas, caben todos).
  const nota = app.querySelector('.cabida');
  app.querySelector('.opciones').addEventListener('change', () => {
    const { vale, equipos } = cabida(CANCIONES, opciones());
    nota.textContent = vale && equipos < MAX_JUGADORES ? `Con estas opciones caben hasta ${equipos} equipos.` : '';
  });

  app.querySelector('form').addEventListener('submit', async ev => {
    ev.preventDefault();
    if (boton.disabled) return;
    // Como "Jugar aquí": una sala con la que no se puede empezar ni se crea.
    const { vale, hay, hacenFalta } = cabida(CANCIONES, opciones());
    if (!vale) return avisar(`Con esos filtros hay ${hay} canciones y hacen falta ${hacenFalta}. Elegid más música o menos cartas para ganar.`);
    boton.disabled = true;
    boton.textContent = 'Creando la sala…';
    try {
      const codigo = await crearSala({ juego: 'anio', opciones: opciones() });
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
