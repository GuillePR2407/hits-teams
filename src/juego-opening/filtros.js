// Filtros del catálogo de openings: años, tipos de canción y popularidad. Puro y sin import.meta.glob,
// porque también lo importa el generador en Node.

export const AÑO_MIN = 1980;
export const AÑO_ACTUAL = new Date().getFullYear();
export const TIPOS_DE = { op: ['OP'], 'op-ed': ['OP', 'ED'], ed: ['ED'] };

export function esConocido(o) {
  return o.puesto <= (o.anio >= 2000 ? 12 : 8);
}

export function cumpleFiltros(o, { desde, hasta, tipos, popularidad }) {
  return o.anio >= desde && o.anio <= hasta && (TIPOS_DE[tipos] ?? []).includes(o.tipo)
    && (popularidad === 'todos' || esConocido(o));
}

// Franquicias distintas en todo el rango (una franquicia que sale en varios años cuenta una vez).
export function contarFranquicias(indice, { desde, hasta, tipos, popularidad }) {
  const vistas = new Set();
  for (const [anio, porTipo] of Object.entries(indice?.anios ?? {})) {
    if (Number(anio) < desde || Number(anio) > hasta) continue;
    for (const tipo of TIPOS_DE[tipos] ?? []) {
      const g = porTipo[tipo];
      if (!g) continue;
      g.conocidos.forEach((i) => vistas.add(i));
      if (popularidad === 'todos') g.otros.forEach((i) => vistas.add(i));
    }
  }
  return vistas.size;
}
