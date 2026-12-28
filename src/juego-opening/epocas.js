// Épocas de Adivina el opening. La clave es la `epoca` de meta.opciones (≤ 20 caracteres).
const AÑO_ACTUAL = new Date().getFullYear();

export const EPOCAS = {
  todas: { nombre: 'Todas (2000–hoy)', desde: 2000, hasta: AÑO_ACTUAL },
  '2000s': { nombre: '2000–2009', desde: 2000, hasta: 2009 },
  '2010s': { nombre: '2010–2019', desde: 2010, hasta: 2019 },
  '2020s': { nombre: '2020–hoy', desde: 2020, hasta: AÑO_ACTUAL },
  clasicos: { nombre: 'Clásicos (1980–1999)', desde: 1980, hasta: 1999 },
};

export const EPOCA_POR_DEFECTO = 'todas';

export function rangoEpoca(epoca) {
  const { desde, hasta } = Object.hasOwn(EPOCAS, epoca) ? EPOCAS[epoca] : EPOCAS[EPOCA_POR_DEFECTO];
  return { desde, hasta };
}

export function enEpoca(opening, epoca) {
  const { desde, hasta } = rangoEpoca(epoca);
  return opening.anio >= desde && opening.anio <= hasta;
}
