# Mejoras de Adivina el opening — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ampliar Adivina el opening con un catálogo mucho más grande (openings y endings, 20 animes por año desde 2000 y 10 antes), años «desde/hasta», tipos de canción, popularidad, inicio al azar, sagas, vídeo de fondo al revelar, envío automático de la respuesta escrita, un anfitrión que juega desde otra pestaña y una barra de volumen en la pantalla de sala.

**Architecture:** El generador (`herramientas/`) pasa a escribir **un archivo por año** (`src/juego-opening/anios/AAAA.json`) y un **índice** pequeño (`src/juego-opening/indice.json`). La app carga solo los años del rango con `import.meta.glob`. Cada URL de audio y vídeo se comprueba en un navegador real y el resultado se guarda en `herramientas/medios.json`. Las opciones nuevas viven en `meta.opciones` y pasan por `opcionesValidas`. El mazo se filtra con `cumpleFiltros` y reparte por franquicia. El anfitrión sortea `inicio` en privado. La pantalla, con `g`, arranca el audio en su punto y pone el vídeo al revelar. La pestaña que juega usa una segunda app de Firebase con `sessionStorage`. Un `BroadcastChannel` hace que una segunda pestaña del anfitrión vea el aviso en vez de quedarse con la sala.

**Tech Stack:** Vite (`import.meta.glob`), Vitest, Firebase RTDB y Auth anónima (`initializeAuth` y `browserSessionPersistence` para la pestaña de jugador), `BroadcastChannel`, `<audio>` y `<video>` HTML con `a.animethemes.moe` y `v.animethemes.moe`. Para generar el catálogo: AniList GraphQL y las rutas `/_next/data` de `animethemes.moe`, como en la fase 2.

**Spec:** `docs/superpowers/specs/2026-12-29-mejoras-opening-design.md`. Este plan se apoya en el código de `main` tal como lo dejó la fase 2 y sigue las convenciones de `docs/superpowers/plans/2026-12-27-fase-2-adivina-el-opening.md`.

## Global Constraints

- **Oculto hasta revelar.** `publico` nunca lleva `audio`, `video` ni `inicio` (P11), en ninguna fase. Antes de revelar, `publico.actual` es solo `{ id }`. La saga tampoco sale antes de revelar. El vídeo no se descarga antes de `revelada`.
- **Las acciones llevan lo pintado.** Cada acción lleva la carta que estaba pintada en el botón, y además el turno cuando aplica: `datos.carta = actual.id`, y en `puntuar` también `datos.turno`. El envío automático de `responder` también lleva la carta, sacada de `datosRespuesta(p, …)`. El anfitrión rechaza lo viejo con `'carta-vieja'` o `'turno-viejo'`. La guarda de 600 ms tras repintar (`recienPintado`, R14) sigue igual.
- **El juego del año no cambia.** El juego del año (fase 1) se comporta igual que hoy. Solo hay dos excepciones, que valen para los dos juegos: la opción «Jugar en esta pestaña» del aviso de otra pestaña (Task 9) y la barra de volumen de la pantalla de sala (Task 10). «Jugar aquí» (`src/local/aqui.js`) no lleva barra. `npm test` sigue pasando sin tocar los tests del año.
- **El volumen es de cada pantalla.** Se guarda en `localStorage` y nunca pasa por Firebase. No cambia ninguna regla del juego.
- **Textos y commits.** La interfaz va en español, y todo texto de un jugador o del catálogo se escapa con `esc` (`src/ui/html.js`). Firma los commits la identidad configurada en el repo, sin `Co-Authored-By`. Cada commit cita el issue de su tarea, el número que va en la cabecera de la tarea, con `(#N)`. El último commit de la tarea usa `closes #N`.
- **Regenerar el catálogo.** `a.animethemes.moe` y `v.animethemes.moe` dan `403` fuera del navegador. El implementador prepara la página `herramientas/comprobar-medios.html`. El **controlador** la abre en un navegador real, comprueba cada URL nueva con `loadedmetadata` y guarda el resultado. Se quitan las canciones con el audio roto, y el vídeo de las que tienen el vídeo roto (Task 2).
- **El generador** hace como mucho **1 petición por segundo** a cada sitio, con el User-Agent `Mozilla/5.0 (compatible; catalogo-openings/1.0)` y sin datos personales. Usa la caché de `herramientas/.cache/`.
- **Reglas de Firebase:** este plan no las cambia (`meta.opciones.$otro` ya admite los campos nuevos). Solo el **controlador** las despliega, si una tarea acabara cambiándolas.
- **Puntos y partes**, sin cambios: canción 2, artista 1 y anime 3. El juego se sigue llamando «Adivina el opening».
- **Tests:** cada test lleva `expect` con valores exactos. Los que usan azar, una semilla fija. `npm run test:db` necesita Java 21: se antepone `C:/Program Files/Eclipse Adoptium/jdk-21.0.13.10002-hotspot/bin` al `PATH`.
- **Se reutilizan por nombre, sin copiarlos:** `esc`, `crearAviso`, `enfocar` y `enviarConEnter` (`ui/html.js`); `crearReproductor` (`ui/reproductor.js`); `datosDelBoton` y `recienPintado` (`pantalla/partida.js`); `crearCandado` (`movil/jugada.js`); `acierta` y `sugerir` (`comparar.js`); `parseRuta` (`router.js`); `ahoraServidor`, `enviarAccion` y `escucharSala` (`repo.js`).

## Valores fijados (todas las tareas)

| Nombre | Valor | Dónde |
|---|---|---|
| `AÑO_MIN`, `AÑO_ACTUAL` | `1980`, `new Date().getFullYear()` | `filtros.js` |
| `POR_ANIO(anio)` | `20` desde 2000, `10` antes | `generar-openings.js` |
| `esConocido(o)` | `o.puesto <= (o.anio >= 2000 ? 12 : 8)` | `filtros.js` |
| `TIPOS_DE` | `{ op: ['OP'], 'op-ed': ['OP', 'ED'], ed: ['ED'] }` | `filtros.js` |
| `TIPOS`, `POPULARIDADES`, `INICIOS` | `['op', 'op-ed', 'ed']`, `['conocidos', 'todos']`, `['principio', 'azar']` | `reglas.js` |
| Por defecto | `desde: 2000`, `hasta: AÑO_ACTUAL`, `tipos: 'op'`, `popularidad: 'conocidos'`, `inicio: 'principio'`. Siguen `canciones: 15` y `modo: 'hablada'` | `reglas.js` |
| `URL_VIDEO` | `'https://v.animethemes.moe/'` + `basename` del `.webm` | `openings-datos.js` |
| `ALIAS_SAGA` | `{ "JoJo's Bizarre Adventure": ['JoJo'], 'Mobile Suit Gundam': ['Gundam'] }`, ampliable en Task 2 | `openings-datos.js` |
| `FRAGMENTO_MS` | `30000`, contados desde el punto de inicio | `reglas.js` (ya existe) |
| `MARGEN_VIDEO_S` | `0.3`: si el vídeo se desfasa más del audio, se corrige | `pantalla/video-fondo.js` |
| `ENVIO_SOLO_MS` | `500`: a esta distancia del límite, lo escrito se envía solo | `movil/opening-estado.js` |
| `ESPERA_PANTALLA_MS` | `300`: cuánto espera una pestaña nueva a que conteste otra pantalla | `online/pestanas.js` |
| `CLAVE_PESTANA` | `'hits-teams:jugador-de-sala'` (en `sessionStorage`) | `online/firebase.js` |
| `CLAVE_VOLUMEN`, `VOLUMEN_POR_DEFECTO` | `'hits:volumen'` (en `localStorage`), `80`, en una escala de 0 a 100 | `ui/volumen.js` |
| Espera de la comprobación | `20000` ms por URL, `4` a la vez. Sin `loadedmetadata` en ese tiempo, cuenta como `'roto'` | `herramientas/comprobar-medios.js` |

## Review Focus

1. **Un rango de años con pocas canciones o ninguna**, por ejemplo solo el año actual, solo endings y solo conocidos, o un año sin archivo: el formulario dice cuántos animes hay y no deja crear la sala. La carga se salta los años sin archivo y no falla → tests en Task 2 (`cargarCatalogo`) y Task 4 (`textoSeleccion`).
2. **El jugador pulsa «Enviar» justo cuando salta el envío automático, o el formulario está vacío**: se envía una sola vez, o nada → test de `debeEnviarSolo` en Task 8.
3. **El vídeo tarda, falla, o se pasa a la siguiente canción mientras carga**: no se ve, no deja nada a medias y la descarga se corta → tests de `crearVideoFondo` en Task 7.
4. **La pestaña de jugador se recarga, vuelve al inicio o abre otra sala**: al recargar sigue siendo el mismo jugador; al salir, vuelve a la identidad compartida. La pantalla nunca pierde la suya → tests de `salaDePestana` e `iniciarFirebase` en Task 9.
5. **Un audio de menos de 30 s, o sin duración conocida, con inicio al azar**: empieza en 0 y no se rompe → test de `puntoDeInicio` en Task 6.

---

## Estructura de archivos

```
herramientas/
  openings-datos.js       (mod.) temasDeAnime, formasDeSaga, aplicarMedios, indiceDe, ALIAS_SAGA, URL_VIDEO
  generar-openings.js     (mod.) 20/10 por año, todos los OP y ED, medios.json, archivos por año e índice, --anotar
  comprobar-medios.html   (nuevo) página que comprueba en el navegador las URL pendientes
  comprobar-medios.js     (nuevo) su código
  medios.json             (nuevo, en git) { [url]: 'ok' | 'roto' }
  medios-pendientes.json  (generado, en .gitignore) las URL sin comprobar
src/juego-opening/
  filtros.js              (nuevo) AÑO_MIN, AÑO_ACTUAL, TIPOS_DE, esConocido, cumpleFiltros, contarFranquicias
  anios/AAAA.json         (generado) un array por año
  indice.json             (generado) franquicias por año, tipo y popularidad
  catalogo.js             (mod.) cargarCatalogo(rango), cargarIndice, elegirMazo con filtros y reparto por franquicia
  reglas.js               (mod.) opcionesValidas nuevas; candidatos con saga
  openings.json, epocas.js   se borran (Task 2 y Task 3)
src/online/
  pestanas.js             (nuevo) BroadcastChannel entre pestañas del anfitrión y htmlOtraPestana
  pantalla/video-fondo.js (nuevo) el vídeo de fondo al revelar
src/ui/
  volumen.js              (nuevo) leer, guardar y aplicar el volumen; el HTML de la barra
  reproductor.js          (mod.) crearReproductor con la opción conVolumen
```
Se modifican: `src/online/partida-opening.js`, `src/online/juegos/opening.js`, `src/online/pantalla/opening.js`, `src/online/movil/opening.js`, `src/online/movil/opening-estado.js`, `src/online/movil/espera.js`, `src/online/anfitrion.js`, `src/online/repo.js`, `src/online/firebase.js`, `src/online/vista-sala.js`, `src/online/online.css`, `src/inicio.js`, `src/ui/opening.js`, `src/online/pantalla/partida.js` (solo `conVolumen`), `src/main.js` (import de `md-slider`), `.gitignore` y sus tests.

