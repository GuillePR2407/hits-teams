# Fase 2: Adivina el opening — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Añadir a las salas online el juego "Adivina el opening": openings de anime de AnimeThemes que suenan en la pantalla de sala, pulsador en el móvil, puntos por partes (canción 2, artista 1, anime 3) y dos modos de respuesta, hablada y escrita.

**Architecture:** Mismo patrón que la fase 1. La lógica del juego es pura y se prueba con Vitest: `src/juego-opening/reglas.js`, más el adaptador `src/online/partida-opening.js`, que exporta los mismos nombres que `partida-anio.js`. El bucle del anfitrión (`anfitrion.js`) elige el módulo según `meta.juego` y añade un reloj (`tick`) para la ventana del pulsador y el tiempo de respuesta. AnimeThemes se lee desde el navegador de la pantalla de sala con `fetch` inyectable, y se prueba con una respuesta real guardada como fixture.

**Tech Stack:** Vite, Vitest, Firebase Realtime Database + Anonymous Auth (fase 1), `@material/web`, la JSON:API pública de AnimeThemes (`https://api.animethemes.moe`), `<audio>` HTML con los `.ogg` de AnimeThemes.

**Spec:** `docs/superpowers/specs/2026-12-27-salas-online-design.md` (sección "Adivina el opening (fase 2)"). Este plan se apoya en las interfaces de `docs/superpowers/plans/2026-12-27-fase-1-salas-y-juego-del-anio.md` y en las decisiones del ledger `.superpowers/sdd/2026-12-27-fase-1-salas-y-juego-del-anio/progress.md`.

**Decisiones del usuario (27/12/2026, tras revisar el plan):** (1) los openings se filtran por una **época** que se elige al crear la sala, como en el juego del año; (2) se puede empezar con **1 jugador**; (3) modo escrita con **20 s** para responder (más el margen de 1,5 s), y **hablada** sigue siendo el modo por defecto.

## Global Constraints

- Openings solo de **AnimeThemes**, por su JSON:API pública: base `https://api.animethemes.moe`, sin autenticación, máximo **90 peticiones por minuto** (cabeceras `X-RateLimit-Limit` / `X-RateLimit-Remaining`; al pasarse, `429` con `Retry-After`), `page[size]` máximo **100** y CORS abierto (`allowed_origins: ['*']`).
- Puntos: **canción 2, artista 1, anime 3** (máximo 6 por canción). Juego individual: cada móvil es un jugador, y quien entra tarde empieza con 0 puntos.
- El primero que pulsa responde: gana la pulsación con menor `serverTimestamp` (`accion.hora`).
- Fallo total: el pulsador se reabre para el resto, la música sigue y quien falló no puede volver a pulsar en esa canción. Acierto parcial: los demás pueden rebotar las partes que falten.
- Opciones al crear la sala: número de canciones (por defecto **15**), modo de respuesta (**`hablada`** o **`escrita`**) y **época** (por defecto "Todas (2000–hoy)").
- La música suena solo en la pantalla de sala. El mando de anfitrión va en el móvil de quien organiza.
- Sin protección contra trampas. Los móviles no muestran la solución antes de revelarla; el mando la ve después de "Ver respuesta". En los datos no se oculta.
- Plan Spark de Firebase, sin Cloud Functions: toda la lógica corre en la pantalla de sala.
- Interfaz en español y Material 3 (`@material/web` y tema de `src/tema/`). El pulsador ocupa al menos media pantalla del móvil. Seguir la guía `frontend-design:frontend-design` en las pantallas.
- Se reutilizan por nombre, sin redefinirlos, `repo.js`, `sala.js`, `arrancarAnfitrion(c, repo, …)`, el router (`parseRuta`, `ir`, `arrancarRouter`), `ui/*` (`esc`, `crearAviso`, `enviarConEnter`, `enfocar`), `intentarReproducir`, la sala de espera, el mando (`htmlPanelMando`, `accionesMando`) y el modelo de datos de la fase 1.
- Ledger de la fase 1: R1 (no se hace push a `main`; los `closes #n` se cierran al fusionar), R2 (se permiten retoques pequeños en archivos fuera de **Files** si los pasos lo exigen), R4 revisada (Java en `C:/Program Files/Eclipse Adoptium/jdk-21.0.13.10002-hotspot/bin`, que se antepone al `PATH`; `npm run test:db` se ejecuta en local) y R7 (el token del mando va en `salas/{c}/solicitudes/{uid}`).
- Cada commit cita su issue (`(#n)`); el último commit de cada issue usa `closes #n`.

## Valores fijados (todas las tareas)

| Nombre | Valor | Dónde |
|---|---|---|
| `PUNTOS` | `{ cancion: 2, artista: 1, anime: 3 }` | reglas.js |
| `PARTES` | `['cancion', 'artista', 'anime']` | reglas.js |
| `OPCIONES_CANCIONES` | `[5, 10, 15, 20, 30]`, por defecto `15` | reglas.js |
| `MODOS` | `['hablada', 'escrita']`, por defecto `'hablada'` (llamada del planificador) | reglas.js |
| `VENTANA_MS` | `300`: desde que llega la primera pulsación, el anfitrión espera 300 ms (en su reloj) a que lleguen otras, y gana la de menor `hora` (llamada del planificador) | reglas.js |
| `TIEMPO_ESCRITA_MS` | `20000` para escribir; `MARGEN_MS = 1500` de cortesía por la latencia; pasado `limite + MARGEN_MS` la respuesta cuenta como vacía (llamada del planificador) | reglas.js |
| `TIEMPO_HABLADA_MS` | `10000`: cuenta atrás solo visual; no hace nada al acabar, porque puntúa el anfitrión (llamada del planificador) | reglas.js |
| `FRAGMENTO_MS` | `30000` de música sonada (`audio.currentTime`) desde el principio; al llegar, o en `ended`/`error`, la pantalla envía `finTiempo` (spec) | reglas.js |
| `MIN_OPENINGS` | `5`: con menos, no se empieza | animethemes.js |
| `EPOCAS` | `{ todas: { nombre: 'Todas (2000–hoy)', desde: 2000, hasta: AÑO_ACTUAL }, '2000s': { nombre: '2000–2009', desde: 2000, hasta: 2009 }, '2010s': { nombre: '2010–2019', desde: 2010, hasta: 2019 }, '2020s': { nombre: '2020–hoy', desde: 2020, hasta: AÑO_ACTUAL }, clasicos: { nombre: 'Clásicos (1980–1999)', desde: 1980, hasta: 1999 } }`, con `AÑO_ACTUAL = new Date().getFullYear()`. Por defecto, `'todas'`. Las claves son la `epoca` de `meta.opciones`: un string de 20 caracteres o menos, que ya cabe en las reglas actuales. Solo `media_format = TV`. Los rangos y "Clásicos" son una llamada del planificador. Task 1 Step 1 cuenta los openings válidos de 1980–1999; si salen menos de 30, Task 3 no incluye `clasicos` | reglas.js |
| Tick del anfitrión | cada `100` ms | anfitrion.js |
| Mínimo para empezar | 1 jugador en la sala (decisión del usuario) | espera |

