// Comparación tolerante de respuestas y sugerencias de autocompletado (funciones puras).

// Sin acentos ni signos, en minúsculas, sin "the" inicial y con las vocales largas del romaji acortadas.
export function normalizar(s) {
  return String(s ?? '')
    .normalize('NFKD').replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]/gu, ' ')
    .replace(/\s+/g, ' ').trim()
    .replace(/^the /, '')
    .replace(/o[ou](?!l)/g, 'o').replace(/uu/g, 'u'); // sin "l" en romaji: "ghoul" no cambia
}

const PARENTESIS = /\s*(\([^)]*\)|\[[^\]]*\]|（[^）]*）)/g;
// Colaboraciones ("feat. X"), "~…~" y el subtítulo final (" - …" o " -…-").
const ADORNOS = [/\s+(feat|ft)\..*$/i, /\s*[~〜～][^~〜～]*[~〜～]/g, /\s+-[^-]+-$/, /\s+[-–—]\s+.*$/];
const TEMPORADA = [/\s*[:-]?\s*\b(season|part|cour)\s*\d+$/i, /\s+\d+(st|nd|rd|th)\s+season$/i, /\s+(ii|iii|iv|2|3|4)$/i];
// Lo que sigue a ":" y un espacio ("Re:Zero" se queda entero).
const SUBTITULO = /\s*[:：]\s.*$/;
const quitar = (s, patrones) => patrones.reduce((t, patron) => t.replace(patron, ''), s).trim();

// El nombre tal cual y sus formas cortas: sin paréntesis o corchetes, sin adornos, sin temporada
// y solo con el título principal.
export function variantes(nombre) {
  const corto = quitar(nombre, [PARENTESIS]);
  const limpio = quitar(corto, ADORNOS);
  const formas = [nombre, corto, limpio, quitar(corto, TEMPORADA), quitar(limpio, TEMPORADA)];
  formas.push(quitar(quitar(limpio, [SUBTITULO]), TEMPORADA));
  return [...new Set(formas)].filter(Boolean);
}

// Levenshtein con dos filas.
export function distancia(a, b) {
  let previa = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const fila = [i];
    for (let j = 1; j <= b.length; j++) {
      fila[j] = Math.min(previa[j] + 1, fila[j - 1] + 1, previa[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previa = fila;
  }
  return previa[b.length];
}

// Faltas permitidas según la longitud del nombre normalizado.
export function tolerancia(longitud) {
  if (longitud <= 3) return 0;
  if (longitud <= 7) return 1;
  if (longitud <= 14) return 2;
  return 3;
}

const junto = (s) => s.replace(/ /g, '');
const cifras = (s) => s.replace(/\D/g, '');
const ordenado = (s) => s.split(' ').sort().join(' ');

// r y c ya normalizados: las cifras, si las hay en los dos, iguales; las faltas, con o sin espacios.
function parecidos(r, c) {
  if (cifras(r) && cifras(c) && cifras(r) !== cifras(c)) return false;
  const margen = tolerancia(c.length);
  return distancia(r, c) <= margen || distancia(junto(r), junto(c)) <= tolerancia(junto(c).length);
}

// Basta con acertar uno de los candidatos. Canción: acierta(x, [cancion]). Anime:
// acierta(x, [anime, ingles, ...sinonimos].filter(Boolean)). Artista: acierta(x, artistas, { sinOrden: true }),
// porque nombre y apellido valen en cualquier orden.
export function acierta(respuesta, candidatos, { sinOrden = false } = {}) {
  const r = normalizar(respuesta);
  if (!r) return false;
  return candidatos.flatMap(variantes).map(normalizar).some(
    (c) => c !== '' && (parecidos(r, c) || (sinOrden && parecidos(ordenado(r), ordenado(c)))),
  );
}

// Primero los que tienen una palabra que empieza por el texto; después, los que lo contienen.
export function sugerir(texto, lista, max = 6) {
  const t = normalizar(texto);
  if (t.length < 2) return [];
  const empiezan = [];
  const contienen = [];
  for (const nombre of new Set(lista)) {
    const n = normalizar(nombre);
    if (` ${n}`.includes(` ${t}`)) empiezan.push(nombre);
    else if (n.includes(t)) contienen.push(nombre);
  }
  return [...empiezan, ...contienen].slice(0, max);
}