## Modelo de datos

**Canción del catálogo** (en `anios/AAAA.json`; `saga` y `video` solo si existen):
```
{ id, anime, ingles, sinonimos, saga?: string[], cancion, artistas, anio, tipo: 'OP'|'ED', secuencia,
  puesto /* 1…POR_ANIO entre los animes que han entrado en su año */, franquicia, audio, video?: 'https://v.animethemes.moe/<x>.webm' }
```
**Índice** (`indice.json`): `{ franquicias: string[] /* ordenadas */, anios: { [anio]: { OP: { conocidos: number[], otros: number[] }, ED: {…} } } }`. Los números son posiciones en `franquicias`. Si una franquicia es conocida en ese año y tipo, no va también en `otros`.

**`meta.opciones` del opening:** `{ canciones, modo, desde, hasta, tipos, popularidad, inicio }`. Ya no lleva `epoca`. Una sala anterior que solo tenga `epoca` toma los años por defecto (las salas caducan a las 24 h).

**`g.actual` y `g.mazo[]`:** la canción del catálogo más `inicio: number` en [0, 1). Con `inicio: 'principio'`, `inicio` es `0`. Solo va en privado.

---

### Task 1: Datos del catálogo: openings y endings, vídeo, saga y puesto (#24)

**Files:**
- Create: `src/juego-opening/filtros.js`, `tests/filtros-opening.test.js`
- Modify: `herramientas/openings-datos.js`, `tests/openings-datos.test.js`

`generar-openings.js` no se toca aquí: Task 2 lo reescribe, y ningún test lo importa.

**Interfaces:**
- Consumes (sin cambios): `datosNext`, `animesDeTemporada`, `idAniList`, `clave`, `emparejar` y `consultaAniList` de `openings-datos.js`.
- Produces, en `herramientas/openings-datos.js` (puro). Se quitan `openingsDeAnime`, `MAX_OP_POR_ANIME` y `resumenPorEpoca`:
  - `URL_AUDIO`, `URL_VIDEO`, `ALIAS_SAGA`.
  - `temasDeAnime(anime, { media = null } = {}): Tema[]`. Son todos los temas `OP` y `ED` válidos, sin `puesto`, ordenados por tipo (OP antes) y `secuencia`. Las reglas de validez son las de la fase 2 (`group == null`, canción no vacía, una entrada sin `nsfw` ni `spoiler` con un `.ogg`), sin límite por anime.
    - `audio` y `video` salen del **mismo** `videos.nodes[]`: el primero con `audio.basename` acabado en `.ogg`, de la entrada válida de menor `version`. `video = URL_VIDEO + node.basename` solo si acaba en `.webm`; si no, la canción no lleva `video`.
    - `tipo = theme.type` y `secuencia = sequence ?? 1`.
  - `formasDeSaga(titulo: string): string[]`. Da el título, el texto antes de `'s` o `’s`, el texto antes de `:` y `ALIAS_SAGA[titulo]`. Cada forma va recortada, sin repetidos por `clave` y sin las que tienen una `clave` de menos de 3 caracteres.
  - La saga se calcula dentro de `temasDeAnime`. Son las `formasDeSaga(anime.series?.nodes?.[0]?.title?.romaji ?? '')` cuya `clave` no coincide con la de `anime`, `ingles` ni ningún `sinonimos`. Si no queda ninguna, la canción no lleva `saga`.
  - `aplicarMedios(temas, medios: Record<url, 'ok'|'roto'>): { temas: Tema[], pendientes: string[] }`. Quita las canciones con el audio `'roto'` y el `video` de las que lo tienen `'roto'`. Las URL que no están en `medios` van a `pendientes`, sin repetidos y en orden. Del vídeo de una canción quitada no se pide nada.
  - `ordenarCatalogo(temas): Tema[]`: sin `id` repetidos, ordenado por `anio`, `anime` (`localeCompare('es')`), tipo (OP antes) y `secuencia`.
  - `indiceDe(catalogo): Indice`, con la forma del Modelo de datos. Usa `esConocido`.
- Produces, en `src/juego-opening/filtros.js` (puro y sin `import.meta.glob`, porque lo importa el generador en Node):
  - `AÑO_MIN`, `AÑO_ACTUAL`, `TIPOS_DE`.
  - `esConocido(o): boolean`.
  - `cumpleFiltros(o, { desde, hasta, tipos, popularidad }): boolean`.
  - `contarFranquicias(indice, { desde, hasta, tipos, popularidad }): number`: las franquicias distintas del rango, y no la suma de cada año.

- [ ] **Step 1: Tests.** Los de `datosNext`, `idAniList`, `animesDeTemporada`, `emparejar` y `consultaAniList` se quedan. Los de `openingsDeAnime` y `resumenPorEpoca` se cambian por estos. La fixture `animethemes-anime.json` ya trae `series` y los `.webm`.
```js
// tests/openings-datos.test.js
test('temasDeAnime da el OP1 y el ED1 de Kimetsu con su vídeo, y no el ED2 (solo con spoiler)', () => {
  const comun = { anime: 'Kimetsu no Yaiba', ingles: 'Demon Slayer: Kimetsu no Yaiba', sinonimos: ['Blade of Demon Destruction'], anio: 2019, secuencia: 1, franquicia: 'kimetsu_no_yaiba' };
  expect(temasDeAnime(kny())).toEqual([
    { id: 9139, ...comun, cancion: 'Gurenge', artistas: ['LiSA'], tipo: 'OP',
      audio: 'https://a.animethemes.moe/KimetsuNoYaiba-OP1-NCBD1080.ogg', video: 'https://v.animethemes.moe/KimetsuNoYaiba-OP1-NCBD1080.webm' },
    { id: 9140, ...comun, cancion: 'from the edge', artistas: ['FictionJunction', 'LiSA'], tipo: 'ED',
      audio: 'https://a.animethemes.moe/KimetsuNoYaiba-ED1-NCBD1080.ogg', video: 'https://v.animethemes.moe/KimetsuNoYaiba-ED1-NCBD1080.webm' },
  ]);
});
test('el vídeo es el del mismo nodo que el audio; sin .webm, no hay vídeo', () => {
  const a = kny(); const n = op(a).entries[0].videos.nodes;
  n.unshift({ basename: 'Otro.webm', audio: { basename: 'Otro.mp3' } });
  expect(temasDeAnime(a)[0].video).toBe('https://v.animethemes.moe/KimetsuNoYaiba-OP1-NCBD1080.webm');
  const b = kny(); op(b).entries.forEach((e) => e.videos.nodes.forEach((v) => { v.basename = 'x.mp4'; }));
  expect('video' in temasDeAnime(b)[0]).toBe(false);
});
test('descarta el tema sin canción, sin .ogg, solo nsfw o spoiler, con group o de otro tipo', () => {
  // los mismos cinco casos de la fase 2 sobre el OP, más t.type = 'IN'; el ED1 sigue saliendo
  for (const romper of casos) { const a = kny(); romper(op(a)); expect(temasDeAnime(a).map((t) => t.id)).toEqual([9140]); }
});
test('formasDeSaga', () => {
  expect(formasDeSaga("JoJo's Bizarre Adventure")).toEqual(["JoJo's Bizarre Adventure", 'JoJo']);
  expect(formasDeSaga('Mobile Suit Gundam')).toEqual(['Mobile Suit Gundam', 'Gundam']);
  expect(formasDeSaga('Monogatari: Second Season')).toEqual(['Monogatari: Second Season', 'Monogatari']);
  expect(formasDeSaga('Fate')).toEqual(['Fate']);
  expect(formasDeSaga("K's: X")).toEqual(["K's: X"]);
  expect(formasDeSaga('')).toEqual([]);
});
test('saga solo si hay algún nombre distinto del anime', () => {
  const a = kny(); a.title.romaji = 'JoJo no Kimyou na Bouken Part 4'; a.series.nodes[0].title.romaji = "JoJo's Bizarre Adventure";
  expect(temasDeAnime(a)[0].saga).toEqual(["JoJo's Bizarre Adventure", 'JoJo']);
  expect('saga' in temasDeAnime(kny())[0]).toBe(false);
  const b = kny(); b.series = null; expect('saga' in temasDeAnime(b)[0]).toBe(false);
});
test('aplicarMedios', () => {
  const t = (id, audio, video) => ({ id, audio, video });
  const medios = { a1: 'ok', v1: 'ok', a2: 'roto', a3: 'ok', v3: 'roto' };
  expect(aplicarMedios([t(1, 'a1', 'v1'), t(2, 'a2', 'v2'), t(3, 'a3', 'v3'), t(4, 'a4', 'v4')], medios))
    .toEqual({ temas: [t(1, 'a1', 'v1'), { id: 3, audio: 'a3' }, t(4, 'a4', 'v4')], pendientes: ['a4', 'v4'] });
});
test('ordenarCatalogo: año, anime, OP antes que ED y secuencia, sin ids repetidos', () => {
  const o = (id, anime, anio, tipo, secuencia = 1) => ({ id, anime, anio, tipo, secuencia });
  expect(ordenarCatalogo([o(3, 'B', 2015, 'OP'), o(5, 'A', 2015, 'ED'), o(1, 'A', 2015, 'OP', 2), o(2, 'A', 2015, 'OP'), o(1, 'A', 2015, 'OP', 2), o(4, 'C', 1995, 'OP')])
    .map((x) => x.id)).toEqual([4, 2, 1, 5, 3]);
});
test('indiceDe', () => {
  const t = (id, franquicia, anio, tipo, puesto) => ({ id, franquicia, anio, tipo, puesto });
  const vacio = { conocidos: [], otros: [] };
  expect(indiceDe([t(1, 'a', 2005, 'OP', 1), t(2, 'a', 2005, 'ED', 1), t(3, 'b', 2005, 'OP', 15), t(4, 'c', 1995, 'OP', 9), t(5, 'b', 2006, 'OP', 3)])).toEqual({
    franquicias: ['a', 'b', 'c'],
    anios: { 1995: { OP: { conocidos: [], otros: [2] }, ED: vacio }, 2005: { OP: { conocidos: [0], otros: [1] }, ED: { conocidos: [0], otros: [] } }, 2006: { OP: { conocidos: [1], otros: [] }, ED: vacio } },
  });
});
```
```js
// tests/filtros-opening.test.js
const t = (id, franquicia, anio, tipo, puesto) => ({ id, franquicia, anio, tipo, puesto });
const lista = [t(1, 'a', 2005, 'OP', 1), t(2, 'a', 2005, 'ED', 1), t(3, 'b', 2005, 'OP', 15), t(4, 'c', 1995, 'OP', 9), t(5, 'b', 2006, 'OP', 3)];
test('esConocido: puesto ≤ 12 desde 2000 y ≤ 8 antes', () => {
  expect([t(0, 'x', 2000, 'OP', 12), t(0, 'x', 2000, 'OP', 13), t(0, 'x', 1999, 'OP', 8), t(0, 'x', 1999, 'OP', 9)].map(esConocido)).toEqual([true, false, true, false]);
});
test('cumpleFiltros', () => {
  const f = { desde: 2005, hasta: 2006, tipos: 'op', popularidad: 'conocidos' };
  expect(lista.filter((o) => cumpleFiltros(o, f)).map((o) => o.id)).toEqual([1, 5]);
  expect(lista.filter((o) => cumpleFiltros(o, { ...f, popularidad: 'todos' })).map((o) => o.id)).toEqual([1, 3, 5]);
  expect(lista.filter((o) => cumpleFiltros(o, { ...f, tipos: 'ed' })).map((o) => o.id)).toEqual([2]);
  expect(lista.filter((o) => cumpleFiltros(o, { ...f, tipos: 'op-ed' })).map((o) => o.id)).toEqual([1, 2, 5]);
});
test('contarFranquicias cuenta franquicias distintas en todo el rango', () => {
  const i = indiceDe(lista);
  const c = (desde, hasta, tipos, popularidad) => contarFranquicias(i, { desde, hasta, tipos, popularidad });
  expect([c(2005, 2006, 'op', 'conocidos'), c(2005, 2006, 'op', 'todos'), c(2005, 2005, 'op', 'conocidos'), c(2005, 2005, 'op', 'todos')]).toEqual([2, 2, 1, 2]);
  expect([c(1980, 2026, 'ed', 'todos'), c(1990, 1999, 'op', 'conocidos'), c(1990, 1999, 'op', 'todos'), c(2005, 2005, 'op-ed', 'conocidos')]).toEqual([1, 0, 1, 1]);
  expect(c(2030, 2031, 'op', 'todos')).toBe(0);
});
```
- [ ] **Step 2: Ejecutar** `npm test`. Esperado: FAIL, porque no existen `temasDeAnime` ni `filtros.js`.
- [ ] **Step 3: Implementar** `filtros.js` y los cambios de `openings-datos.js`.
- [ ] **Step 4: Ejecutar** `npm test`. Esperado: PASS.
- [ ] **Step 5: Commit** `feat: temas OP y ED con vídeo, saga y filtros del catálogo (closes #?)`.