## Review Focus

1. **Dos jugadores pulsan casi a la vez y llega antes la pulsación con `hora` mayor**: debe ganar la de menor `hora`, no la que llegó antes → test en Task 3 (`reglas-opening.test.js`) y en Task 5 (`anfitrion-opening.test.js`).
2. **Quien ya respondió vuelve a pulsar en la misma canción, o ya no queda nadie que pueda pulsar**: la pulsación se ignora; si nadie más puede pulsar, se revela sola en vez de quedarse esperando → test en Task 3.
3. **La pantalla de sala se recarga mientras alguien escribe su respuesta**: recupera la fase `respondiendo` con su turno y su límite, y el tick sigue venciendo el tiempo → ida y vuelta `serializar`/`deserializar` en Task 4 y test de recuperación en Task 5.
4. **AnimeThemes caído (503), saturado (429) o con pocos resultados al pulsar "Empezar"**: mensaje claro, y la sala sigue en espera sin empezar a medias → tests de `cargarOpenings` en Task 1 y de `empezar` en Task 5.
5. **Respuesta escrita con tildes, mayúsculas, una falta o el nombre en inglés, y respuestas cortas parecidas que no son la buena**: acierta en el primer caso y falla en el segundo ("Adp" no es "Ado"; una respuesta vacía no acierta nunca) → tests de `acierta` en Task 2.

---

## Estructura de archivos

```
src/juego-opening/
  animethemes.js     cliente de AnimeThemes: URL, parseo, mazo y sugerencias
  comparar.js        normalizar, acierta (tolerante), sugerir (autocompletado)
  reglas.js          estado puro de la partida: pulsador, respuestas, puntos
src/online/
  partida-opening.js adaptador para anfitrion.js (mismos nombres que partida-anio.js, más tick)
  pantalla/opening.js         pantalla de sala del opening
  movil/opening.js            móvil: pulsador, estado y respuesta escrita
  movil/mando-opening.js      panel de anfitrión del opening
tests/
  fixtures/animethemes-anime.json   respuesta real recortada de /anime
  animethemes.test.js  comparar.test.js  reglas-opening.test.js
  partida-opening.test.js  anfitrion-opening.test.js
```

Se modifican: `src/online/anfitrion.js`, `src/online/repo.js`, `src/online/sala.js`, `database.rules.json`, `tests/db/reglas-db.test.js`, `tests/db/repo.test.js`, `src/inicio.js` (crear sala), `src/online/pantalla/espera.js`, `src/online/movil/espera.js`, `src/online/movil/mando.js`, `src/main.js` (imports `md-*`) y el cableado de la vista sala por fase (R5: donde Task 10/11 de la fase 1 llaman a `montarPartidaPantalla` / `montarPartidaMovil`).

## Modelo de datos (añadidos a la fase 1)

```
salas/{codigo}/
  meta:        { …, juego: 'anio'|'opening', opciones: { canciones: number, modo: 'hablada'|'escrita' } }   (opening)
  jugadores/{uid}: { nombre, conectado }            (en opening no hay equipo)
  sugerencias: string   (JSON { canciones: string[], artistas: string[], animes: string[] }; lo escribe solo el anfitrión, una vez al empezar)
  publico:     string   (JSON de aPublico(g) de partida-opening)
privado/{codigo}.estado: string (JSON de g)
```

**Opening** (una carta del mazo):
```
{ id: number /* animetheme.id */, slug: 'OP1', audio: 'https://…ogg', anime: string, animeAlt: string[], anio: number|null, cancion: string, artistas: string[] }
```

**Estado `g`** (reglas.js):
```
{ juego: 'opening', modo, total, numero /* 1-based */, actual: Opening, mazo: Opening[],
  fase: 'sonando'|'pulsado'|'respondiendo'|'revelada'|'final',
  jugadores: Array<{ uid, nombre, puntos }>,
  ronda: { pendientes: string[] /* partes sin acertar */, bloqueados: string[] /* uids que ya respondieron */,
           ventana: null | { hasta: number, pulsaciones: Array<{ uid, hora }> },
           turno: null | { uid, limite: number|null },
           respuestas: Array<{ uid, texto: {cancion,artista,anime}|null, marcas: {cancion,artista,anime: boolean|null}, puntos: number }>,
           solucionVisible: boolean },
  reproduciendo: { fuente: 'animethemes', id, inicio: null, pausado: boolean } }
```
En `marcas`, `null` indica que la parte ya estaba acertada y no se jugaba.

Tipos de acción (`tipo`): jugador → `pulsar`, `responder {cancion, artista, anime}`. Solo mando, o la pantalla con `accionLocal` → `puntuar {cancion, artista, anime: boolean}`, `verRespuesta`, `revelar` (saltar canción), `siguiente`, `corregir {respuesta: number, parte, valor: boolean}`, `finTiempo`. Las acciones `empezar` y `expulsar` las maneja `anfitrion.js`, como en la fase 1.

---

### Task 1: Cliente de AnimeThemes (#14)

**Files:**
- Create: `src/juego-opening/animethemes.js`, `tests/fixtures/animethemes-anime.json`
- Test: `tests/animethemes.test.js`

**Interfaces:**
- Produces:
  - `urlAnime({ desde, hasta, tamano = 25 }): string`
  - `openingsDeAnime(anime: object): Opening[]`: todos los OP válidos de un anime de la respuesta
  - `elegirOpening(lista: Opening[], azar = Math.random): Opening|null`
  - `sugerenciasDe(animes: object[]): { canciones: string[], artistas: string[], animes: string[] }`: todos los nombres de anime (`name` y sinónimos), títulos y artistas de los anime recibidos, sin repetidos por texto exacto tras `trim`, ordenados con `localeCompare('es')`
  - `cargarOpeningsReal({ cantidad, desde, hasta }, { fetch = globalThis.fetch, esperar = ms => new Promise(r => setTimeout(r, ms)), azar = Math.random } = {}): Promise<{ openings: Opening[], sugerencias }>`. Lanza `ErrorAnimeThemes` (`class ErrorAnimeThemes extends Error`, exportada) con un mensaje en español.
  - `MIN_OPENINGS`. `desde` y `hasta` salen siempre de `rangoEpoca` (Task 3); `animethemes.js` no conoce las épocas

