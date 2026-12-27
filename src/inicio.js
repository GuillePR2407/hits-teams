import { esc, enviarConEnter } from './ui/html.js';
import { decada } from './ui/linea.js';
import { ir } from './router.js';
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

// Hasta que lleguen las salas online (Task 7), crear, unirse y sala muestran esto.
export function montarProximamente(contenedor, ruta) {
  const app = document.createElement('main');
  app.className = 'inicio proximamente';
  app.innerHTML = `
    <h1 class="display-small">Próximamente</h1>
    <p class="title-large entrada">${ruta.codigo ? `La sala ${esc(ruta.codigo)} aún no se puede abrir. ` : ''}Las salas online están en camino. Mientras tanto, podéis jugar en este dispositivo.</p>
    <div class="acciones">
      <md-filled-button data-a="aqui">Jugar aquí</md-filled-button>
      <md-text-button data-a="inicio">Volver al inicio</md-text-button>
    </div>`;
  contenedor.replaceChildren(app);
  app.addEventListener('click', ev => {
    const a = ev.target.closest('[data-a]')?.dataset.a;
    if (a === 'aqui') ir('#/aqui');
    else if (a === 'inicio') ir('#/');
  });
}