### Task 2: Catálogo por años, comprobado en el navegador (#25)

**Files:**
- Create: `herramientas/comprobar-medios.html`, `herramientas/comprobar-medios.js`, `herramientas/medios.json`, `src/juego-opening/anios/*.json`, `src/juego-opening/indice.json`
- Modify: `herramientas/generar-openings.js`, `herramientas/openings-datos.js` (solo `ALIAS_SAGA`), `src/juego-opening/catalogo.js`, `src/online/juegos/opening.js`, `src/online/movil/opening.js`, `src/online/partida-opening.js` (`aPublico`), `.gitignore` (`herramientas/medios-pendientes.json`)
- Delete: `src/juego-opening/openings.json`
- Test: `tests/catalogo-opening.test.js` (se reescribe), `tests/partida-opening.test.js`

**Interfaces:**
- Consumes: todo lo que produce Task 1.
- Produces, en `src/juego-opening/catalogo.js`:
  - `cargarCatalogo({ desde = AÑO_MIN, hasta = AÑO_ACTUAL } = {}, cargadores = ANIOS): Promise<Tema[]>`, con `ANIOS = import.meta.glob('./anios/*.json', { import: 'default' })`. Solo llama a los cargadores de los años del rango, en orden de año, y se salta los años sin archivo.
  - `cargarIndice(): Promise<Indice>`, que es `import('./indice.json').then((m) => m.default)`.
  - `elegirMazo` y `sugerenciasDe` mantienen su firma en esta tarea. `elegirMazo` solo cambia en que filtra además `o.tipo === 'OP' && esConocido(o)`, para que la partida siga como hoy hasta Task 3.
- Produces, en el generador: `node herramientas/generar-openings.js [--sin-cache]` y `node herramientas/generar-openings.js --anotar <resultado.json>`.
- Cambia: `aPublico(g)` quita también `video` de `actual`, además de `audio`.

**El generador:**
- Para cada año de `AÑO_MIN` a `AÑO_ACTUAL`, recorre los `media` de AniList como hoy (página 1 y, si hace falta, la 2).
  - Cada anime emparejado pasa por `aplicarMedios(temasDeAnime(anime, { media }), medios)`.
  - Si le queda alguna canción, entra con `puesto` = el número de animes que llevan entrados en ese año.
  - Se para al llegar a `POR_ANIO(anio)` animes.
- **Con pendientes:** escribe `herramientas/medios-pendientes.json` (array de URL), dice `Faltan N URL por comprobar: abre herramientas/comprobar-medios.html` y sale con código `2`. No escribe el catálogo.
- **Sin pendientes:**
  - borra `src/juego-opening/anios/*.json` y escribe un archivo por año con canciones (`[\n  {…},\n  {…}\n]\n`, con `ordenarCatalogo`);
  - escribe `indice.json` con `indiceDe`;
  - borra `medios-pendientes.json`;
  - imprime por año los animes, OP y ED, y el total.
  - Sale con `1` si `contarFranquicias` da menos de 30 con los valores por defecto (2000–hoy, op, conocidos) o con 1980–1999, op y todos.
- Imprime también, de mayor a menor, los títulos de serie (`series.nodes[0].title.romaji`) que comparten dos o más animes del catálogo. Sirven para revisar `ALIAS_SAGA`.
- `--anotar <archivo>` junta el `{ [url]: 'ok'|'roto' }` del archivo en `medios.json`, con las claves ordenadas, y sale sin pedir nada a la red.

**La página de comprobación** (`comprobar-medios.html`, que carga `comprobar-medios.js` como módulo):
- Se sirve con `npm run dev` en `http://localhost:5173/hits-teams/herramientas/comprobar-medios.html`.
- Lee `./medios-pendientes.json` con `fetch`.
- Comprueba las URL de 4 en 4. Para cada una crea un `<video muted>` si acaba en `.webm`, o un `<audio>` si no, con `preload='metadata'`:
  - `loadedmetadata` → `'ok'`;
  - `error`, o 20 s sin respuesta → `'roto'`;
  - después, `removeAttribute('src')` y `load()`.
- Muestra «N de M comprobadas, K rotas».
- Al acabar, deja el resultado en `window.resultado`, lo pinta en un `<pre id="resultado">` y ofrece un enlace de descarga `medios-resultado.json`.