**Endpoint fijado** (comprobado con api-docs.animethemes.moe, que está en el repo `AnimeThemes/animethemes-api-docs`, y con el código del servidor):
```
GET https://api.animethemes.moe/anime
  ?filter[media_format]=TV
  &filter[year-gte]={desde}&filter[year-lte]={hasta}
  &filter[has]=animethemes
  &filter[animetheme][type]=OP
  &include=animesynonyms,animethemes.song.artists,animethemes.animethemeentries.videos.audio
  &fields[anime]=id,name,year
  &fields[animesynonym]=text
  &fields[animetheme]=id,type,sequence,slug
  &fields[song]=title
  &fields[artist]=name
  &fields[animethemeentry]=version,nsfw,spoiler
  &fields[video]=id
  &fields[audio]=link
  &sort=random
  &page[size]={tamano}
```
- Respuesta: `{ anime: [ { id, name, year, animesynonyms: [{ text }], animethemes: [{ id, type, sequence, slug, song: { title, artists: [{ name }] } | null, animethemeentries: [{ version, nsfw, spoiler, videos: [{ id, audio: { link } | null }] }] }] } ], links, meta }`.
- `filter[animetheme][type]` es un filtro con ámbito y limita los temas incluidos.
- `sort=random` no admite otros campos de orden. Por eso cada petición va con `page[number]` = 1 y los anime se deduplican por `id`.

**Reglas de parseo** (llamadas del planificador):
- Un tema es válido si cumple todo esto:
  - `type === 'OP'`
  - `song?.title` no está vacío
  - tiene al menos un `artists[].name`
  - tiene una entrada con `nsfw === false` y `spoiler === false` con algún `videos[].audio?.link` que empieza por `https://`
- Con esos datos, un tema válido da: `audio` = el primer enlace de ese tipo, `anime` = `name`, `animeAlt` = los `animesynonyms[].text` no vacíos, `anio` = `year`, `cancion` = `song.title`, `artistas` = los nombres.
- `elegirOpening` elige al azar entre los de `sequence` `null` o `1`, que son los openings más conocidos. Si no hay, entre todos. Sale un solo opening por anime.
- `cargarOpeningsReal` repite peticiones, como máximo 4, hasta tener `cantidad` openings válidos y `min(100, cantidad * 3)` anime distintos. Los anime de más sirven solo para las sugerencias, para que el autocompletado no se limite a las respuestas.
- Si al final hay menos de `cantidad` openings pero al menos `MIN_OPENINGS`, devuelve los que haya. Si hay menos de `MIN_OPENINGS`, lanza `ErrorAnimeThemes('AnimeThemes no ha devuelto suficientes openings. Prueba otra vez.')`.
- Si responde `429` con `Retry-After` de 5 s o menos, espera ese tiempo y reintenta una sola vez. Si el `Retry-After` es mayor, o el reintento vuelve a dar `429`, lanza `ErrorAnimeThemes('AnimeThemes está saturado. Prueba en un minuto.')`.
- Si la respuesta no es OK o falla la red, lanza `ErrorAnimeThemes('No se han podido cargar los openings. Prueba otra vez en un momento.')`.

- [ ] **Step 1: Guardar la fixture real.** `curl` a la URL de arriba con `page[size]=3` y guardar la respuesta en `tests/fixtures/animethemes-anime.json`, recortada a 3 anime (al menos uno con varios OP y uno con `animesynonyms`). Además, pedir `filter[year-gte]=1980&filter[year-lte]=1999&page[size]=100` y contar los openings válidos; anotar el número en el mensaje del commit. Si salen menos de 30, Task 3 deja `clasicos` fuera de `EPOCAS` y quita su caso de prueba. Si algún campo no coincide con la forma de arriba, ajustar el parseo a lo real y anotarlo en el mensaje del commit. Si la API está caída (el 27/12/2026 daba 503), escribir la fixture a mano con exactamente la forma documentada arriba, marcarla con `"_fixture": "a mano"` y volver a sacarla de la API antes de cerrar #14.
- [ ] **Step 2: Tests.** Los casos raros se fabrican con `structuredClone` de la fixture:
```js
test('urlAnime lleva los filtros, includes y campos fijados', () => {
  const p = new URL(urlAnime({ desde: 2000, hasta: 2026 })).searchParams;
  expect(p.get('filter[animetheme][type]')).toBe('OP');
  expect(p.get('filter[year-gte]')).toBe('2000'); expect(p.get('sort')).toBe('random'); expect(p.get('page[size]')).toBe('25');
  expect(p.get('include')).toBe('animesynonyms,animethemes.song.artists,animethemes.animethemeentries.videos.audio');
});
test('openingsDeAnime da la forma Opening', () => { const o = openingsDeAnime(fixture.anime[0])[0];
  expect(o).toMatchObject({ id: expect.any(Number), audio: expect.stringMatching(/^https:\/\//), anime: expect.any(String), cancion: expect.any(String) });
  expect(o.artistas.length).toBeGreaterThan(0); expect(Array.isArray(o.animeAlt)).toBe(true); });
test('descarta ED, sin canción, sin artistas, sin audio y entradas nsfw o spoiler', () => { /* un clon por caso → [] */ });
test('elegirOpening prefiere sequence null o 1', () => { /* lista con sequence 1 y 3 → siempre la 1 en 50 tiradas */ });
test('cargarOpeningsReal: cantidad pedida, un opening por anime, sugerencias sin repetidos', async () => { /* fetch falso que devuelve páginas de la fixture con ids cambiados */ });
test('503 → ErrorAnimeThemes con mensaje claro', async () => { /* Review Focus 4 */ });
test('429 con Retry-After 2 espera 2000 ms y reintenta; con Retry-After 60 lanza', async () => { /* esperar = vi.fn(async () => {}) */ });
test('menos de MIN_OPENINGS → lanza; entre MIN_OPENINGS y cantidad → devuelve los que hay', async () => {});
```
- [ ] **Step 3: Ejecutar** `npm test`. Esperado: FAIL, el módulo no existe.
- [ ] **Step 4: Implementar** `animethemes.js` con los valores de arriba. Construir la URL con `URLSearchParams`, que codifica los corchetes y la API los acepta.
- [ ] **Step 5: Ejecutar** `npm test`. Esperado: PASS.
- [ ] **Step 6: Commit** `feat: cliente de AnimeThemes para openings (closes #14)`.

### Task 2: Comparación tolerante y autocompletado (#18, parte pura)

**Files:**
- Create: `src/juego-opening/comparar.js`
- Test: `tests/comparar.test.js`

**Interfaces:**
- Produces: `normalizar(s: string): string`, `variantes(nombre: string): string[]`, `distancia(a, b): number` (Levenshtein), `tolerancia(longitud: number): number`, `acierta(respuesta: string, candidatos: string[]): boolean`, `sugerir(texto: string, lista: string[], max = 6): string[]`.

**Reglas fijadas** (llamada del planificador, ya que la spec deja el algoritmo al constructor):
- `normalizar`, por orden:
  1. `NFKD` y quitar `\p{M}`, para que `ō` quede como `o` y `é` como `e`.
  2. Pasar a minúsculas.
  3. Cambiar `&` por ` and `.
  4. Cambiar cada carácter que no sea `\p{L}` ni `\p{N}` por un espacio.
  5. Juntar espacios y recortar.
  6. Quitar `the ` al principio.
  7. Cambiar `ou` y `oo` por `o`, y `uu` por `u` (romaji largo: Toukyou → tokyo).
