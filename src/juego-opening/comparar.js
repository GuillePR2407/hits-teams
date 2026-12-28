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
const TEMPORADA = [/\s*[:-]?\s*(season|part|cour)\s*\d+$/i, /\s+\d+(st|nd|rd|th)\s+season$/i, /\s+(ii|iii|iv|2|3|4)$/i];
const sinTemporada = (s) => TEMPORADA.reduce((t, sufijo) => t.replace(sufijo, ''), s);

// El nombre tal cual, sin lo que va entre paréntesis o corchetes y sin el sufijo de temporada.
export function variantes(nombre) {
  const corto = nombre.replace(PARENTESIS, '').trim();
  return [...new Set([nombre, corto, sinTemporada(corto)])].filter(Boolean);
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

// Basta con acertar uno de los candidatos.
export function acierta(respuesta, candidatos) {
  const r = normalizar(respuesta);
  if (!r) return false;
  return candidatos.flatMap(variantes).map(normalizar).some(
    (c) => c !== '' && (distancia(r, c) <= tolerancia(c.length) || junto(r) === junto(c)),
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