- [ ] **Step 1: Tests.**
```js
// tests/catalogo-opening.test.js
import { cargarCatalogo, cargarIndice } from '../src/juego-opening/catalogo.js';
import { AÑO_MIN, AÑO_ACTUAL, contarFranquicias, cumpleFiltros } from '../src/juego-opening/filtros.js';
test('cargarCatalogo carga solo los años del rango, y un año sin archivo no falla', async () => {
  const pedidos = [];
  const cargadores = Object.fromEntries([2004, 2005, 2007].map((a) => [`./anios/${a}.json`, async () => { pedidos.push(a); return [{ id: a, anio: a }]; }]));
  expect(await cargarCatalogo({ desde: 2005, hasta: 2007 }, cargadores)).toEqual([{ id: 2005, anio: 2005 }, { id: 2007, anio: 2007 }]);
  expect(pedidos.sort()).toEqual([2005, 2007]);
  expect(await cargarCatalogo({ desde: 2030, hasta: 2031 }, cargadores)).toEqual([]);
});
test('el catálogo: bien formado, ids únicos, puestos en su año y el índice cuadra', async () => {
  const cat = await cargarCatalogo({ desde: AÑO_MIN, hasta: AÑO_ACTUAL });
  const indice = await cargarIndice();
  expect(cat.length).toBeGreaterThan(618);
  expect(new Set(cat.map((x) => x.id)).size).toBe(cat.length);
  for (const x of cat) {
    expect(['OP', 'ED']).toContain(x.tipo);
    expect(x.audio).toMatch(/^https:\/\/a\.animethemes\.moe\/.+\.ogg$/);
    if ('video' in x) expect(x.video).toMatch(/^https:\/\/v\.animethemes\.moe\/.+\.webm$/);
    if ('saga' in x) expect(x.saga.length).toBeGreaterThan(0);
    expect(Number.isInteger(x.puesto) && x.puesto >= 1 && x.puesto <= (x.anio >= 2000 ? 20 : 10)).toBe(true);
    expect(typeof x.franquicia).toBe('string'); expect(x.cancion.trim()).not.toBe('');
  }
  for (const f of [{ desde: 2000, hasta: AÑO_ACTUAL, tipos: 'op', popularidad: 'conocidos' }, { desde: 1980, hasta: 1999, tipos: 'op', popularidad: 'todos' },
                   { desde: 2010, hasta: 2012, tipos: 'ed', popularidad: 'conocidos' }, { desde: 1985, hasta: 2024, tipos: 'op-ed', popularidad: 'todos' }]) {
    expect(contarFranquicias(indice, f), JSON.stringify(f)).toBe(new Set(cat.filter((o) => cumpleFiltros(o, f)).map((o) => o.franquicia)).size);
  }
  expect(contarFranquicias(indice, { desde: 2000, hasta: AÑO_ACTUAL, tipos: 'op', popularidad: 'conocidos' })).toBeGreaterThanOrEqual(30);
  expect(contarFranquicias(indice, { desde: 1980, hasta: 1999, tipos: 'op', popularidad: 'todos' })).toBeGreaterThanOrEqual(30);
});
// Los tests de elegirMazo y sugerenciasDe de la fase 2 se quedan, con tipo: 'OP' y puesto: 1 en la fábrica o().
```
```js
// tests/partida-opening.test.js
test('publico nunca lleva el audio ni el vídeo, ni revelada', () => {
  const conVideo = openings.map((o) => ({ ...o, video: `https://v.animethemes.moe/${o.id}.webm` }));
  const g = crearPartida(participantes, { canciones: 15, modo: 'hablada' }, conVideo);
  expect(JSON.stringify(aPublico(g))).not.toMatch(/animethemes\.moe/);
  procesarAccion(g, { tipo: 'revelar', datos: { carta: g.actual.id } }, { esMando: true, ahora: 0 });
  expect(g.fase).toBe('revelada');
  expect(JSON.stringify(aPublico(g))).not.toMatch(/animethemes\.moe/);
});
```
- [ ] **Step 2: Ejecutar** `npm test`. Esperado: FAIL.
- [ ] **Step 3: Implementar** el generador, la página, `cargarCatalogo`, `cargarIndice` y el filtro provisional de `elegirMazo`. Cambios en los sitios que cargan el catálogo:
  - `juegos/opening.js` llama a `cargar(rangoEpoca(o.epoca))`.
  - `movil/opening.js` llama a `cargarCatalogo(rangoEpoca(opcionesValidas(sala?.meta?.opciones).epoca))`.
  - `aPublico` quita `video`.
- [ ] **Step 4: Sembrar `medios.json`** con los audio del `openings.json` actual como `'ok'`, porque se comprobaron en la fase 2: `node -e` que lee `src/juego-opening/openings.json` y escribe `{ [audio]: 'ok' }`.
- [ ] **Step 5: Primera pasada.** `node herramientas/generar-openings.js`. Esperado: código `2` y `medios-pendientes.json` con unos miles de URL. Anotar cuántas son y pasar al controlador.
- [ ] **Step 6 (controlador): Comprobar en el navegador.**
  1. `npm run dev`.
  2. Abrir `http://localhost:5173/hits-teams/herramientas/comprobar-medios.html` en Chrome y esperar a que acabe.
  3. Guardar el resultado (`window.resultado`, o la descarga) en `%TEMP%/medios-resultado.json`.
  4. `node herramientas/generar-openings.js --anotar <esa ruta>`.
  5. Volver a ejecutar `node herramientas/generar-openings.js`. Si sale con `2`, porque entran animes nuevos en lugar de los que se quedaron sin canciones, repetir desde el punto 2 hasta que salga con `0`.
- [ ] **Step 7: Revisar las sagas.** Con la lista de títulos de serie compartidos que imprime el generador, añadir a `ALIAS_SAGA` los alias obvios de las sagas grandes («Gundam», «JoJo», y los que salgan). Regenerar, que ya no pide nada a la red.
- [ ] **Step 8: Borrar** `src/juego-opening/openings.json`. Ejecutar `npm test` y `npm run build`. Esperado: PASS, y un trozo por año en `dist/`.
- [ ] **Step 9: Commit** `feat: catálogo por años con openings, endings y vídeo comprobados en el navegador (closes #?)`. En el mensaje van el total de canciones, OP y ED, cuántas URL se han marcado como rotas y las rondas de comprobación.

### Task 3: Opciones de la sala y mazo equilibrado (#26)

**Files:**
- Modify: `src/juego-opening/reglas.js`, `src/juego-opening/catalogo.js`, `src/online/juegos/opening.js`, `src/online/movil/opening.js`, `src/online/movil/espera.js`, `src/online/pantalla/opening.js` (`NO_REVANCHA`), `src/online/vista-sala.js` (`NO_EMPIEZA`), `src/ui/opening.js`
- Delete: `src/juego-opening/epocas.js`
- Test: `tests/reglas-opening.test.js`, `tests/catalogo-opening.test.js`, `tests/ui-opening.test.js`, `tests/anfitrion-opening.test.js`, `tests/db/reglas-db.test.js`. Las fábricas de opciones con `epoca` pasan a `desde`/`hasta`.

**Interfaces:**
- Consumes: `AÑO_MIN`, `AÑO_ACTUAL`, `TIPOS_DE` y `cumpleFiltros` (Task 1); `cargarCatalogo(rango)` (Task 2).
- Produces, en `reglas.js`:
  - `TIPOS`, `POPULARIDADES`, `INICIOS` y sus `*_POR_DEFECTO`, y `DESDE_POR_DEFECTO = 2000`.
  - `opcionesValidas(o): { canciones, modo, desde, hasta, tipos, popularidad, inicio }`. Un año que no es entero toma su valor por defecto. Uno fuera de [`AÑO_MIN`, `AÑO_ACTUAL`] se recorta a ese rango. Si `desde > hasta`, se intercambian.
- Produces, en `catalogo.js`: `elegirMazo(catalogo, { desde, hasta, tipos, popularidad, cantidad }, azar = Math.random): Tema[]`, que sigue este algoritmo:
  1. Filtra con `cumpleFiltros`.
  2. Agrupa por `franquicia ?? anime`.
  3. Baraja las franquicias con Fisher–Yates y `azar`.
  4. Para cada franquicia baraja sus canciones con `azar` y toma la primera cuya `claveCancion` (la de hoy) no se haya usado.
  5. Se para al llegar a `cantidad`.
- Produces, en `ui/opening.js`:
  - `NOMBRE_TIPOS = { op: 'Solo openings', 'op-ed': 'Openings y endings', ed: 'Solo endings' }`;
  - `NOMBRE_POPULARIDAD = { conocidos: 'Solo conocidos', todos: 'Todos' }`;
  - `NOMBRE_INICIO = { principio: 'Desde el principio', azar: 'En un punto al azar' }`;
  - `textoAnios(desde, hasta): string`: `'2005–2015'`, o `'1995'` si son iguales;
  - `textoOpciones(opciones)`, con el formato nuevo del test.
- Cambia: `juegoOpening.crear` llama a `cargar({ desde, hasta })` y a `elegirMazo(catalogo, { ...o, cantidad: o.canciones })`. `movil/opening.js` carga `{ desde, hasta }` de `opcionesValidas(sala?.meta?.opciones)`. `movil/espera.js` pinta `textoOpciones(sala.meta.opciones)` en un `<p class="title-medium opciones-sala">` cuando el juego es `opening`.
- Textos de `'sin-openings'`, en la pantalla y en `vista-sala.js`: `'No hay bastantes canciones con las opciones de esta sala.'`

- [ ] **Step 1: Tests.**
```js
// tests/reglas-opening.test.js (sustituye los de opcionesValidas con epoca)
const hoy = new Date().getFullYear();
test('opcionesValidas: años, tipos, popularidad e inicio', () => {
  expect(opcionesValidas(undefined)).toEqual({ canciones: 15, modo: 'hablada', desde: 2000, hasta: hoy, tipos: 'op', popularidad: 'conocidos', inicio: 'principio' });
  expect(opcionesValidas({ canciones: '10', modo: 'escrita', desde: '2005', hasta: 2015, tipos: 'op-ed', popularidad: 'todos', inicio: 'azar' }))
    .toEqual({ canciones: 10, modo: 'escrita', desde: 2005, hasta: 2015, tipos: 'op-ed', popularidad: 'todos', inicio: 'azar' });
  expect(opcionesValidas({ desde: 2015, hasta: 2005 })).toMatchObject({ desde: 2005, hasta: 2015 });
  expect(opcionesValidas({ desde: 1950, hasta: 3000 })).toMatchObject({ desde: 1980, hasta: hoy });
  expect(opcionesValidas({ desde: 'x', hasta: 2001.5, tipos: 'insert', popularidad: 1, inicio: 'medio' }))
    .toMatchObject({ desde: 2000, hasta: hoy, tipos: 'op', popularidad: 'conocidos', inicio: 'principio' });
  expect(opcionesValidas({ epoca: '2010s' })).not.toHaveProperty('epoca');
});
```
```js
// tests/catalogo-opening.test.js
const azarCon = (s) => () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
const t = (id, franquicia, anio = 2010, tipo = 'OP', puesto = 1) => ({ id, anime: franquicia, ingles: null, sinonimos: [], cancion: `c${id}`, artistas: ['X'], anio, tipo, secuencia: 1, puesto, franquicia, audio: `a${id}` });
const filtros = { desde: 2000, hasta: 2020, tipos: 'op', popularidad: 'conocidos' };
test('elegirMazo filtra por años, tipo y popularidad', () => {
  const l = [t(1, 'a'), t(2, 'b', 1995), t(3, 'c', 2010, 'ED'), t(4, 'd', 2010, 'OP', 13), t(5, 'e')];
  expect(elegirMazo(l, { ...filtros, cantidad: 9 }).map((o) => o.id).sort()).toEqual([1, 5]);
  expect(elegirMazo(l, { ...filtros, popularidad: 'todos', cantidad: 9 }).map((o) => o.id).sort()).toEqual([1, 4, 5]);
  expect(elegirMazo(l, { ...filtros, tipos: 'ed', cantidad: 9 }).map((o) => o.id)).toEqual([3]);
});
test('elegirMazo reparte por franquicia: una con 100 canciones no sale en casi todas (semilla 12345)', () => {
  const l = [...Array.from({ length: 100 }, (_, i) => t(100 + i, 'naruto')), t(1, 'b'), t(2, 'c'), t(3, 'd'), t(4, 'e')];
  const azar = azarCon(12345); let con = 0;
  for (let i = 0; i < 1000; i++) if (elegirMazo(l, { ...filtros, cantidad: 2 }, azar).some((o) => o.franquicia === 'naruto')) con++;
  expect(con).toBeGreaterThan(300); expect(con).toBeLessThan(500); // lo esperado: 2 de 5 = 400
});
test('elegirMazo: una por franquicia, nunca la misma canción, y la misma semilla da el mismo mazo', () => {
  // a y b solo tienen la misma canción (c1 de X): sale una de las dos. c tiene dos: sale una.
  const l = [t(1, 'a'), { ...t(2, 'b'), cancion: 'c1' }, t(3, 'c'), t(4, 'c')];
  const m = elegirMazo(l, { ...filtros, cantidad: 9 }, azarCon(7));
  expect(m).toHaveLength(2);
  expect(m.filter((o) => o.franquicia === 'c')).toHaveLength(1);
  expect(m.filter((o) => o.franquicia === 'a' || o.franquicia === 'b')).toHaveLength(1);
  expect(elegirMazo(l, { ...filtros, cantidad: 9 }, azarCon(7))).toEqual(m);
});
```
```js
// tests/ui-opening.test.js (sustituye el de textoOpciones)
test('textoOpciones', () => {
  expect(textoOpciones({})).toBe(`15 canciones · Respuesta hablada · 2000–${hoy} · Solo openings · Conocidos · Desde el principio`);
  expect(textoOpciones({ canciones: 10, modo: 'escrita', desde: 2005, hasta: 2015, tipos: 'op-ed', inicio: 'azar' }))
    .toBe('10 canciones · Respuesta escrita · 2005–2015 · Openings y endings · Conocidos · Inicio al azar');
  expect(textoOpciones({ desde: 1995, hasta: 1995, tipos: 'ed', popularidad: 'todos' })).toBe('15 canciones · Respuesta hablada · 1995 · Solo endings · Todos · Desde el principio');
});
```
En el resumen, la popularidad se escribe «Conocidos» o «Todos», y el inicio «Desde el principio» o «Inicio al azar». En el formulario se usan los `NOMBRE_*`.
```js
// tests/anfitrion-opening.test.js
test('crear carga solo los años de la sala y hace el mazo con sus filtros', async () => {
  const cargar = vi.fn(async () => [1, 2, 3, 4, 5, 6].map((i) => ({ ...op(i, `A${i}`, 2011), tipo: i % 2 ? 'ED' : 'OP', puesto: 1, franquicia: `f${i}` })));
  const r = await juegoOpening.crear(() => [{ id: 'u1', nombre: 'Ana' }], { canciones: 5, desde: 2010, hasta: 2012, tipos: 'ed', popularidad: 'todos' }, { cargar });
  expect(cargar).toHaveBeenCalledWith({ desde: 2010, hasta: 2012 });
  expect(r).toEqual({ error: 'sin-openings' }); // 3 ED < MIN_OPENINGS
});
```
```js
// tests/db/reglas-db.test.js, en 'meta solo admite los campos y valores previstos'
await assertSucceeds(set(nodo, meta({ juego: 'opening', opciones: { canciones: 15, modo: 'escrita', desde: 1980, hasta: 2026, tipos: 'op-ed', popularidad: 'conocidos', inicio: 'principio' } })));
```
- [ ] **Step 2: Ejecutar** `npm test`. Esperado: FAIL.
- [ ] **Step 3: Implementar.** Quitar `epocas.js` y todos sus imports. Con `grep -rn "epocas\|rangoEpoca\|enEpoca\|EPOCA" src tests herramientas` no debe quedar nada del opening; la `epoca` del juego del año (`inicio.js`, `musica.js`, `aqui.js`) se queda.
- [ ] **Step 4: Ejecutar** `npm test`, `npm run build` y `npm run test:db`. Esperado: PASS.
- [ ] **Step 5: Commit** `feat: años, tipos, popularidad e inicio en las opciones y mazo por franquicia (closes #?)`.

