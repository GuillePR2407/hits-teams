// Busca en iTunes cada canción de catalogo.txt y genera ../canciones.js.
// Uso: node herramientas/generar-canciones.js
// Solo busca las que falten. Va despacio porque Apple limita las búsquedas (~20 por minuto).
'use strict';
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', 'canciones.js');
const lines = fs.readFileSync(path.join(__dirname, 'catalogo.txt'), 'utf8')
  .split(/\r?\n/).filter(l => l.trim() && !l.startsWith('#'));
const wanted = lines.map(l => {
  const [year, title, artist, lang] = l.split('|').map(s => s.trim());
  return { year: Number(year), title, artist, lang };
});

const key = s => `${s.title}|${s.artist}`;
let known = new Map();
if (fs.existsSync(OUT)) {
  const m = fs.readFileSync(OUT, 'utf8').match(/=\s*(\[[\s\S]*\]);/);
  if (m) known = new Map(JSON.parse(m[1]).map(s => [key(s), s]));
}

const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '');
const BAD = /karaoke|tribute|cover|live|directo|en vivo|remix|mix\b|instrumental|acoustic|acustic|sped up|slowed|demo|reprise|version|versión|edit\b|rehearsal|take \d/i;

function pick(song, results) {
  const t = norm(song.title.replace(/\(.*?\)/g, '')) || norm(song.title);
  const a = norm(song.artist.replace(/^the /i, ''));
  return results
    .filter(r => r.previewUrl && norm(r.artistName).includes(a) && norm(r.trackName).includes(t))
    .map(r => {
      const extra = r.trackName.toLowerCase().replace(song.title.toLowerCase(), '');
      let score = norm(r.trackName) === norm(song.title) ? 0 : 2;
      if (BAD.test(extra)) score += 10;
      if (/live|directo|en vivo|karaoke|tribute/i.test(r.collectionName || '')) score += 10;
      return { r, score };
    })
    .sort((x, y) => x.score - y.score)[0];
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function search(song) {
  const term = encodeURIComponent(`${song.title.replace(/[()]/g, '')} ${song.artist}`);
  for (let i = 0; i < 4; i++) {
    const res = await fetch(`https://itunes.apple.com/search?term=${term}&entity=song&country=ES&limit=25`);
    if (res.ok) return (await res.json()).results;
    console.log(`  HTTP ${res.status}, espero 30 s`);
    await sleep(30000);
  }
  throw new Error('demasiados errores');
}

function save() {
  const list = wanted.map(s => known.get(key(s))).filter(Boolean);
  fs.writeFileSync(OUT, '// Generado por herramientas/generar-canciones.js\nvar CANCIONES = [\n'
    + list.map(s => '  ' + JSON.stringify(s)).join(',\n') + '\n];\n'
    + "if (typeof module !== 'undefined') module.exports = CANCIONES;\n");
  return list.length;
}

(async () => {
  for (const s of wanted) {
    const old = known.get(key(s));
    if (old) { Object.assign(old, s); continue; }
    try {
      const best = pick(s, await search(s));
      if (!best) console.log(`NO ENCONTRADA  ${key(s)}`);
      else {
        known.set(key(s), { ...s, id: best.r.trackId });
        const flag = best.score >= 10 ? 'DUDOSA' : 'ok';
        console.log(`${flag}  ${key(s)}  ->  ${best.r.trackName} / ${best.r.artistName} / ${best.r.collectionName}`);
        save();
      }
    } catch (e) { console.log(`ERROR  ${key(s)}: ${e.message}`); }
    await sleep(3000);
  }
  console.log(`TOTAL ${save()} de ${wanted.length}`);
})();