- `variantes(nombre)` devuelve:
  - el nombre;
  - el nombre sin lo que va entre `()`, `[]` o `（）`;
  - el nombre sin sufijo de temporada: `/\s*[:\-]?\s*(season|part|cour)\s*\d+$/i`, `/\s+\d+(st|nd|rd|th)\s+season$/i` o `/\s+(ii|iii|iv|2|3|4)$/i`.
  Todas se filtran para quitar las vacías.
- `tolerancia(n)` depende de la longitud normalizada del candidato: `n <= 3 → 0`, `n <= 7 → 1`, `n <= 14 → 2`, y si no, `3`.
- `acierta(respuesta, candidatos)`:
  - Si la respuesta normalizada queda vacía → `false`.
  - Si no, para cada `variantes(candidato)` normalizada `c`, acierta cuando `distancia(r, c) <= tolerancia(c.length)`, o cuando las dos cadenas sin espacios coinciden.
- Candidatos por parte:
  - canción: `[cancion]`;
  - artista: `artistas`, y basta con acertar uno (llamada del planificador);
  - anime: `[anime, ...animeAlt]`.
- `sugerir`:
  - Con menos de 2 caracteres normalizados → `[]`.
  - Primero, los elementos con una palabra que empieza por el texto; después, los que lo contienen. Cada grupo en el orden de `lista`.
  - Sin repetidos y como mucho `max`.

- [ ] **Step 1: Tests**
```js
test('normalizar', () => {
  expect(normalizar('  Shingeki  no Kyojin!! ')).toBe('shingeki no kyojin');
  expect(normalizar('Pokémon')).toBe('pokemon');
  expect(normalizar('Tōkyō Ghoul')).toBe('tokyo ghoul'); expect(normalizar('Toukyou Ghoul')).toBe('tokyo ghoul');
  expect(normalizar('The Promised Neverland')).toBe('promised neverland');
  expect(normalizar('Fate/Zero')).toBe('fate zero');
});
test('tolerancia', () => { expect([3,4,7,8,14,15].map(tolerancia)).toEqual([0,1,1,2,2,3]); });
test('acierta con faltas, espacios, temporada, paréntesis y nombre alternativo', () => {
  expect(acierta('kimetsu no yaba', ['Kimetsu no Yaiba'])).toBe(true);
  expect(acierta('kimetsunoyaiba', ['Kimetsu no Yaiba'])).toBe(true);
  expect(acierta('Attack on Titan', ['Shingeki no Kyojin', 'Attack on Titan'])).toBe(true);
  expect(acierta('Shingeki no Kyojin', ['Shingeki no Kyojin Season 2'])).toBe(true);
  expect(acierta('unravel', ['unravel (TV Size)'])).toBe(true);
  expect(acierta('lisa', ['LiSA'])).toBe(true); expect(acierta('K-On', ['K-On!'])).toBe(true);
});
test('no acierta lo que no es (Review Focus 5)', () => {
  expect(acierta('Adp', ['Ado'])).toBe(false); expect(acierta('Aimer', ['LiSA'])).toBe(false);
  expect(acierta('Naruto', ['Naruto Shippuuden'])).toBe(false);
  expect(acierta('', ['x'])).toBe(false); expect(acierta('  !! ', [''])).toBe(false);
});
test('sugerir', () => {
  const l = ['Kimetsu no Yaiba', 'Jujutsu Kaisen', 'Akame ga Kill', 'Kaiji'];
  expect(sugerir('kime', l)).toEqual(['Kimetsu no Yaiba']);
  expect(sugerir('kai', l)).toEqual(['Jujutsu Kaisen', 'Kaiji']);
  expect(sugerir('k', l)).toEqual([]); expect(sugerir('a', l, 1)).toEqual([]);
});
```
- [ ] **Step 2: Ejecutar** `npm test`. Esperado: FAIL.
- [ ] **Step 3: Implementar** `comparar.js`. `distancia` con dos filas (O(n·m)).
- [ ] **Step 4: Ejecutar** `npm test`. Esperado: PASS.
- [ ] **Step 5: Commit** `feat: comparación tolerante y sugerencias de respuestas (#18)`.

### Task 3: Reglas de Adivina el opening (#15)

**Files:**
- Create: `src/juego-opening/reglas.js`
- Test: `tests/reglas-opening.test.js`

**Interfaces:**
- Consumes: `acierta` (Task 2).
- Produces: las constantes de "Valores fijados" y estas funciones. Todas, salvo `crear`, `ranking` y `opcionesValidas`, modifican `g` y devuelven `boolean` (si se aplicó):
  - `opcionesValidas(o): { canciones, modo, epoca }`: `canciones` fuera de `OPCIONES_CANCIONES` → 15; `modo` desconocido → `'hablada'`; `epoca` que no es clave de `EPOCAS` → `'todas'`
  - `rangoEpoca(epoca): { desde, hasta }`: el rango de `EPOCAS[epoca]`, o el de `'todas'` si no existe
  - `crear({ jugadores: Array<{uid,nombre}>, modo, openings }): g`: `total = openings.length`, `numero = 1`, `fase 'sonando'`, `reproduciendo = { fuente: 'animethemes', id: actual.id, inicio: null, pausado: false }`. `siguiente` actualiza `reproduciendo.id`.
  - `anadirJugador(g, { uid, nombre })`: 0 puntos; `false` si ya está o en `final`. `quitarJugador(g, uid)`
  - `pulsar(g, uid, hora, ahora)`
  - `cerrarVentana(g, ahora)`
  - `responder(g, uid, texto, ahora)`, solo en modo escrita
  - `puntuar(g, marcas)`, solo en modo hablada
  - `vencerTurno(g, ahora)`
  - `verRespuesta(g)`, `finTiempo(g)`, `revelar(g)`, `siguiente(g)`
  - `corregir(g, indice, parte, valor)`
  - `ranking(g): Array<{ uid, nombre, puntos, puesto }>`: por puntos de mayor a menor; los empates comparten puesto (1, 1, 3) y entre ellos se ordena por nombre

**Máquina de estados:**
- **`pulsar`**
  - Se acepta en `sonando` o `pulsado` si `uid` está en `g.jugadores`, no está en `bloqueados` y no ha pulsado ya en esta ventana.
  - La primera pulsación crea `ventana = { hasta: ahora + VENTANA_MS, pulsaciones: [] }`, pasa a `pulsado` y pone `pausado = true`.
- **`cerrarVentana`**
  - Solo en `pulsado` y con `ahora >= ventana.hasta`.
  - Gana la pulsación de menor `hora`; si empatan, la que llegó primero.
  - Pasa a `respondiendo` con `turno = { uid, limite }`: `limite = ahora + TIEMPO_ESCRITA_MS` en escrita, `null` en hablada. La ventana se borra.