### Task 4: Formulario de crear sala con años, canciones, popularidad e inicio (#27)

**Files:**
- Modify: `src/inicio.js` (`montarCrear`), `src/ui/opening.js`, `src/inicio.css` (si hace falta, para los dos años en línea)
- Test: `tests/ui-opening.test.js`

**Interfaces:**
- Consumes: `cargarIndice()` (Task 2), `contarFranquicias` y `AÑO_MIN`/`AÑO_ACTUAL` (Task 1), `opcionesValidas`, `TIPOS`, `POPULARIDADES`, `INICIOS` y `NOMBRE_*` (Task 3), `crearAviso`, `crearSala({ juego, opciones })`.
- Produces, en `ui/opening.js`: `textoSeleccion(animes: number, canciones: number): { vale: boolean, texto: string }`.

**El formulario** (en `.opciones-opening`, en este orden):
- «Número de canciones»: el select `canciones` de hoy, con la etiqueta cambiada para que no choque con el siguiente.
- «Respuesta»: sin cambios.
- «Años»: dos `md-outlined-select`, `desde` («Desde») y `hasta` («Hasta»), con los años de `AÑO_MIN` a `AÑO_ACTUAL`. Por defecto, 2000 y `AÑO_ACTUAL`.
- «Canciones» (`tipos`), «Popularidad» (`popularidad`) e «Inicio» (`inicio`), con los `NOMBRE_*` y sus valores por defecto.
- `opcionesOpening()` pasa los seis valores por `opcionesValidas`.
- **El recuento:**
  - Al cambiar `.opciones-opening`, o al elegir el juego opening, se carga el índice (`cargarIndice()`, una vez) y la nota `.cabida` muestra `textoSeleccion(contarFranquicias(indice, o), o.canciones).texto`. La nota se ve también en el opening.
  - Al enviar, si el índice aún no ha llegado, se espera. Si `vale` es `false`, se avisa con ese texto (`avisar`) y no se crea la sala.
  - Si el índice no carga, se deja crear la sala: el anfitrión ya responde `'sin-openings'`.
- El juego del año no cambia: sus selects, su nota de cabida y su envío siguen igual.

- [ ] **Step 1: Test.**
```js
test('textoSeleccion', () => {
  expect(textoSeleccion(46, 15)).toEqual({ vale: true, texto: 'Hay 46 animes con esta selección.' });
  expect(textoSeleccion(1, 1)).toEqual({ vale: true, texto: 'Hay 1 anime con esta selección.' });
  expect(textoSeleccion(12, 15)).toEqual({ vale: false, texto: 'Con esta selección hay 12 animes y la partida tiene 15 canciones. Amplía los años o los tipos de canción, o elige menos canciones.' });
  expect(textoSeleccion(0, 5)).toEqual({ vale: false, texto: 'Con esta selección no hay ningún anime. Amplía los años o los tipos de canción.' });
});
```
- [ ] **Step 2: Ejecutar** `npm test`. Esperado: FAIL.
- [ ] **Step 3: Implementar** `textoSeleccion` y el formulario.
- [ ] **Step 4: Ejecutar** `npm test` y `npm run build`. Esperado: PASS. Con `npm run dev:emulador`, comprobar:
  - con 2025–2025, solo endings y solo conocidos, la nota dice pocos animes y no se crea la sala;
  - la sala creada sin tocar nada muestra en la sala de espera `15 canciones · Respuesta hablada · 2000–<año> · Solo openings · Conocidos · Desde el principio`.
- [ ] **Step 5: Commit** `feat: crear sala con años, tipo de canción, popularidad e inicio, y recuento de animes (closes #?)`.

### Task 5: Endings y sagas en la partida (#28)

**Files:**
- Modify: `src/ui/opening.js` (`htmlSolucion`), `src/juego-opening/reglas.js` (`candidatos`), `src/juego-opening/catalogo.js` (`sugerenciasDe`)
- Test: `tests/ui-opening.test.js`, `tests/reglas-opening.test.js`, `tests/catalogo-opening.test.js`, `tests/partida-opening.test.js`

**Interfaces:**
- Cambia: `htmlSolucion(o)` dice el tipo y el número, por ejemplo `Opening 2 · 2019` o `Ending 1 · 2019`. Sin `tipo`, cuenta como opening.
- Cambia: `candidatos(opening, 'anime')` es `[anime, ingles, ...sinonimos, ...(saga ?? [])]`, sin vacíos.
- Cambia: en `sugerenciasDe(catalogo).animes` entran también los nombres de `saga`. Las sugerencias del móvil (Task 3) cubren todo el rango de años de la sala, sin filtrar por tipo ni por popularidad.

- [ ] **Step 1: Tests.**
```js
test('htmlSolucion dice Opening N o Ending N', () => {
  expect(htmlSolucion({ anime: 'A', cancion: 'C', artistas: [], tipo: 'OP', secuencia: 2, anio: 2019 })).toContain('Opening 2 · 2019');
  expect(htmlSolucion({ anime: 'A', cancion: 'C', artistas: [], tipo: 'ED', secuencia: 1, anio: 2019 })).toContain('Ending 1 · 2019');
});
test('la saga vale para el anime; otra saga no, y las cifras siguen mandando', () => {
  const jojo = { ...op(1, 'JoJo no Kimyou na Bouken Part 4', null, 'Crazy Noisy Bizarre Town', 'THE DU', 2016), saga: ["JoJo's Bizarre Adventure", 'JoJo'] };
  expect(acierta('JoJo', candidatos(jojo, 'anime'))).toBe(true);
  expect(acierta('jojos bizarre adventure', candidatos(jojo, 'anime'))).toBe(true);
  expect(acierta('Gundam', candidatos(jojo, 'anime'))).toBe(false);
  expect(acierta('JoJo Part 5', candidatos(jojo, 'anime'))).toBe(false);
});
test('sugerenciasDe incluye los nombres de saga', () => {
  expect(sugerenciasDe([{ ...t(1, 'x'), anime: 'Bakemonogatari', saga: ['Monogatari'] }]).animes).toEqual(['Bakemonogatari', 'Monogatari']);
});
// tests/partida-opening.test.js
test('la saga no sale en publico antes de revelar', () => {
  const g = crearPartida(participantes, {}, [{ ...openings[0], saga: ['JoJo'] }, ...openings.slice(1)]);
  expect(JSON.stringify(aPublico(g))).not.toContain('JoJo');
  procesarAccion(g, { tipo: 'revelar', datos: { carta: g.actual.id } }, { esMando: true, ahora: 0 });
  expect(aPublico(g).actual.saga).toEqual(['JoJo']);
});
```
En `tests/reglas-opening.test.js` se importa `acierta` de `comparar.js`.
- [ ] **Step 2: Ejecutar** `npm test`. Esperado: FAIL.
- [ ] **Step 3: Implementar** los tres cambios.
- [ ] **Step 4: Ejecutar** `npm test`. Esperado: PASS.
- [ ] **Step 5: Commit** `feat: endings con su número al revelar y la saga cuenta como acierto del anime (closes #?)`.

### Task 6: Inicio en un punto al azar (#29)

