// Comprueba en el navegador cada URL de medios-pendientes.json: 'ok' si carga sus metadatos y 'roto' si da
// error o no contesta en ESPERA_MS. Fuera del navegador, a.animethemes.moe y v.animethemes.moe dan 403.
// Solo vale para el audio: v.animethemes.moe limita las peticiones y casi todos los .webm salen 'roto' en
// bloque aunque cargan al reintentar. Los vídeos no se verifican: se ponen como 'ok' antes de --anotar.
const ESPERA_MS = 20000;
const A_LA_VEZ = 4;

const estado = document.getElementById('estado');
const salida = document.getElementById('resultado');
const descarga = document.getElementById('descarga');

function comprobar(url) {
  return new Promise((listo) => {
    const video = url.endsWith('.webm');
    const el = document.createElement(video ? 'video' : 'audio');
    if (video) el.muted = true;
    el.preload = 'metadata';
    let hecho = false;
    let espera = null;
    const acabar = (r) => {
      if (hecho) return;
      hecho = true;
      clearTimeout(espera);
      // Corta la descarga: sin src y con load(), el navegador suelta la conexión.
      el.removeAttribute('src');
      el.load();
      listo(r);
    };
    el.addEventListener('loadedmetadata', () => acabar('ok'));
    el.addEventListener('error', () => acabar('roto'));
    espera = setTimeout(() => acabar('roto'), ESPERA_MS);
    el.src = url;
  });
}

async function main() {
  const res = await fetch('./medios-pendientes.json', { cache: 'no-store' });
  if (!res.ok) throw new Error(`No se ha podido leer medios-pendientes.json (HTTP ${res.status})`);
  const urls = await res.json();
  const resultado = {};
  let hechas = 0;
  let rotas = 0;
  const pintar = () => { estado.textContent = `${hechas} de ${urls.length} comprobadas, ${rotas} rotas`; };
  pintar();
  let siguiente = 0;
  async function trabajador() {
    while (siguiente < urls.length) {
      const url = urls[siguiente++];
      resultado[url] = await comprobar(url);
      hechas++;
      if (resultado[url] === 'roto') rotas++;
      pintar();
    }
  }
  await Promise.all(Array.from({ length: A_LA_VEZ }, trabajador));
  const ordenado = Object.fromEntries(urls.map((u) => [u, resultado[u]]));
  const texto = JSON.stringify(ordenado, null, 2) + '\n';
  window.resultado = ordenado;
  salida.textContent = texto;
  descarga.href = URL.createObjectURL(new Blob([texto], { type: 'application/json' }));
  descarga.hidden = false;
  estado.textContent += '. Terminado.';
}

main().catch((e) => { estado.textContent = e.message; console.error(e); });
