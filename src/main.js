// Componentes Material Web: uno a uno, solo los que se usan.
import '@material/web/button/filled-button.js';
import '@material/web/button/filled-tonal-button.js';
import '@material/web/button/outlined-button.js';
import '@material/web/button/text-button.js';
import '@material/web/textfield/outlined-text-field.js';
import '@material/web/select/outlined-select.js';
import '@material/web/select/select-option.js';
import '@material/web/chips/chip-set.js';
import '@material/web/chips/filter-chip.js';
import '@material/web/slider/slider.js';
import { aplicarTema } from './tema/tema.js';
import { arrancarRouter } from './router.js';
import { montarInicio, montarCrear } from './inicio.js';
import { montarAqui } from './local/aqui.js';
import { montarSala } from './online/vista-sala.js';

aplicarTema();
arrancarRouter(document.getElementById('app'), {
  inicio: montarInicio,
  aqui: montarAqui,
  crear: montarCrear,
  unirse: montarInicio,
  sala: montarSala,
});