- **Resolver una respuesta** (interno, lo usan `responder`, `puntuar` y `vencerTurno`)
  - Cada parte pendiente acertada suma `PUNTOS[parte]`. Las partes que ya no estaban pendientes quedan con marca `null`.
  - Se añade la respuesta a `respuestas`, el `uid` pasa a `bloqueados` y se quitan las partes acertadas de `pendientes`.
  - Si no quedan partes, o no queda ningún jugador sin bloquear, → `revelada`.
  - Si no, se vuelve a `sonando` con `pausado = false` y `turno = null`. Este es el rebote, y es igual tras un fallo total que tras un acierto parcial.
- **`responder`**
  - Solo de `turno.uid`, en `respondiendo` y modo escrita, con `ahora <= limite + MARGEN_MS`.
  - Recorta cada texto a 80 caracteres y lo corrige con `acierta` y los candidatos de Task 2.
- **`puntuar`**: en `respondiendo` y modo hablada.
- **`vencerTurno`**: en escrita, si `ahora > limite + MARGEN_MS`, resuelve con `texto: null` y todo mal.
- **`verRespuesta`**: pone `solucionVisible = true` en cualquier fase que no sea `final`.
- **`finTiempo`**: solo en `sonando` → `revelada`. En `pulsado` o `respondiendo` se ignora.
- **`revelar`** (saltar canción): desde `sonando`, `pulsado` o `respondiendo` → `revelada`.
- **`revelada`**: `pausado = false`, para que la canción siga sonando mientras se ve la solución (llamada del planificador).
- **`siguiente`**
  - Solo desde `revelada`.
  - Si quedan canciones, saca la siguiente del `mazo`, suma 1 a `numero`, pone una `ronda` nueva y pasa a `sonando`.
  - Si `numero === total`, pasa a `final` con `pausado = true`.
- **`corregir`**
  - En `sonando`, `pulsado`, `respondiendo` o `revelada`, sobre `ronda.respuestas[indice]`.
  - Poner a `true` una parte que otra respuesta ya tiene a `true` → `false` (motivo: la parte ya está acertada).
  - Ajusta los puntos del jugador por la diferencia y recalcula `pendientes`: son las partes que ninguna respuesta tiene a `true`.
  - Si, fuera de `revelada`, se quedan sin partes pendientes → `revelada`.

- [ ] **Step 1: Tests.** Hay 3 jugadores, `u1..u3`, y 3 openings de prueba (`{ anime:'Kimetsu no Yaiba', animeAlt:['Demon Slayer'], cancion:'Gurenge', artistas:['LiSA'] }`, …).
```js
test('gana la pulsación de menor hora aunque llegue después (Review Focus 1)', () => {
  const g = crear({ jugadores, modo: 'hablada', openings });
  expect(pulsar(g, 'u1', 1050, 0)).toBe(true); expect(g.fase).toBe('pulsado'); expect(g.reproduciendo.pausado).toBe(true);
  expect(pulsar(g, 'u2', 1000, 100)).toBe(true);
  expect(cerrarVentana(g, 299)).toBe(false); expect(cerrarVentana(g, 300)).toBe(true);
  expect(g.fase).toBe('respondiendo'); expect(g.ronda.turno).toEqual({ uid: 'u2', limite: null });
});
test('puntos por partes y rebote: solo quedan las partes que faltan', () => {
  // u2 acierta solo anime (+3) → sonando, pendientes ['cancion','artista'], bloqueados ['u2']
  // u1 pulsa, acierta cancion y artista → +3, pendientes [] → revelada
});
test('fallo total: quien falló no vuelve a pulsar; si no queda nadie, se revela sola (Review Focus 2)', () => {
  // u1, u2, u3 fallan uno tras otro; pulsar(g,'u1',…) tras su fallo → false; tras el tercero, fase 'revelada'
});
test('escrita: corrige sola con tildes y nombre alternativo; vencido el tiempo cuenta vacía', () => {
  // responder(g,'u1',{cancion:'gurenje',artista:'',anime:'demon slayer'}, 5000) → marcas {cancion:true,artista:false,anime:true}, puntos 5
  // otra ronda: vencerTurno(g, limite + MARGEN_MS) → false; vencerTurno(g, limite + MARGEN_MS + 1) → true, texto null
  // responder de quien no tiene el turno → false; responder tras limite + MARGEN_MS → false
});
test('finTiempo solo en sonando; revelar salta desde respondiendo', () => {});
test('corregir suma o resta y no da dos veces la misma parte', () => {});
test('siguiente hasta final; ranking con empates', () => { /* puestos [1,1,3] */ });
test('anadirJugador entra con 0 y puede pulsar en la canción actual; quitarJugador lo saca del ranking', () => {});
test('opcionesValidas', () => {
  expect(opcionesValidas({ canciones: 7, modo: 'x', epoca: 'zzz' })).toEqual({ canciones: 15, modo: 'hablada', epoca: 'todas' });
  expect(opcionesValidas({ canciones: 10, modo: 'escrita', epoca: '2010s' })).toEqual({ canciones: 10, modo: 'escrita', epoca: '2010s' });
  expect(Object.keys(EPOCAS).every(k => k.length <= 20)).toBe(true);
});
test('rangoEpoca', () => {
  expect(rangoEpoca('2000s')).toEqual({ desde: 2000, hasta: 2009 });
  expect(rangoEpoca('clasicos')).toEqual({ desde: 1980, hasta: 1999 });
  expect(rangoEpoca('nada')).toEqual({ desde: 2000, hasta: new Date().getFullYear() });
});
test('con un solo jugador: si falla, se revela sola', () => { /* crear con [u1]; u1 pulsa, falla → fase 'revelada' */ });
test('1000 partidas al azar: nunca más de 6 puntos por canción y siempre llegan a final', () => {
  // con acciones aleatorias (pulsar/cerrarVentana/responder|puntuar/vencerTurno/finTiempo/revelar/siguiente/corregir)
});
```
- [ ] **Step 2: Ejecutar** `npm test`. Esperado: FAIL.
- [ ] **Step 3: Implementar** `reglas.js`, sin DOM ni Firebase. Debe ser JSON puro, para serializarlo tal cual.
- [ ] **Step 4: Ejecutar** `npm test`. Esperado: PASS.
- [ ] **Step 5: Commit** `feat: reglas de Adivina el opening (closes #15)`.

### Task 4: Adaptador de la partida para el anfitrión (#16)

**Files:**
- Create: `src/online/partida-opening.js`
- Test: `tests/partida-opening.test.js`

