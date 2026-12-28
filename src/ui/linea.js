import { MAX_FICHAS } from '../juego-anio/reglas.js';
import { esc } from './html.js';

// Acentos sobre las superficies Material 3: uno por equipo y uno por década.
export const COLORES = ['#ff8a5c', '#5fd6b4', '#ff9fd0', '#8fd0ff', '#d6e35a', '#cfa8ff'];
export const DECADAS = { 1950: '#e8c39e', 1960: '#ffb05c', 1970: '#f7d154', 1980: '#ff93b8', 1990: '#7fdcc0', 2000: '#8cc8ff', 2010: '#c5b0ff', 2020: '#c9e265' };

// Hay más equipos posibles que colores (MAX_JUGADORES en solitario): a partir del séptimo se repiten.
export const color = i => `--color:${COLORES[i % COLORES.length]}`;
export const decada = y => `--decada:${DECADAS[Math.floor(y / 10) * 10] || '#fff'}`;

export const htmlFichas = n => `<span class="fichas" role="img" aria-label="${n} fichas">${Array.from({ length: MAX_FICHAS }, (_, i) => `<i class="ficha ${i < n ? 'llena' : ''}"></i>`).join('')}</span>`;

export const htmlMarcador = g => `<ul class="marcador" aria-label="Marcador">${g.equipos.map((e, i) => `
    <li class="${i === g.turno ? 'activo' : ''}" style="${color(i)}" ${i === g.turno ? 'aria-current="true"' : ''}>
      <b>${esc(e.nombre)}</b><span class="datos"><span>${e.linea.length}/${g.meta}</span>${htmlFichas(e.fichas)}</span></li>`).join('')}</ul>`;

export const htmlCarta = (c, nueva) => `<div class="carta ${nueva ? 'nueva' : ''}" style="${decada(c.year)}">
    <span class="anio">${c.year}</span><small><b>${esc(c.title)}</b>${esc(c.artist)}</small></div>`;

export function nombreHueco(linea, i) {
  if (i === 0) return `Antes de ${linea[0].year}`;
  if (i === linea.length) return `Después de ${linea[i - 1].year}`;
  return `Entre ${linea[i - 1].year} y ${linea[i].year}`;
}

// Hueco que se puede tocar, del color del equipo que juega (su índice); el elegido se ensancha con un "?".
export const huecoTocable = (linea, equipo, elegido) => (i) => `<button class="hueco ${i === elegido ? 'elegido' : ''}" style="${color(equipo)}"
  data-a="hueco" data-v="${i}" aria-pressed="${i === elegido}" aria-label="${nombreHueco(linea, i)}">${i === elegido ? '?' : '+'}</button>`;

// hueco(i) devuelve el HTML del hueco i; sin ella solo se ven las cartas.
export function htmlLinea(linea, hueco, nueva) {
  const items = [];
  linea.forEach((c, i) => {
    if (hueco) items.push(hueco(i));
    items.push(htmlCarta(c, c === nueva));
  });
  if (hueco) items.push(hueco(linea.length));
  return `<ol class="linea">${items.map(x => `<li>${x}</li>`).join('')}</ol>`;
}