**Files:**
- Modify: `src/online/partida-opening.js` (`crearPartida`, `aPublico`), `src/online/pantalla/opening.js` (`montarOpeningPantalla`)
- Test: `tests/partida-opening.test.js`, `tests/vista-opening.test.js`

**Interfaces:**
- Consumes: `opcionesValidas(o).inicio` (Task 3), `crearReproductor(contenedor, { alError })` → `{ audio, sonar, poner, alternar, alCambiar, parar }`, `FRAGMENTO_MS`.
- Cambia: `crearPartida(participantes, opciones, openings, azar = Math.random)`. Cada canción del mazo recibe `inicio: azar()` si `opcionesValidas(opciones).inicio === 'azar'`, y `inicio: 0` si no. Se sortea al repartir, en privado. `juegoOpening.crear` no cambia de firma.
- Cambia: `aPublico(g)` quita de `actual` `audio`, `video` e `inicio`.
- Produces, en `pantalla/opening.js`:
  - `puntoDeInicio(inicio: number, duracion: number): number`, en segundos: `inicio × max(0, duracion − FRAGMENTO_MS/1000)`. Da `0` si la duración no es finita y mayor que 0, o si `inicio` no es un número.
  - `finDelFragmento(inicio, duracion): number`, que es `puntoDeInicio(…) + FRAGMENTO_MS/1000`.

**En la pantalla:**
- Al poner una canción nueva, `arranque = null`.
- En `loadedmetadata` del audio de esa canción: `arranque = puntoDeInicio(g.actual.inicio, audio.duration)` y `audio.currentTime = arranque`. Después, si `g.reproduciendo.pausado` es `false`, llama a `musica.sonar()`.
- `ajustarAudio` solo llama a `musica.sonar()` cuando `arranque !== null`. Así no suena el principio ni un instante.
- `timeupdate` y `pasado()` cortan en `currentTime >= arranque + FRAGMENTO_MS/1000`, en vez de en `currentTime * 1000 >= FRAGMENTO_MS`. Mientras `arranque` es `null`, no cortan.
- Al recargar, la canción vuelve al mismo punto, porque `inicio` está guardado en `g`.

- [ ] **Step 1: Tests.**
```js
// tests/vista-opening.test.js
test('puntoDeInicio y finDelFragmento', () => {
  expect([puntoDeInicio(0.5, 90), puntoDeInicio(0, 90), puntoDeInicio(1, 90), puntoDeInicio(0.7, 20), puntoDeInicio(0.5, NaN), puntoDeInicio(0.5, Infinity), puntoDeInicio(undefined, 90)])
    .toEqual([30, 0, 60, 0, 0, 0, 0]);
  expect([finDelFragmento(0.5, 90), finDelFragmento(0, 90)]).toEqual([60, 30]);
});
```
```js
// tests/partida-opening.test.js
test('crearPartida sortea el inicio de cada canción solo con inicio al azar', () => {
  const azar = vi.fn().mockReturnValueOnce(0.25).mockReturnValueOnce(0.5).mockReturnValue(0.75);
  const g = crearPartida(participantes, { inicio: 'azar' }, openings.slice(0, 3), azar);
  expect([g.actual.inicio, ...g.mazo.map((o) => o.inicio)]).toEqual([0.25, 0.5, 0.75]);
  const h = crearPartida(participantes, {}, openings.slice(0, 3), azar);
  expect([h.actual.inicio, ...h.mazo.map((o) => o.inicio)]).toEqual([0, 0, 0]);
});
test('publico no lleva ni audio, ni video, ni inicio, en ninguna fase', () => {
  const g = crearPartida(participantes, { inicio: 'azar' }, openings.map((o) => ({ ...o, video: 'https://v.animethemes.moe/x.webm' })), () => 0.5);
  expect(aPublico(g).actual).toEqual({ id: g.actual.id });
  procesarAccion(g, { tipo: 'revelar', datos: { carta: g.actual.id } }, { esMando: true, ahora: 0 });
  for (const campo of ['audio', 'video', 'inicio']) expect(aPublico(g).actual).not.toHaveProperty(campo);
  expect(aPublico(g)).not.toHaveProperty('mazo');
});
```
- [ ] **Step 2: Ejecutar** `npm test`. Esperado: FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Ejecutar** `npm test`. Esperado: PASS. Con `npm run dev:emulador` y una sala con inicio al azar:
  - la canción empieza a mitad, se corta a los 30 s de empezar, y al recargar la pantalla vuelve al mismo punto;
  - con «Desde el principio», todo va como hoy.
- [ ] **Step 5: Commit** `feat: inicio de la canción en un punto al azar, sin salir del anfitrión (closes #?)`.

### Task 7: Vídeo de fondo al revelar (#30)

**Files:**
- Create: `src/online/pantalla/video-fondo.js`, `tests/video-fondo.test.js`
- Modify: `src/online/pantalla/opening.js` (`montarOpeningPantalla`), `src/online/online.css`

**Interfaces:**
- Consumes: `g.actual.video` (Task 2), el `musica.audio` de `crearReproductor`.
- Produces, en `video-fondo.js`:
  - `MARGEN_VIDEO_S`.
  - `videoQueToca(g): string|null`: `g.actual?.video ?? null` solo si `g.fase === 'revelada'`, y `null` en cualquier otro caso.
  - `ajustarVideo(video, audio, margen = MARGEN_VIDEO_S): boolean`: si `|video.currentTime − audio.currentTime| > margen`, iguala `video.currentTime` al del audio y devuelve `true`.
  - `crearVideoFondo(contenedor, audio, { crear = () => document.createElement('video') } = {}): { mostrar(src: string|null): void, soltar(): void }`. El `<video class="video-fondo">` va en `contenedor`, fuera del `main` que se repinta, con `muted`, `playsInline` y `preload = 'auto'`.
    - `mostrar(src)` con el mismo `src` no hace nada.
    - Con otro `src`, lo pone. En `loadedmetadata` iguala `currentTime` al del audio y llama a `play()`. Con `playing`, añade la clase `visible`.
    - Con `error`, o si `play()` se rechaza, se comporta como `mostrar(null)`.
    - `mostrar(null)` quita `visible`, pausa y corta la descarga con `removeAttribute('src')` y `load()`, solo si había `src`.
    - Mientras se ve, en cada `timeupdate` del audio llama a `ajustarVideo`, y sigue a `pause` y `play` del audio.
    - `soltar()` hace `mostrar(null)` y quita los oyentes del audio.
- En `montarOpeningPantalla`:
  - cada `pintar` llama a `video.mostrar(videoQueToca(g))`, de modo que al pasar a la siguiente canción o a `final` el vídeo se quita;
  - `desmontar()` llama a `video.soltar()`.
- CSS:
  - `.video-fondo` va fijo a pantalla completa con `object-fit: cover`, detrás del contenido, con `opacity: 0`, `transition: opacity .8s` y oscurecido (`filter: brightness(.35)`) para que la solución se lea bien;
  - `.video-fondo.visible` tiene `opacity: 1`;
  - el fondo de `.opening-pantalla` se deja transparente para que el vídeo se vea detrás.

- [ ] **Step 1: Tests.** `mostrar(null)` comprueba si hay `src` con `video.src`. Un evento que llega después de quitar el `src` no hace nada.
```js
class Falso extends EventTarget {
  currentTime = 0; src = ''; cargas = 0; clases = new Set();
  classList = { add: (c) => this.clases.add(c), remove: (c) => this.clases.delete(c), contains: (c) => this.clases.has(c) };
  removeAttribute(n) { if (n === 'src') this.src = ''; } load() { this.cargas++; } play() { return Promise.resolve(); } pause() {}
}
const montar = () => { const v = new Falso(); const audio = new Falso(); return { v, audio, f: crearVideoFondo({ append() {} }, audio, { crear: () => v }) }; };
const enviar = (el, tipo) => el.dispatchEvent(new Event(tipo));
const visible = (v) => v.classList.contains('visible');
test('videoQueToca: solo en revelada', () => {
  const g = (fase) => ({ fase, actual: { id: 1, video: 'v.webm' } });
  expect(['sonando', 'pulsado', 'respondiendo', 'final'].map((f) => videoQueToca(g(f)))).toEqual([null, null, null, null]);
  expect(videoQueToca(g('revelada'))).toBe('v.webm'); expect(videoQueToca({ fase: 'revelada', actual: { id: 1 } })).toBe(null);
});
test('ajustarVideo corrige solo pasado el margen', () => {
  const v = { currentTime: 10.2 }; expect(ajustarVideo(v, { currentTime: 10 })).toBe(false);
  v.currentTime = 10.4; expect(ajustarVideo(v, { currentTime: 10 })).toBe(true); expect(v.currentTime).toBe(10);
});
test('mostrar(null) sin haber mostrado nada no carga nada', () => {
  const { v, f } = montar(); f.mostrar(null); expect(v.src).toBe(''); expect(v.cargas).toBe(0);
});
test('se ve al empezar a reproducirse, en el punto del audio; el mismo src no recarga', () => {
  const { v, audio, f } = montar(); audio.currentTime = 42; f.mostrar('v.webm');
  expect(v.src).toBe('v.webm'); enviar(v, 'loadedmetadata'); expect(v.currentTime).toBe(42);
  expect(visible(v)).toBe(false); enviar(v, 'playing'); expect(visible(v)).toBe(true);
  f.mostrar('v.webm'); expect(v.cargas).toBe(0);
});
test('si falla, no se ve y se corta la descarga', () => {
  const { v, f } = montar(); f.mostrar('v.webm'); enviar(v, 'error');
  expect(visible(v)).toBe(false); expect(v.src).toBe(''); expect(v.cargas).toBe(1);
});
test('siguiente canción mientras carga: se corta la descarga y nunca llega a verse', () => {
  const { v, f } = montar(); f.mostrar('v.webm'); f.mostrar(null); enviar(v, 'playing');
  expect(visible(v)).toBe(false); expect(v.src).toBe(''); expect(v.cargas).toBe(1);
});
test('mientras se ve, se resincroniza con el audio', () => {
  const { v, audio, f } = montar(); f.mostrar('v.webm'); enviar(v, 'loadedmetadata'); enviar(v, 'playing');
  audio.currentTime = 50; v.currentTime = 49; enviar(audio, 'timeupdate'); expect(v.currentTime).toBe(50);
});
```
- [ ] **Step 2: Ejecutar** `npm test`. Esperado: FAIL.
- [ ] **Step 3: Implementar** `video-fondo.js`, conectarlo en la pantalla y añadir el CSS.
- [ ] **Step 4: Ejecutar** `npm test`. Esperado: PASS.
- [ ] **Step 5 (controlador): Comprobar en Chrome** con `npm run dev` y el catálogo real:
  - al revelar, el vídeo aparece con un fundido, oscurecido, sin sonido y al compás del audio, y la solución se lee bien;
  - en la pestaña Red no hay ninguna petición a `v.animethemes.moe` antes de revelar;
  - al pulsar «Siguiente», el vídeo desaparece y su descarga se corta.