**Interfaces:**
- Consumes: `reglas.js` (Task 3).
- Produces los mismos nombres que `partida-anio.js` (fase 1, Task 6), más `tick`:
  - `crearPartida(jugadores: Array<{uid,nombre}>, opciones: {canciones, modo, epoca}, openings): g`: aplica `opcionesValidas` y se queda con los `opciones.canciones` primeros openings
  - `procesarAccion(g, accion: {uid, tipo, datos, hora}, ctx: { esMando: boolean, ahora: number }): { ok, motivo? }`. Motivos posibles: `'solo-mando'`, `'no-aplica'` (`empezar`, `expulsar`), `'rechazada'` (la regla devolvió `false`) y `'desconocida'`. `datos.respuesta` de `corregir` es un índice.
  - `tick(g, ahora): boolean`: `cerrarVentana || vencerTurno`
  - `aPublico(g): object`: `g` sin `mazo`, con `restantes = mazo.length` y `ranking = ranking(g)`. `actual` queda en `{ id, slug, audio }` salvo en `revelada` o `final`, o con `ronda.solucionVisible`.
  - `serializar(g): string` (JSON) y `deserializar(texto): g`, que rellena `[]` en los arrays que falten y `null` en `ventana` y `turno`

- [ ] **Step 1: Tests**
  - `pulsar` llega con `uid` y `hora` de la acción y `ctx.ahora`.
  - `puntuar`, `revelar`, `siguiente`, `corregir`, `verRespuesta` y `finTiempo` sin mando → `{ ok:false, motivo:'solo-mando' }`; con `esMando: true` → ok.
  - `empezar` → `{ ok:false, motivo:'no-aplica' }`.
  - `aPublico` en `sonando` no tiene `actual.cancion`, `actual.anime` ni `mazo`. Con `verRespuesta` o en `revelada`, sí tiene `actual.cancion`.
  - Ida y vuelta (Review Focus 3): `deserializar(serializar(g))` es igual a `g` en `respondiendo` con `turno.limite`, `bloqueados: []` y `respuestas: []`. Después, `tick(g2, limite + MARGEN_MS + 1)` → true.
- [ ] **Step 2: Ejecutar** `npm test`. Esperado: FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Ejecutar** `npm test`. Esperado: PASS.
- [ ] **Step 5: Commit** `feat: partida de opening para el bucle del anfitrión (#16)`.

### Task 5: Anfitrión multijuego, sugerencias en Firebase y reglas (#16)

**Files:**
- Modify: `src/online/anfitrion.js`, `src/online/repo.js`, `src/online/sala.js`, `database.rules.json`
- Test: `tests/anfitrion-opening.test.js`, `tests/sala.test.js`, `tests/db/reglas-db.test.js`, `tests/db/repo.test.js`

**Interfaces:**
- Consumes: `arrancarAnfitrion` y el repo falso de `tests/anfitrion.test.js` (fase 1, Task 9); `partida-opening.js` (Task 4); `opcionesValidas`, `rangoEpoca` (Task 3); `cargarOpeningsReal`, `ErrorAnimeThemes` (Task 1).
- Produces:
  - `arrancarAnfitrion(c, repo, { alCambiar, cargar = cargarCanciones, cargarOpenings = cargarOpeningsReal, reloj = { ahora: () => Date.now(), cada: (ms, fn) => { const t = setInterval(fn, ms); return () => clearInterval(t); } }, alError = () => {} })`. Las opciones de la fase 1 no cambian; las nuevas son opcionales.
  - `repo.publicarSugerencias(c, sugerencias: {canciones, artistas, animes}): Promise<void>`, que escribe `salas/{c}/sugerencias` como JSON string.
  - `repo.leerSugerencias(c): Promise<{canciones, artistas, animes}|null>`
  - `jugadoresDesdeSala(jugadores: Record<uid,{nombre,conectado}>): Array<{ uid, nombre, conectado }>` en `sala.js`, ordenados por nombre

- [ ] **Step 0: Test de `jugadoresDesdeSala`** en `tests/sala.test.js`: con `{ b:{nombre:'Zoe',conectado:false}, a:{nombre:'Ana',conectado:true} }` → `[{uid:'a',nombre:'Ana',conectado:true},{uid:'b',nombre:'Zoe',conectado:false}]`, y con `{}` → `[]`.
- [ ] **Step 1: Tests de `anfitrion-opening.test.js`.** Se reutiliza el repo falso de la fase 1, con `publicarSugerencias` añadido, y se usa un reloj falso (`ahora` controlable y `cada` que guarda la función para llamarla a mano).
  - `meta.juego = 'opening'`: con `opciones: { canciones: 15, modo: 'hablada', epoca: '2010s' }`, `empezar()` llama a `cargarOpenings({ cantidad: 15, desde: 2010, hasta: 2019 })`. Sin `epoca`, llama a `cargarOpenings({ cantidad: 15, desde: 2000, hasta: new Date().getFullYear() })`. Con un solo jugador en la sala, `empezar()` → `true`. Se llama luego a `publicarSugerencias` una vez. Después, `publicar` recibe un `aPublico` con `juego: 'opening'` y `ponerEstado('jugando')`.
  - `cargarOpenings` rechaza con `ErrorAnimeThemes` → `empezar()` devuelve `false`, `alError(mensaje)` recibe el texto, no se llama a `ponerEstado` y `g()` es `null` (Review Focus 4).
  - Dos `pulsar` en el mismo lote, el primero con `hora` 1050 y el segundo con 1000. Se avanza el reloj 300 ms y se llama al tick → turno de quien tiene la `hora` 1000, y se llama a `publicar` (Review Focus 1).
  - `leerPrivado` trae una partida en `respondiendo` con modo escrita → sin `empezar`, `g().fase` es `'respondiendo'`. Al pasar `limite + MARGEN_MS`, el tick la resuelve y publica (Review Focus 3).
  - Un jugador nuevo en `escucharSala` con la partida empezada → `anadirJugador`, y aparece con 0 puntos en `publicar`.
  - `expulsar` de un mando → `repo.expulsar` y `quitarJugador`.
  - `accionLocal('finTiempo')` se procesa con `esMando: true`.
  - Regresión: `tests/anfitrion.test.js`, el del juego del año, sigue en verde sin tocarlo.
- [ ] **Step 2: Tests de reglas de la base de datos** en `tests/db/reglas-db.test.js`:
  - el anfitrión escribe `salas/ABCD/sugerencias` (string) → ok
  - un jugador escribe ahí → falla
  - un número en vez de string → falla
  - cualquier usuario autenticado lee → ok

  En `tests/db/repo.test.js`, `publicarSugerencias` y después `leerSugerencias` desde un segundo usuario devuelven el mismo objeto.
- [ ] **Step 3: Ejecutar** `npm test` y `npm run test:db`, con el `bin` de Java delante en el `PATH` (R4). Esperado: FAIL.
- [ ] **Step 4: Implementar.**
  - En `anfitrion.js`:
    - El módulo sale de `meta.juego`: `'opening'` → `partida-opening.js`; si no, `partida-anio.js`.
    - En opening, el contexto es `{ esMando: esMando(meta, uid), ahora: reloj.ahora() }`.
    - Si el módulo tiene `tick`, `reloj.cada(100, …)` llama a `tick(g, reloj.ahora())` y, si cambia algo, `publicar`, `guardarPrivado` y `alCambiar`. `parar()` lo cancela.
    - `empezar` en opening calcula `o = opcionesValidas(meta.opciones)` y hace `cargarOpenings({ cantidad: o.canciones, ...rangoEpoca(o.epoca) })`, después `publicarSugerencias` y `crearPartida(jugadoresDesdeSala(jugadores), meta.opciones, openings)`.
    - La recuperación y el guardado en `privado` usan el `serializar`/`deserializar` del módulo, igual que hace la fase 1 con el del año.
  - En `database.rules.json`, el nodo `sugerencias` en `salas/$codigo`:
    - `.write`: el anfitrión de la sala;
    - `.validate`: `newData.isString() && newData.val().length <= 200000`.
