// Rutas con hash (GitHub Pages no reescribe URLs): #/aqui, #/crear, #/unirse, #/sala/ABCD?mando=…
const SIMPLES = ['aqui', 'crear', 'unirse'];

export function parseRuta(hash) {
  const [camino, consulta = ''] = String(hash || '').replace(/^#/, '').split('?');
  const partes = camino.split('/').filter(Boolean);
  if (partes.length === 1 && SIMPLES.includes(partes[0])) return { vista: partes[0] };
  if (partes.length === 2 && partes[0] === 'sala' && /^[a-z]{4}$/i.test(partes[1])) {
    const ruta = { vista: 'sala', codigo: partes[1].toUpperCase() };
    const mando = new URLSearchParams(consulta).get('mando');
    if (mando) ruta.mando = mando;
    return ruta;
  }
  return { vista: 'inicio' };
}

// Navega a una ruta: '#/aqui' o '/aqui'.
export function ir(ruta) {
  location.hash = ruta.replace(/^#?/, '#');
}

// Cambia la ruta que se ve sin volver a montar la vista (no hay hashchange): p. ej. para quitar el token
// del mando del enlace una vez usado.
export function reemplazar(ruta) {
  history.replaceState(history.state, '', ruta.replace(/^#?/, '#'));
}

// vistas[nombre](contenedor, ruta) monta la vista y puede devolver una función para desmontarla
// (parar el audio, soltar escuchas…), que se llama antes de montar la siguiente.
export function arrancarRouter(contenedor, vistas) {
  let desmontar = null;
  const montar = () => {
    const ruta = parseRuta(location.hash);
    desmontar?.();
    desmontar = vistas[ruta.vista](contenedor, ruta) || null;
    scrollTo(0, 0);
  };
  addEventListener('hashchange', montar);
  montar();
}