- [ ] **Step 6: Commit** `feat: vídeo de fondo sin sonido y sincronizado al revelar (closes #?)`.

### Task 8: Envío automático de la respuesta escrita (#31)

**Files:**
- Modify: `src/online/repo.js`, `src/online/anfitrion.js`, `src/online/vista-sala.js` (`pintarPantalla`), `src/online/pantalla/opening.js` (`restante`), `src/online/movil/opening.js`, `src/online/movil/opening-estado.js`
- Test: `tests/opening-movil.test.js`, `tests/anfitrion.test.js`

**Interfaces:**
- Consumes: `ahoraServidor()`, `datosRespuesta(p, campos)`, `crearCandado`, `MARGEN_MS`.
- Produces, en `repo.js`: `desfaseServidor(): Promise<number>`, el valor de `.info/serverTimeOffset`. `ahoraServidor()` pasa a ser `Date.now() + await desfaseServidor()`.
- Produces, en `anfitrion.js`: `relojServidor(desfase: number): { ahora(), cada(ms, fn) }`, el `RELOJ` de hoy con `ahora = () => Date.now() + desfase`. El objeto que devuelve `arrancarAnfitrion` añade `ahora: () => reloj.ahora()`.
  - `vista-sala.js` arranca el anfitrión con `reloj: relojServidor(await repo.desfaseServidor())`. Así `turno.limite` está en hora del servidor. El juego del año no usa `ahora`.
- Cambia: en `pantalla/opening.js`, la cuenta de la escrita es `turno.limite − (anfitrion.ahora?.() ?? Date.now())`.
- Produces, en `opening-estado.js`:
  - `ENVIO_SOLO_MS`.
  - `debeEnviarSolo({ restante: number, campos: {cancion, artista, anime}, enviada: boolean }): boolean`: `restante <= ENVIO_SOLO_MS`, no se ha enviado aún, y algún campo tiene texto tras `trim`.
- Cambia, en `movil/opening.js`:
  - al montar, `desfaseServidor()` guarda `desfase` (hasta que llegue, vale `0`);
  - en escrita, `restante() = p.ronda.turno.limite − (Date.now() + desfase)`; `formDesde` desaparece;
  - el envío de `submit` pasa a una función `enviarRespuesta()`, que también llama el `setInterval` del reloj cuando `debeEnviarSolo({ restante: restante(), campos, enviada: enviada === claveForm })` y la vista es `mi-turno` en escrita. Pasa por el mismo candado y la misma marca `enviada`, y lleva la carta de `datosRespuesta(p, …)`;
  - con la respuesta enviada, `ajustarFormulario` desactiva también los campos, no solo el botón.

- [ ] **Step 1: Tests.**
```js
// tests/opening-movil.test.js
test('debeEnviarSolo: a 0,5 s del límite, con algo escrito y una sola vez', () => {
  const campos = { cancion: '', artista: ' ', anime: 'Naruto' };
  expect(debeEnviarSolo({ restante: 600, campos, enviada: false })).toBe(false);
  expect(debeEnviarSolo({ restante: 500, campos, enviada: false })).toBe(true);
  expect(debeEnviarSolo({ restante: -200, campos, enviada: false })).toBe(true);
  expect(debeEnviarSolo({ restante: 400, campos, enviada: true })).toBe(false);
  expect(debeEnviarSolo({ restante: 400, campos: { cancion: '', artista: '  ', anime: '' }, enviada: false })).toBe(false);
});
```
```js
// tests/anfitrion.test.js
test('relojServidor suma el desfase del servidor', () => {
  vi.spyOn(Date, 'now').mockReturnValue(1000);
  expect(relojServidor(250).ahora()).toBe(1250); expect(relojServidor(-300).ahora()).toBe(700);
  vi.restoreAllMocks();
});
```
- [ ] **Step 2: Ejecutar** `npm test`. Esperado: FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Ejecutar** `npm test` y `npm run test:db`. Esperado: PASS. Con `npm run dev:emulador`, en escrita:
  - lo escrito sin enviar llega solo al acabarse el tiempo y puntúa;
  - con los campos vacíos no se envía nada y cuenta como fallo;
  - pulsar «Enviar» en el último medio segundo no envía dos veces.
- [ ] **Step 5: Commit** `feat: la respuesta escrita se envía sola al acabarse el tiempo (closes #?)`.

### Task 9: Jugar en esta pestaña (#32)

**Files:**
- Create: `src/online/pestanas.js`, `tests/pestanas.test.js`
- Modify: `src/online/firebase.js`, `src/online/vista-sala.js` (`montarSala`)
- Test: `tests/pestanas.test.js`

**Por qué hace falta el canal entre pestañas** (decisión del planificador):
- Hoy, una segunda pestaña del anfitrión que abre la sala:
  - en la sala de espera, monta otra pantalla con su bucle de anfitrión;
  - con la partida empezada, se queda con ella nada más abrir (`reclamar`), y el aviso sale en la pestaña **vieja**.
- En ninguno de los dos casos la pestaña nueva llega a ver el aviso con «Jugar en esta pestaña».
- Con un `BroadcastChannel`, la pestaña nueva pregunta primero si hay otra pantalla abierta. Si contesta alguna, enseña el aviso **sin arrancar el anfitrión**. «Usar esta pestaña» pide a la otra que lo deje y entonces arranca. Sin `BroadcastChannel`, todo sigue como hoy.
- Es el mismo mecanismo de sala para los dos juegos.

**Interfaces:**
- Consumes: `parseRuta(hash)` (`router.js`), `iniciarFirebase()` y `uidActual()`, `arrancarAnfitrion`, `rolEnSala`.
- Produces, en `firebase.js`:
  - `CLAVE_PESTANA`.
  - `salaDePestana(): string|null`. Devuelve el código guardado en `sessionStorage[CLAVE_PESTANA]` si coincide con `parseRuta(location.hash).codigo`. Si no coincide, borra la marca y devuelve `null`. Sin `sessionStorage`, como en Node o en los tests de la base de datos, devuelve `null`.
  - `jugarEnEstaPestana(c): void`: guarda la marca y llama a `location.reload()`.
  - `dejarPestana(): boolean`: borra la marca y dice si la había.
  - `iniciarFirebase()`:
    - con `salaDePestana()`, usa `initializeApp(config, 'pestana')`, `initializeAuth(app, { persistence: browserSessionPersistence })` y `getDatabase(app)`, con los mismos emuladores en modo `test` o `emulador`;
    - sin marca, hace lo de hoy;
    - nunca llama a `signOut` ni a `setPersistence`, ni toca la app por defecto en modo pestaña.
- Produces, en `pestanas.js` (el canal se llama `hits-teams-sala-${c}`, y `Canal` es `globalThis.BroadcastChannel` si no se pasa otro):
  - `ESPERA_PANTALLA_MS`.
  - `anunciarPantalla(c, { alCeder = () => {}, Canal } = {}): () => void`. Contesta `{ tipo: 'aqui' }` a `{ tipo: 'hay' }` y, con `{ tipo: 'ceder' }`, llama a `alCeder`. Devuelve la función que cierra el canal.
  - `hayOtraPantalla(c, { esperaMs = ESPERA_PANTALLA_MS, Canal } = {}): Promise<boolean>`. Sin `Canal`, da `false`.
  - `pedirPantalla(c, { Canal } = {}): void`: envía `{ tipo: 'ceder' }`.
  - `htmlOtraPestana(): string`, el aviso de hoy con tres botones en este orden: `data-a="usar"` («Usar esta pestaña»), `data-a="jugar"` («Jugar en esta pestaña») y `data-a="inicio"` («Volver al inicio»). Añade la nota «Para jugar desde este ordenador, entra como un jugador más.»
- Cambia, en `vista-sala.js`:
  - `abrir()`: con el papel `pantalla`, si `await hayOtraPantalla(c)`, llama a `pintarOtraPestana()`; si no, a `pintarPantalla()`;
  - `pintarPantalla()` llama a `anunciarPantalla(c, { alCeder: pintarOtraPestana })`, y `pintarOtraPestana()` suelta ese anuncio y para el anfitrión;
  - `pintarOtraPestana()` pinta `htmlOtraPestana()`;
  - `'usar'` llama a `pedirPantalla(c)` antes de `pintarPantalla()`;
  - `'jugar'` llama a `jugarEnEstaPestana(c)`;
  - al desmontar la sala, si `dejarPestana()` devuelve `true`, llama a `location.reload()`. La ruta ya es la nueva, así que la pestaña vuelve a la identidad compartida.
  - Con la marca puesta, el uid es otro: `rolEnSala` da jugador, y la pestaña pide el nombre y se une como un jugador más.