- [ ] **Step 5: Ejecutar** `npm test` y `npm run test:db`. Esperado: PASS, también las pruebas de la fase 1.
- [ ] **Step 6: Commit** `feat: anfitrión para el opening con reloj y sugerencias (#16)`.

### Task 6: Crear sala de opening y sala de espera sin equipos (#16)

**Files:**
- Modify: `src/inicio.js` (formulario "Crear sala" de la fase 1, Task 7), `src/online/pantalla/espera.js`, `src/online/movil/espera.js`

**Interfaces:**
- Consumes: `crearSala({ juego, opciones })`, `escucharSala`, `unirse` (fase 1, Task 7); `montarEsperaPantalla` y `montarEsperaMovil` (fase 1, Task 8); `jugadoresDesdeSala` (Task 5); `OPCIONES_CANCIONES`, `MODOS`, `EPOCAS`, `opcionesValidas` (Task 3).
- Produces: nada nuevo. Las firmas de `montarEsperaPantalla(contenedor, c, { alEmpezar })` y `montarEsperaMovil(contenedor, c)` no cambian.

- [ ] **Step 1: Pantallas.**
  - **Crear sala:** elegir juego con dos opciones: "¿De qué año es?", que conserva las opciones actuales, y "Adivina el opening". El opening tiene "Canciones" (5/10/15/20/30, por defecto 15) y "Respuesta":
    - **Hablada** · "En persona: se responde en voz alta"
    - **Escrita** · "En Discord: se escribe en el móvil"

    - **Época:** un `md-outlined-select` con las opciones de `EPOCAS` en su orden y su `nombre`. "Todas (2000–hoy)" va la primera y elegida por defecto, como el selector de época del juego del año.

    Llama a `crearSala({ juego: 'opening', opciones: opcionesValidas({ canciones, modo, epoca }) })`.
  - **Espera en la pantalla de sala** (`meta.juego === 'opening'`): en vez de los equipos, la lista de jugadores con su punto de conexión, y debajo "15 canciones · Respuesta hablada · Todas (2000–hoy)", con el `nombre` de la época. "Empezar" se activa con 1 jugador o más. Si `alEmpezar` termina en `false`, el aviso muestra el mensaje de `alError`. El código, el QR y el QR del mando no cambian.
  - **Espera en el móvil** (opening): sin elegir equipo. Muestra "Estás dentro. Espera a que empiece la partida." y el nombre. "La sala está llena" sigue igual con `MAX_JUGADORES`.
- [ ] **Step 2: Verificación manual.** Con `npm run dev -- --host`, crear una sala de opening en modo escrita con 10 canciones. Elegir la época "2010–2019". Entra un móvil: no se le pide equipo, la pantalla lo lista y "Empezar" ya está activo. Entra un segundo móvil y aparece en la lista. Al empezar, los openings son de 2010 a 2019 (se ve el año en `revelada`). Crear después una sala del año: sigue igual que en la fase 1.
- [ ] **Step 3: Commit** `feat: crear sala de opening y espera sin equipos (#16)`.

### Task 7: Pantalla de sala del opening (#16)

**Files:**
- Create: `src/online/pantalla/opening.js`
- Modify: el cableado de la vista sala por fase (R5, donde está `montarPartidaPantalla`) y `src/main.js` (los `md-*` nuevos, como `@material/web/chips/filter-chip.js`)

**Interfaces:**
- Consumes: `arrancarAnfitrion` (Task 5), cuyos `g()` y `accionLocal(tipo, datos)` vienen de la fase 1; `intentarReproducir`, `esc`, `crearAviso`; `FRAGMENTO_MS`, `TIEMPO_HABLADA_MS`, `TIEMPO_ESCRITA_MS`, `PARTES`, `PUNTOS` (Task 3).
- Produces: `montarOpeningPantalla(contenedor, anfitrion): () => void`, que se repinta en cada `alCambiar`. El cableado llama a esta función en vez de a `montarPartidaPantalla` cuando `meta.juego === 'opening'`.

- [ ] **Step 1: Implementar las vistas por fase.** Arriba siempre: "Canción N de T" y el marcador compacto (`ranking`).
  - **`sonando`:**
    - visual animado del disco o ecualizador;
    - "¡Pulsa en tu móvil!";
    - tres chips "Canción · Artista · Anime", marcados como acertados sin mostrar el texto;
    - los jugadores en `bloqueados`, atenuados.
  - **`pulsado`:** "¡Han pulsado!".
  - **`respondiendo`:**
    - "Responde: {nombre}" en grande y una cuenta atrás: 10 s en hablada, 20 s en escrita a partir de `turno.limite`.
    - En **hablada**:
      - botón "Ver respuesta" (`verRespuesta`), que muestra la solución;
      - un chip conmutador ✓ por cada parte pendiente;
      - botón "Confirmar", que envía `puntuar` con las marcas.
    - En **escrita**: "{nombre} está escribiendo…".
    - Siempre: "Saltar canción" (`revelar`).
  - **Tras cada respuesta:** un aviso de 4 s con el resultado, por ejemplo "Ana: anime ✓ (+3)".
  - **`revelada`:**
    - anime, canción, artistas, `slug` (OP1) y año;
    - la lista de respuestas de la ronda con sus marcas y puntos;
    - "Siguiente" (`siguiente`).
  - **`final`:** ranking con puestos, "Revancha" y "Volver a la sala de espera", con las mismas llamadas que la pantalla final del juego del año (fase 1, Task 10).
  - **Audio** (un `<audio>`):
    - `src = g.actual.audio`;
    - suena con `intentarReproducir` mientras `g.reproduciendo.pausado === false` y se pausa si no;
    - si el navegador lo bloquea, la capa "Toca para activar el sonido" de la fase 1;
    - en `timeupdate` con `currentTime * 1000 >= FRAGMENTO_MS`, o en `ended`/`error`, con la fase en `sonando` → `accionLocal('finTiempo')` una sola vez por canción; en `error`, además, el aviso "No se pudo cargar el audio de este opening";
    - un segundo `<audio preload="auto">` con `g.mazo[0]?.audio` para que la siguiente empiece sin espera;
    - al desmontar, pausar los dos.
- [ ] **Step 2: Verificación manual.** Dos móviles, aunque sin vista propia hasta Task 8: enviar `pulsar` desde la consola del móvil con `enviarAccion(c, 'pulsar')`. La música se pausa y aparece "Responde: X". "Ver respuesta", marcar anime y "Confirmar" deja +3 y la música sigue. A los 30 s de música se revela sola.
- [ ] **Step 3: Commit** `feat: pantalla de sala de Adivina el opening (#16)`.

