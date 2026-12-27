// Móvil: pide el nombre antes de entrar en la sala. entrar(nombre) lo pone quien monta la vista.
import { esc, enviarConEnter, enfocar } from '../../ui/html.js';
import { ir } from '../../router.js';

export function montarUnirse(contenedor, c, entrar) {
  const app = document.createElement('main');
  app.className = 'pantalla-movil unirse-sala';
  app.innerHTML = `
    <header>
      <h1 class="display-small">¿Cómo te llamas?</h1>
      <p class="title-large">Vas a entrar en la sala <strong class="codigo">${esc(c)}</strong>.</p>
    </header>
    <form novalidate>
      <md-outlined-text-field name="nombre" label="Tu nombre" maxlength="24" autocomplete="off"></md-outlined-text-field>
      <p class="fallo" role="alert"></p>
      <div class="acciones">
        <md-filled-button type="submit">Entrar en la sala</md-filled-button>
        <md-text-button type="button" data-a="inicio">Volver al inicio</md-text-button>
      </div>
    </form>`;
  contenedor.replaceChildren(app);

  const campo = app.querySelector('[name="nombre"]');
  const boton = app.querySelector('[type="submit"]');
  const fallo = app.querySelector('.fallo');
  campo.addEventListener('input', () => { campo.error = false; });
  enviarConEnter(app);
  app.querySelector('form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (boton.disabled) return;
    if (!campo.value.trim()) {
      campo.errorText = 'Escribe tu nombre.';
      campo.error = true;
      campo.focus();
      return;
    }
    boton.disabled = true;
    fallo.textContent = '';
    try {
      await entrar(campo.value); // si sale bien, la vista de sala cambia de pantalla
    } catch (error) {
      console.error('No se ha podido entrar en la sala', error);
      fallo.textContent = 'No has podido entrar. Comprueba la conexión y vuelve a intentarlo.';
      boton.disabled = false;
    }
  });
  app.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-a="inicio"]')) ir('#/');
  });
  enfocar(campo);
}