- [ ] **Step 1: Tests.**
```js
// tests/pestanas.test.js
const almacen = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
function bus() { const canales = new Set(); return class { constructor(n) { this.n = n; this.onmessage = null; canales.add(this); }
  postMessage(d) { for (const c of canales) if (c !== this && c.n === this.n) queueMicrotask(() => c.onmessage?.({ data: d })); } close() { canales.delete(this); } }; }
beforeEach(() => { vi.resetModules(); vi.stubGlobal('sessionStorage', almacen()); vi.stubGlobal('location', { hash: '#/sala/ABCD', reload: vi.fn() }); });
afterEach(() => { vi.unstubAllGlobals(); vi.doUnmock('firebase/app'); vi.doUnmock('firebase/auth'); vi.doUnmock('firebase/database'); });

test('salaDePestana: solo en la sala marcada; en otra ruta se borra la marca', async () => {
  const f = await import('../src/online/firebase.js');
  expect(f.salaDePestana()).toBe(null);
  f.jugarEnEstaPestana('ABCD'); expect(location.reload).toHaveBeenCalledOnce(); expect(f.salaDePestana()).toBe('ABCD');
  location.hash = '#/'; expect(f.salaDePestana()).toBe(null); expect(sessionStorage.getItem(f.CLAVE_PESTANA)).toBe(null);
  expect(f.dejarPestana()).toBe(false);
});
test('sin sessionStorage (Node), no hay pestaña de jugador', async () => {
  vi.stubGlobal('sessionStorage', undefined); expect((await import('../src/online/firebase.js')).salaDePestana()).toBe(null);
});
test('la pestaña de jugador usa su propia app con sesión y no toca la identidad de la pantalla', async () => {
  const llamadas = espiarFirebase(); // vi.doMock de 'firebase/app', 'firebase/auth' y 'firebase/database' con vi.fn que lo apuntan
  sessionStorage.setItem('hits-teams:jugador-de-sala', 'ABCD');
  (await import('../src/online/firebase.js')).iniciarFirebase();
  expect(llamadas.initializeApp.mock.calls[0][1]).toBe('pestana');
  expect(llamadas.initializeAuth).toHaveBeenCalledWith(expect.anything(), { persistence: 'sesion' }); // browserSessionPersistence falso
  expect(llamadas.getAuth).not.toHaveBeenCalled(); expect(llamadas.signOut).not.toHaveBeenCalled(); expect(llamadas.setPersistence).not.toHaveBeenCalled();
});
test('sin marca, la app por defecto como hoy', async () => {
  const llamadas = espiarFirebase();
  (await import('../src/online/firebase.js')).iniciarFirebase();
  expect(llamadas.initializeApp.mock.calls[0]).toHaveLength(1); expect(llamadas.getAuth).toHaveBeenCalledOnce(); expect(llamadas.initializeAuth).not.toHaveBeenCalled();
});
test('hayOtraPantalla: sí con una pantalla anunciada, no sin ella ni sin BroadcastChannel; ceder llega a la otra', async () => {
  const { anunciarPantalla, hayOtraPantalla, pedirPantalla } = await import('../src/online/pestanas.js');
  const Canal = bus();
  expect(await hayOtraPantalla('ABCD', { Canal, esperaMs: 20 })).toBe(false);
  const alCeder = vi.fn(); const soltar = anunciarPantalla('ABCD', { alCeder, Canal });
  expect(await hayOtraPantalla('ABCD', { Canal, esperaMs: 20 })).toBe(true);
  expect(await hayOtraPantalla('ZZZZ', { Canal, esperaMs: 20 })).toBe(false);
  pedirPantalla('ABCD', { Canal }); await Promise.resolve(); expect(alCeder).toHaveBeenCalledOnce();
  soltar(); expect(await hayOtraPantalla('ABCD', { Canal, esperaMs: 20 })).toBe(false);
  expect(await hayOtraPantalla('ABCD', { Canal: undefined })).toBe(false);
});
test('htmlOtraPestana: usar, jugar e inicio', async () => {
  const h = (await import('../src/online/pestanas.js')).htmlOtraPestana();
  expect([...h.matchAll(/data-a="(\w+)"/g)].map((m) => m[1])).toEqual(['usar', 'jugar', 'inicio']);
  expect(h).toContain('Jugar en esta pestaña');
});
```
`espiarFirebase()` es una función del test. Registra con `vi.doMock` versiones falsas de `initializeApp`, `getAuth`, `initializeAuth`, `connectAuthEmulator`, `signInAnonymously`, `signOut`, `setPersistence`, `getDatabase` y `connectDatabaseEmulator`, más `browserSessionPersistence: 'sesion'`, y devuelve los `vi.fn`.
- [ ] **Step 2: Ejecutar** `npm test`. Esperado: FAIL.
- [ ] **Step 3: Implementar** `pestanas.js`, los cambios de `firebase.js` y los de `vista-sala.js`.
- [ ] **Step 4: Ejecutar** `npm test` y `npm run test:db`. Esperado: PASS; `tests/db/repo.test.js` sigue igual.
- [ ] **Step 5 (controlador): Comprobar en Chrome** con `npm run dev:emulador`, en los dos juegos:
  1. Crear sala; abrir el mismo enlace en otra pestaña. Debe salir el aviso con los tres botones, sin quitarle la sala a la primera.
  2. Pulsar «Jugar en esta pestaña», poner un nombre y entrar. Aparece como jugador en la pantalla, y la pantalla sigue llevando la sala.
  3. Recargar la pestaña de jugador: sigue siendo el mismo jugador.
  4. Empezar y jugar una canción desde esa pestaña.
  5. «Volver al inicio» desde la pestaña de jugador y crear otra sala: su anfitrión es la identidad compartida (al recargar, la pantalla la conserva).
  6. Con la partida empezada, abrir una tercera pestaña con el enlace: sale el aviso, y «Usar esta pestaña» se queda con la partida.
- [ ] **Step 6: Commit** `feat: el anfitrión puede jugar desde otra pestaña con una identidad propia (closes #?)`.

### Task 10: Barra de volumen en la pantalla de sala (#33)

**Files:**
- Create: `src/ui/volumen.js`, `tests/volumen.test.js`
- Modify: `src/ui/reproductor.js` (`crearReproductor`), `src/online/pantalla/opening.js` y `src/online/pantalla/partida.js` (pasan `conVolumen: true`), `src/main.js` (`import '@material/web/slider/slider.js'`), `src/online/online.css`

**Decisiones del controlador:**
- **Dónde sale:** solo en la pantalla de sala de los dos juegos, que es la única que suena. Los móviles, el mando y «Jugar aquí» no la llevan.
- **Cómo es:** un `md-slider` de 0 a 100, con un icono de altavoz y el nombre accesible «Volumen». Por defecto, 80.
- **Qué controla:** solo el `<audio>` de la música de `crearReproductor`. El vídeo de fondo va sin sonido, y el `<audio>` de precarga del opening no suena.
- **Cuándo cambia:** al momento, a mitad de canción y sin reiniciarla.
- **Dónde se guarda:** en `localStorage['hits:volumen']`. Aguanta recargas y salas nuevas, y nunca pasa por Firebase.

**Interfaces:**
- Consumes: `crearReproductor(contenedor, { alError })` → `{ audio, sonar, poner, alternar, alCambiar, parar }`.
- Produces, en `src/ui/volumen.js`:
  - `CLAVE_VOLUMEN`, `VOLUMEN_POR_DEFECTO`.
  - `leerVolumen(almacen = globalThis.localStorage): number`. Es un entero de 0 a 100: lo guardado, redondeado y recortado al rango. Da `VOLUMEN_POR_DEFECTO` si no hay nada guardado, si lo guardado no es un número, si no hay almacén o si este lanza un error.
  - `guardarVolumen(valor, almacen = globalThis.localStorage): number`. Recorta el valor igual, lo guarda como texto y lo devuelve. Si el almacén lanza un error, lo ignora.
  - `aplicarVolumen(audio, valor): void`: `audio.volume = recortado / 100`.
  - `htmlVolumen(valor): string`: `<div class="volumen">`, con un SVG de altavoz `aria-hidden="true"` y `<md-slider min="0" max="100" value="${valor}" aria-label="Volumen" labeled data-volumen>`.
- Cambia: `crearReproductor(contenedor, { alError = () => {}, conVolumen = false } = {})`.
  - Con `conVolumen`, añade al contenedor `htmlVolumen(leerVolumen())`, fuera de lo que se repinta, y aplica ese volumen al `audio` nada más crearlo.
  - En cada `input` del slider, llama a `aplicarVolumen(audio, guardarVolumen(slider.value))`.
  - Sin `conVolumen`, todo queda como hoy.
- CSS: `.volumen` va fija en una esquina inferior, con el icono y el slider en línea, sin tapar la barra de la sala ni los botones, y con los colores del tema.

- [ ] **Step 1: Tests.**
```js
// tests/volumen.test.js
const almacen = (inicial = {}) => { const m = new Map(Object.entries(inicial)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m }; };
test('leerVolumen: lo guardado, recortado a 0–100; 80 si no hay nada o no vale', () => {
  expect(leerVolumen(almacen())).toBe(80);
  expect(leerVolumen(almacen({ 'hits:volumen': '35' }))).toBe(35);
  expect(leerVolumen(almacen({ 'hits:volumen': '150' }))).toBe(100);
  expect(leerVolumen(almacen({ 'hits:volumen': '-4' }))).toBe(0);
  expect(leerVolumen(almacen({ 'hits:volumen': '42.6' }))).toBe(43);
  expect(leerVolumen(almacen({ 'hits:volumen': 'mucho' }))).toBe(80);
  expect(leerVolumen(undefined)).toBe(80);
  expect(leerVolumen({ getItem: () => { throw new Error('SecurityError'); } })).toBe(80);
});
test('guardarVolumen recorta y guarda; aplicarVolumen pasa a 0–1', () => {
  const a = almacen();
  expect(guardarVolumen(120, a)).toBe(100); expect(a.m.get('hits:volumen')).toBe('100');
  expect(guardarVolumen('25', a)).toBe(25); expect(leerVolumen(a)).toBe(25);
  expect(guardarVolumen(50, { setItem: () => { throw new Error('lleno'); } })).toBe(50);
  const audio = { volume: 1 };
  aplicarVolumen(audio, 80); expect(audio.volume).toBe(0.8);
  aplicarVolumen(audio, 0); expect(audio.volume).toBe(0);
  aplicarVolumen(audio, 300); expect(audio.volume).toBe(1);
});
test('htmlVolumen: md-slider de 0 a 100 con nombre accesible y el valor', () => {
  const h = htmlVolumen(35);
  expect(h).toContain('<md-slider'); expect(h).toContain('aria-label="Volumen"');
  expect(h).toContain('min="0"'); expect(h).toContain('max="100"'); expect(h).toContain('value="35"');
});
```
- [ ] **Step 2: Ejecutar** `npm test`. Esperado: FAIL, porque `volumen.js` no existe.
- [ ] **Step 3: Implementar** `volumen.js`, la opción `conVolumen` y el import de `md-slider`. Pasar `conVolumen: true` en las dos pantallas de sala.
- [ ] **Step 4: Ejecutar** `npm test` y `npm run build`. Esperado: PASS.
- [ ] **Step 5 (controlador): Comprobar en Chrome** con `npm run dev:emulador`:
  - en una partida de cada juego, mover la barra a mitad de canción cambia el volumen al momento, sin reiniciarla;
  - al recargar y al crear otra sala, la barra conserva el valor;
  - los móviles y «Jugar aquí» no la tienen.
- [ ] **Step 6: Commit** `feat: barra de volumen en la pantalla de sala (closes #?)`.