### Task 8: Móvil: pulsador y estado de la ronda (#16)

**Files:**
- Create: `src/online/movil/opening.js`
- Modify: el cableado de la vista sala en el móvil (R5, donde está `montarPartidaMovil`)

**Interfaces:**
- Consumes: `escucharSala`, `enviarAccion` (fase 1, Task 7); `esc`.
- Produces: `montarOpeningMovil(contenedor, c, uid): () => void`. El cableado la llama cuando `meta.juego === 'opening'`. Task 10 añade aquí la respuesta escrita.

- [ ] **Step 1: Implementar.**
  - **`sonando` / `pulsado`:**
    - el pulsador: un botón redondo de al menos el 50 % del alto de la pantalla, con el texto "¡Pulsar!";
    - al tocarlo se envía `pulsar`, se llama a `navigator.vibrate?.(50)` y el botón se desactiva hasta el siguiente `publico`;
    - desactivado con "Ya has respondido en esta canción" si estoy en `bloqueados`.
  - **`respondiendo`:**
    - si `turno.uid === uid`, "¡Te toca! Responde en voz alta" (hablada) con una cuenta atrás local de 10 s;
    - si no, "{nombre} está respondiendo".
  - **`revelada`:** la solución, lo que he ganado en esta canción y mis puntos.
  - **`final`:** mi puesto y el ranking.
  - **Siempre:** mis puntos y "Canción N de T".
  - **Antes de `revelada`:** no se muestran `actual.cancion`, `actual.anime` ni `actual.artistas`, aunque estén en los datos tras `verRespuesta`.
  - **Quien entra a mitad de partida** ve directamente esta vista: el anfitrión ya lo añade con 0 puntos (Task 5).
- [ ] **Step 2: Verificación manual.**
  - Partida completa de 5 canciones en modo hablada, con dos móviles y la pantalla en el portátil, compartiendo la pestaña con audio en Discord.
  - Los dos móviles pulsan casi a la vez: solo uno responde y el otro ve "X está respondiendo".
  - Un tercer móvil entra en la canción 3 y aparece con 0 puntos.
- [ ] **Step 3: Commit** `feat: pulsador en el móvil para Adivina el opening (closes #16)`.

### Task 9: Modo hablada desde el mando (#17)

**Files:**
- Create: `src/online/movil/mando-opening.js`
- Modify: `src/online/movil/mando.js`, `src/online/movil/opening.js`

**Interfaces:**
- Consumes: `htmlPanelMando(publico, sala)` y `accionesMando(c)` (fase 1, Task 12); `esMando` (fase 1, Task 6); `PARTES`, `PUNTOS` (Task 3).
- Produces: `htmlPanelMandoOpening(publico, sala): string`. `htmlPanelMando` delega en esta función cuando `sala.meta.juego === 'opening'`. Las acciones siguen pasando por `accionesMando(c)` con `data-a`.

- [ ] **Step 1: Implementar el panel "Anfitrión" del opening** (plegable, como en la fase 1), con las acciones de la fase:
  - en espera: Empezar
  - en `respondiendo` con modo hablada:
    - "Ver respuesta" (`verRespuesta`), que muestra la solución en el mando y en la pantalla;
    - ✓ por cada parte pendiente, con sus puntos ("Anime +3");
    - "Confirmar" (`puntuar`)
  - en `revelada`: Siguiente
  - siempre, salvo en `final`: "Saltar canción" (`revelar`)
  - en la lista de jugadores: Expulsar, como en la fase 1

  `montarOpeningMovil` inserta el panel cuando `esMando(meta, uid)`.
- [ ] **Step 2: Verificación manual.** Llevar una partida entera en modo hablada desde el mando, sin tocar el portátil: puntuar por partes, un acierto parcial con rebote de otro jugador, saltar una canción y llegar a la pantalla final.
- [ ] **Step 3: Commit** `feat: modo de respuesta hablada desde el mando (closes #17)`.

### Task 10: Modo escrita con autocompletado y corrección manual (#18)

**Files:**
- Modify: `src/online/movil/opening.js`, `src/online/movil/mando-opening.js`, `src/online/pantalla/opening.js`

**Interfaces:**
- Consumes: `leerSugerencias` (Task 5); `sugerir` (Task 2); `TIEMPO_ESCRITA_MS` (Task 3); `enviarConEnter`, `enfocar` (`ui/html.js`).
- Produces: nada nuevo para otras tareas.

- [ ] **Step 1: Móvil del jugador en turno, modo escrita.**
  - **Formulario:** tres `md-outlined-text-field`, "Canción", "Artista" y "Anime". Las partes ya acertadas salen desactivadas con "✓ ya acertada".
  - **Sugerencias:**
    - bajo cada campo, hasta 6 botones con `sugerir(texto, sugerencias[categoria])`, que rellenan el campo al tocarlos;
    - categorías: `canciones`, `artistas` o `animes`;
    - las sugerencias se cargan una vez con `leerSugerencias(c)` al montar.
  - **Tiempo:** cuenta atrás local de 20 s.
  - **Envío:** "Enviar" o Enter (`enviarConEnter`) manda `responder {cancion, artista, anime}` una sola vez.
  - **Foco:** el primer campo libre recibe el foco con `enfocar`, y el texto escrito se conserva aunque llegue un `publico` nuevo, ya que el repintado no debe borrarlo.
- [ ] **Step 2: Corrección manual.**
  - En la pantalla de sala (`revelada`, y en `sonando` para la respuesta recién corregida), cada respuesta muestra el texto escrito y sus tres marcas.
  - Tocar una marca envía `corregir {respuesta: i, parte, valor: !valor}` con `accionLocal`.
  - Lo mismo en el panel del mando. Si la corrección se rechaza porque la parte ya la tiene otro, el aviso dice "Esa parte ya la acertó otro jugador".
  - También vale en modo hablada para deshacer un ✓ equivocado.
- [ ] **Step 3: Verificación manual en modo escrita.**
  - Dos móviles. Escribir "kimetsu no yaba" acierta el anime.
  - Dejar pasar los 20 s cuenta como fallo y el pulsador se reabre para el otro.
  - Corregir desde el mando un ✗ a ✓ suma los puntos en el marcador.
  - Partida completa de 5 canciones.
- [ ] **Step 4: Commit** `feat: respuesta escrita con autocompletado y corrección (closes #18)`.

---

## Fuera de esta fase

- Listas de YouTube (#19–#23): las cubre el plan de la fase 3.
- Elegir los openings por popularidad o por temporada. Hoy se filtran por época, solo TV y con preferencia por OP1.
- Sonido en cada móvil: `g.reproduciendo` se publica, pero solo lo usa la pantalla.
- Protección contra trampas: `actual.audio` y `actual.id` permiten deducir la respuesta, y se acepta.
