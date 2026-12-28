# Fase 2: Adivina el opening — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Añadir a las salas online el juego "Adivina el opening": openings de anime con el audio de AnimeThemes que suenan en la pantalla de sala, pulsador en el móvil, puntos por partes (canción 2, artista 1, anime 3) y dos modos de respuesta, hablada y escrita.

**Architecture:** Mismo patrón que la fase 1. Los openings salen de un **catálogo fijo** en el repo (`src/juego-opening/openings.json`), como las canciones del juego del año, generado una vez con `herramientas/generar-openings.js`. La lógica del juego es pura y se prueba con Vitest: `src/juego-opening/reglas.js` y el traductor `src/online/partida-opening.js`. El anfitrión ya elige el juego por `meta.juego` con un adaptador de `src/online/juegos/` (R10): esta fase generaliza ese adaptador (participantes sin equipo, reloj, hora de cada acción) y añade `juegos/opening.js`.

**Tech Stack:** Vite, Vitest, Firebase Realtime Database + Anonymous Auth (fase 1), `@material/web`, `<audio>` HTML con los `.ogg` de `https://a.animethemes.moe/`. Para generar el catálogo (solo en local, nunca en la partida): los datos Next.js de la web `animethemes.moe` y la API GraphQL de AniList (`https://graphql.anilist.co`).

**Spec:** `docs/superpowers/specs/2026-12-27-salas-online-design.md` (sección "Adivina el opening (fase 2)"). Este plan se apoya en el código de la fase 1 tal como está en la rama `fase-2-opening` y en las decisiones del ledger `.superpowers/sdd/2026-12-27-fase-1-salas-y-juego-del-anio/progress.md`. La revisión previa está en `.superpowers/sdd/2026-12-27-fase-2-adivina-el-opening/preflight.md` y lo que se ha hecho con cada punto, en `plan-revision.md` de esa carpeta.

**Decisiones del usuario:**
- 27/12/2026, tras revisar el plan: (1) los openings se filtran por una **época** que se elige al crear la sala, como en el juego del año; (2) se puede empezar con **1 jugador**; (3) modo escrita con **20 s** para responder (más el margen de 1,5 s), y **hablada** sigue siendo el modo por defecto.
- 28/12/2026: el catálogo es un **JSON fijo en el repo**. En la partida no se llama a la API de AnimeThemes (da 503 tras un desafío de Cloudflare y además la bloquea CORS). El audio sale de `https://a.animethemes.moe/<audio.basename>`, que suena desde github.io.

## Global Constraints

- **Catálogo fijo.** `src/juego-opening/openings.json` se genera con `node herramientas/generar-openings.js` y se guarda en git. El juego solo lo lee (import dinámico). Ninguna parte de la app llama a AnimeThemes ni a AniList; solo el `<audio>` pide los `.ogg` a `a.animethemes.moe`.
- **El generador** va despacio: como mucho **1 petición por segundo** a cada sitio, con un User-Agent genérico (`Mozilla/5.0 (compatible; catalogo-openings/1.0)`) y sin datos personales (ni nombre, ni correo, ni nombre del proyecto en cabeceras o URLs).
- Puntos: **canción 2, artista 1, anime 3** (máximo 6 por canción). Juego individual: cada móvil es un jugador, y quien entra tarde empieza con 0 puntos.
- El primero que pulsa responde: gana la pulsación con menor `serverTimestamp` (`accion.hora`).
- Fallo total: el pulsador se reabre para el resto, la música sigue y quien falló no puede volver a pulsar en esa canción. Acierto parcial: los demás pueden rebotar las partes que falten.
- Opciones al crear la sala: número de canciones (por defecto **15**), modo de respuesta (**`hablada`** o **`escrita`**) y **época** (por defecto "Todas (2000–hoy)").
- La música suena solo en la pantalla de sala. El mando de anfitrión va en el móvil de quien organiza.
- Sin protección contra trampas. Los móviles no muestran la solución antes de revelarla; el mando la ve después de "Ver respuesta". En los datos no se oculta.
- Plan Spark de Firebase, sin Cloud Functions: toda la lógica corre en la pantalla de sala.
- Interfaz en español y Material 3 (`@material/web` y tema de `src/tema/`). El pulsador ocupa al menos media pantalla del móvil. Seguir la guía `frontend-design:frontend-design` en las pantallas.
- **Se reutilizan por nombre, sin copiarlos:** `repo.js`, `sala.js` (`repartoEspera`, `esMando`, `MAX_JUGADORES`, `salaLlena`), `arrancarAnfitrion(c, repo, …)`, el router (`ir`, `reemplazar`), `ui/html.js` (`esc`, `url`, `crearAviso`, `enviarConEnter`, `enfocar`), `ui/reproductor.js` (`crearReproductor`, `htmlDisco`, `pintarDisco`), `ui/linea.js` (`color`), `movil/jugada.js` (`crearCandado`, `ESPERA_MS`), `pantalla/partida.js` (`datosDelBoton`, `recienPintado`, `MIRAR_MS`) y `movil/mando.js` (`htmlPanelMando`, `accionesMando`).
- **Toda acción que depende del estado lleva lo que vio quien la envía** (R12/R13): `datos.carta = actual.id` en todas las acciones del opening, y además `datos.turno = ronda.respuestas.length` en `puntuar`. En la pantalla, esos valores van en el botón al pintarlo (`data-carta`, `data-turno`) y se leen con `datosDelBoton`; cada botón que cambia la partida respeta `recienPintado` (R14).
- **Reglas de Firebase:** Task 6 amplía `acciones/*/datos`. **DEPLOY PENDIENTE:** antes de publicar la fase 2 hay que desplegarlas (`npx firebase deploy --only database --project hits-teams`), como se hizo con R12/R13. Sin ese despliegue, en producción se rechaza cada `responder`, `puntuar` y `corregir`.
- Ledger de la fase 1: R1 (no se hace push a `main`; los `closes #n` se cierran al fusionar), R2 (se permiten retoques pequeños en archivos fuera de **Files** si los pasos lo exigen), R4 revisada (Java en `C:/Program Files/Eclipse Adoptium/jdk-21.0.13.10002-hotspot/bin`, que se antepone al `PATH`; `npm run test:db` se ejecuta en local), R7 (el token del mando va en `salas/{c}/solicitudes/{uid}`), R9 (expulsar es sacar, no vetar), R10 (el anfitrión no sabe de juegos concretos), R11 (el color es el índice en la partida), R12/R13 (acciones con carta/turno), R14 (600 ms tras repintar).
- **Tests:** cada test del plan lleva aserciones con valores exactos; ninguno puede quedar vacío ni con solo un comentario. El revisor rechaza un test sin `expect`. Los que recorren muchos casos al azar usan una semilla fija e imprimen la semilla si fallan.
- Cada commit cita su issue (`(#n)`); el último commit de cada issue usa `closes #n`.

## Valores fijados (todas las tareas)

| Nombre | Valor | Dónde |
|---|---|---|
| `PUNTOS` | `{ cancion: 2, artista: 1, anime: 3 }` | reglas.js |
| `PARTES` | `['cancion', 'artista', 'anime']`. `ronda.pendientes` va siempre en este orden | reglas.js |
| `OPCIONES_CANCIONES` | `[5, 10, 15, 20, 30]`, por defecto `15` | reglas.js |
| `MODOS` | `['hablada', 'escrita']`, por defecto `'hablada'` (llamada del planificador) | reglas.js |
| `VENTANA_MS` | `300`: desde que llega la primera pulsación, el anfitrión espera 300 ms (en su reloj) a que lleguen otras, y gana la de menor `hora` (llamada del planificador) | reglas.js |
| `TIEMPO_ESCRITA_MS` | `20000` para escribir; `MARGEN_MS = 1500` de cortesía por la latencia; pasado `limite + MARGEN_MS` la respuesta cuenta como vacía (llamada del planificador) | reglas.js |
| `TIEMPO_HABLADA_MS` | `10000`: cuenta atrás solo visual; no hace nada al acabar, porque puntúa el anfitrión (llamada del planificador) | reglas.js |
| `FRAGMENTO_MS` | `30000` de música sonada (`audio.currentTime`) desde el principio; al llegar, o en `ended`/`error`, la pantalla envía `finTiempo` (spec) | reglas.js |
| `MAX_RESPUESTA` | `80` caracteres por parte; los campos del móvil llevan `maxlength="80"` y las reglas de Firebase el mismo tope | reglas.js |
| `EPOCAS` | `{ todas: { nombre: 'Todas (2000–hoy)', desde: 2000, hasta: AÑO_ACTUAL }, '2000s': { nombre: '2000–2009', desde: 2000, hasta: 2009 }, '2010s': { nombre: '2010–2019', desde: 2010, hasta: 2019 }, '2020s': { nombre: '2020–hoy', desde: 2020, hasta: AÑO_ACTUAL }, clasicos: { nombre: 'Clásicos (1980–1999)', desde: 1980, hasta: 1999 } }`, con `AÑO_ACTUAL = new Date().getFullYear()`, en este orden. Por defecto `'todas'`. Las claves son la `epoca` de `meta.opciones` (≤ 20 caracteres, ya cabe en las reglas). `clasicos` se queda solo si el catálogo tiene al menos `MIN_ANIME_POR_EPOCA` anime de 1980–1999 (Task 1 Step 4) | epocas.js |
| `MIN_OPENINGS` | `5`: si la época da menos, no se empieza (`'sin-openings'`) | catalogo.js |
| `MIN_ANIME_POR_EPOCA` | `30` anime distintos por época (el máximo de canciones, con un opening por anime y partida) | generar-openings.js, test del catálogo |
| `POR_ANIO` | `12` anime por año desde 2000 y `8` por año de 1980 a 1999, los más populares en AniList que estén en AnimeThemes | generar-openings.js |
| `MAX_OP_POR_ANIME` | `2`: los dos primeros OP válidos por `sequence` | openings-datos.js |
| `ESPERA_PETICION_MS` | `1000` entre dos peticiones al mismo sitio | generar-openings.js |
| `URL_AUDIO` | `'https://a.animethemes.moe/'` + `audio.basename` | openings-datos.js |
| Reloj del anfitrión | cada `100` ms llama a `alPasarTiempo` del juego, si lo tiene | anfitrion.js |
| Mínimo para empezar | 1 jugador en la sala (decisión del usuario) | juegos/opening.js |

## Review Focus

1. **Dos jugadores pulsan casi a la vez y llega antes la pulsación con `hora` mayor**: debe ganar la de menor `hora`, no la que llegó antes → test en Task 3 (`reglas-opening.test.js`) y en Task 6 (`anfitrion-opening.test.js`).
2. **Quien ya respondió vuelve a pulsar en la misma canción, o ya no queda nadie que pueda pulsar**: la pulsación se ignora; si nadie más puede pulsar, se revela sola en vez de quedarse esperando → test en Task 3.
3. **La pantalla de sala se recarga mientras alguien escribe su respuesta**: recupera la fase `respondiendo` con su turno y su límite, y el reloj sigue venciendo el tiempo → test de recuperación en Task 6.
4. **Una acción llega tarde** (doble clic en la pantalla, el mando y la pantalla a la vez, o un `pulsar` que esperaba sin conexión): no salta la canción siguiente ni puntúa al siguiente que pulsó → `'carta-vieja'` / `'turno-viejo'` en Task 4, y `recienPintado` en Task 8.
5. **Respuesta escrita con tildes, mayúsculas, una falta o el nombre en inglés, y respuestas cortas parecidas que no son la buena**: acierta en el primer caso y falla en el segundo ("Adp" no es "Ado"; una respuesta vacía no acierta nunca) → tests de `acierta` en Task 2.
6. **El catálogo**: cada época tiene bastantes anime para una partida de 30 canciones, cada entrada está bien formada y ningún `id` se repite → test del catálogo en Task 1. Un audio que no carga revela la canción con un aviso claro, sin quedarse colgada → Task 8.

---

## Estructura de archivos

```
herramientas/
  openings-datos.js     parseo y selección puros del generador (con tests)
  generar-openings.js   el generador: AniList + web de AnimeThemes → openings.json
src/juego-opening/
  openings.json         el catálogo (generado, en git)
  epocas.js             EPOCAS y rangoEpoca
  catalogo.js           cargarCatalogo, elegirMazo, sugerenciasDe, MIN_OPENINGS
  comparar.js           normalizar, acierta (tolerante), sugerir (autocompletado)
  reglas.js             estado puro de la partida: pulsador, respuestas, puntos
src/online/
  partida-opening.js    traductor de acciones para el anfitrión (crearPartida, procesarAccion, aPublico, pasarTiempo)
  juegos/opening.js     el juego opening para el anfitrión (JUEGOS.opening)
  pantalla/opening.js   pantalla de sala del opening
  pantalla/final.js     botones y espera de "Revancha" / "Volver a la sala de espera", para los dos juegos
  movil/opening.js      móvil: pulsador, estado y respuesta escrita
  movil/opening-estado.js  qué puede hacer el móvil con lo publicado (puro)
  movil/mando-opening.js   cuerpo del panel de anfitrión del opening
src/ui/opening.js       textos compartidos: nombres de las partes, opciones de la sala, resultado de una respuesta
tests/
  apoyo/repo-falso.js   el repo falso de tests/anfitrion.test.js, exportado
  fixtures/animethemes-anime.json  fixtures/animethemes-temporada.json  fixtures/anilist-anio.json
  openings-datos.test.js  catalogo-opening.test.js  comparar.test.js  reglas-opening.test.js
  partida-opening.test.js  anfitrion-multijuego.test.js  anfitrion-opening.test.js
  opening-movil.test.js  ui-opening.test.js
```

Se modifican: `src/online/anfitrion.js`, `src/online/juegos/anio.js`, `src/online/juegos/index.js`, `src/online/repo.js`, `src/online/sala.js`, `src/online/vista-sala.js`, `database.rules.json`, `src/inicio.js`, `src/online/pantalla/espera.js`, `src/online/pantalla/partida.js`, `src/online/movil/espera.js`, `src/online/movil/mando.js`, `src/main.js` (imports `md-*`), `.gitignore`, `tests/anfitrion.test.js`, `tests/sala.test.js`, `tests/mando-movil.test.js`, `tests/db/reglas-db.test.js`, `tests/db/repo.test.js` y `.superpowers/sdd/2026-12-27-fase-2-adivina-el-opening/modelo-datos.md`.

## Modelo de datos (añadidos a la fase 1)

```
salas/{codigo}/
  meta:        { …, juego: 'anio'|'opening', opciones }
               opciones del opening: { canciones: number, modo: 'hablada'|'escrita', epoca: string }   (sin `meta`)
  jugadores/{uid}: { nombre, conectado }            (en opening no hay equipo)
  publico:     string   (JSON de aPublico(g) de partida-opening, más rechazados: [])
  acciones/{pushId}: { uid, tipo, datos, hora: serverTimestamp }
privado/{codigo}.estado: string (JSON de g, más procesadas y sesion, como en la fase 1)
```
No hay nodo de sugerencias: el autocompletado sale del catálogo, que el móvil ya tiene.

**Opening** (una entrada del catálogo y una carta del mazo):
```
{ id: number /* theme.id de AnimeThemes */, anime: string /* title.romaji */, ingles: string|null, sinonimos: string[],
  cancion: string /* song.title.romaji */, artistas: string[], anio: number, secuencia: number /* sequence ?? 1 */,
  audio: 'https://a.animethemes.moe/<audio.basename>' }
```
Se muestra como `OP${secuencia}`. Los candidatos para acertar el anime son `[anime, ingles, ...sinonimos]` sin vacíos.

**Estado `g`** (reglas.js):
```
{ juego: 'opening', modo, total, numero /* 1-based */, actual: Opening, mazo: Opening[],
  fase: 'sonando'|'pulsado'|'respondiendo'|'revelada'|'final',
  jugadores: Array<{ uid, nombre, puntos }>   /* en orden de llegada: su índice es su color (R11) */,
  ronda: { pendientes: string[] /* partes sin acertar, en el orden de PARTES */, bloqueados: string[] /* uids que ya respondieron */,
           ventana: null | { hasta: number, pulsaciones: Array<{ uid, hora }> },
           turno: null | { uid, limite: number|null },
           respuestas: Array<{ uid, texto: {cancion,artista,anime}|null, marcas: {cancion,artista,anime: boolean|null}, puntos: number }>,
           solucionVisible: boolean },
  reproduciendo: { fuente: 'animethemes', id, inicio: null, pausado: boolean } }
```
En `marcas`, `null` indica que la parte ya estaba acertada y no se jugaba. `g` es JSON puro: `JSON.parse(JSON.stringify(g))` es igual a `g`. El anfitrión le añade `rechazados` (siempre `[]` en opening).

**Acciones del opening** (`tipo` y `datos`):

| Tipo | Quién | `datos` |
|---|---|---|
| `pulsar` | jugador | `{ carta }` |
| `responder` | jugador en turno (escrita) | `{ carta, cancion, artista, anime }`, textos de ≤ 80 |
| `puntuar` | mando o pantalla (hablada) | `{ carta, turno, cancion, artista, anime }`, las tres booleanas |
| `verRespuesta`, `revelar` (saltar canción), `siguiente`, `finTiempo` | mando o pantalla | `{ carta }` |
| `corregir` | mando o pantalla | `{ carta, respuesta: number, parte: 'cancion'\|'artista'\|'anime', valor: boolean }` |
| `empezar`, `expulsar {uid}` | mando | los maneja `anfitrion.js`, como en la fase 1 |

---

### Task 1: Catálogo fijo de openings (#14)

**Files:**
- Create: `herramientas/openings-datos.js`, `herramientas/generar-openings.js`, `src/juego-opening/epocas.js`, `src/juego-opening/catalogo.js`, `src/juego-opening/openings.json`, `tests/fixtures/animethemes-anime.json`, `tests/fixtures/animethemes-temporada.json`, `tests/fixtures/anilist-anio.json`
- Modify: `.gitignore` (añadir `herramientas/.cache/`)
- Test: `tests/openings-datos.test.js`, `tests/catalogo-opening.test.js`

**Interfaces:**
- Produces, en `herramientas/openings-datos.js` (puro, sin red ni disco):
  - `URL_AUDIO`, `MAX_OP_POR_ANIME`
  - `datosNext(texto: string): { buildId: string|null, pageProps: object }`: de una página HTML lee el `<script id="__NEXT_DATA__" type="application/json">` (`buildId` y `props.pageProps`); de la ruta de datos `/_next/data/…json` lee `pageProps` y da `buildId: null`. Si no hay ninguno de los dos, lanza `Error('Sin datos de Next.js')`.
  - `animesDeTemporada(pageProps): Array<{ slug, romaji, anio, formato }>`: de `pageProps.season.anime.nodes[]` (`slug`, `title.romaji`, `year`, `formatLocalized`)
  - `idAniList(anime): number|null`: del `resourcesV2[]` con `site === 'ANILIST'`, el número de `link` (`https://anilist.co/anime/101922` → `101922`)
  - `clave(texto): string`: para emparejar títulos: `NFKD`, sin `\p{M}`, minúsculas y sin nada que no sea `\p{L}` o `\p{N}`
  - `emparejar(media, temporada): string[]`: los `slug` de `temporada` con `formato === 'TV'` cuya `clave(romaji)` coincide con la de `media.title.romaji`, `media.title.english` o algún `media.synonyms[]` (claves vacías fuera)
  - `openingsDeAnime(anime, { media = null, max = MAX_OP_POR_ANIME } = {}): Opening[]`: de `pageProps.anime` de la página `/anime/<slug>`
  - `consultaAniList(anio, pagina = 1): { query: string, variables: { anio, pagina, porPagina: 50 } }`: `Page(page: $pagina, perPage: $porPagina) { media(seasonYear: $anio, type: ANIME, format: TV, isAdult: false, sort: POPULARITY_DESC) { id title { romaji english } synonyms } }`
  - `ordenarCatalogo(openings): Opening[]`: sin `id` repetidos (se queda el primero) y ordenado por `anio`, después `anime` (`localeCompare('es')`) y después `secuencia`
  - `resumenPorEpoca(catalogo, epocas): Record<clave, { openings: number, animes: number }>`
- Produces, en `herramientas/generar-openings.js` (el único que va a la red): `node herramientas/generar-openings.js [--sin-cache]` escribe `src/juego-opening/openings.json`.
- Produces, en `src/juego-opening/epocas.js`: `EPOCAS`, `EPOCA_POR_DEFECTO = 'todas'`, `rangoEpoca(epoca): { desde, hasta }` (el de `'todas'` si la clave no existe), `enEpoca(opening, epoca): boolean`.
- Produces, en `src/juego-opening/catalogo.js`:
  - `MIN_OPENINGS`
  - `cargarCatalogo(): Promise<Opening[]>`: `import('./openings.json').then((m) => m.default)`. Es dinámico para que el juego del año no cargue el catálogo.
  - `elegirMazo(catalogo, { epoca, cantidad }, azar = Math.random): Opening[]`: los de la época, barajados con Fisher–Yates usando `azar`, uno por anime (el primero que salga de cada `anime`), y como mucho `cantidad`
  - `sugerenciasDe(catalogo): { canciones: string[], artistas: string[], animes: string[] }`: todas las canciones, artistas y nombres de anime (`anime`, `ingles`, `sinonimos`), tras `trim`, sin vacíos ni repetidos por texto exacto, ordenados con `localeCompare('es')`

**Cómo se lee la web de AnimeThemes** (comprobado el 28/12/2026 con la página de `kimetsu_no_yaiba` y la de `/year/2019/spring`; la API `api.animethemes.moe` no se usa):
- `buildId`: del `__NEXT_DATA__` de `https://animethemes.moe/`. Cambia cuando la web se reconstruye: si una ruta de datos da `404`, se vuelve a leer una vez y se repite la petición.
- Temporada: `https://animethemes.moe/_next/data/{buildId}/year/{anio}/{temporada}.json`, con `temporada` en `winter`, `spring`, `summer`, `fall`. La lista está en `pageProps.season.anime.nodes[]`.
- Anime: `https://animethemes.moe/_next/data/{buildId}/anime/{slug}.json` → `pageProps.anime`, con:
  - `slug`, `year`, `title: { romaji, english }`, `synonyms: [{ text }]`, `resourcesV2: [{ site, link }]`;
  - `themes: [{ id, type: 'OP'|'ED', sequence: number|null, group, song: { title: { romaji }, staff: [{ role, artist: { name: { main } } }] }, entries: [{ version, nsfw, spoiler, videos: { nodes: [{ audio: { basename } }] } }] }]`.
- `a.animethemes.moe` responde `403` fuera del navegador: el generador no comprueba el audio y se fía de `audio.basename`. Task 8 lo comprueba sonando.

**Reglas de `openingsDeAnime`** (llamadas del planificador):
- Un tema es válido si cumple todo esto:
  - `type === 'OP'` y `group == null` (los `group` son versiones alternativas del mismo tema);
  - `song.title.romaji` no está vacío tras `trim`;
  - tiene al menos un `song.staff[]` con `role === 'Performance'` y `artist.name.main` no vacío;
  - tiene una entrada con `nsfw === false` y `spoiler === false` con algún `videos.nodes[].audio.basename` que acaba en `.ogg`.
- De la entrada válida de menor `version` (`null` cuenta como 1), el primer `.ogg`: `audio = URL_AUDIO + basename`.
- `anime = title.romaji`; `ingles = title.english ?? media?.title?.english ?? null`; `sinonimos` = los `synonyms[].text` sin vacíos y sin los que tienen la misma `clave` que `anime` o `ingles`; `cancion` = `song.title.romaji`; `artistas` = los `artist.name.main` de `Performance`, sin repetidos y en su orden; `anio = year`; `secuencia = sequence ?? 1`; `id = theme.id`.
- Se ordenan por `secuencia` y se devuelven como mucho `max`.

**El generador** (`generar-openings.js`):
- `pedir(url, opciones)`: espera hasta que pasen `ESPERA_PETICION_MS` desde la última petición a ese mismo host, con el User-Agent de las Global Constraints. Guarda cada respuesta en `herramientas/.cache/<sha1 de la url y el cuerpo>.json` y, si ya está, la usa sin pedirla (salvo con `--sin-cache`). AniList: un `429` espera los segundos de `Retry-After` (aquí, en Node, sí se leen) y reintenta hasta 3 veces. Cualquier otro fallo para el script con el URL y el estado.
- Para cada año de 1980 a `AÑO_ACTUAL`:
  - lee las cuatro temporadas de AnimeThemes y junta su lista;
  - pide a AniList `consultaAniList(anio, 1)` y, si hacen falta más, la página 2;
  - recorre los `media` en orden de popularidad; para cada `slug` de `emparejar(media, lista)`, lee el anime y, si `idAniList(anime) === media.id` y `openingsDeAnime(anime, { media })` no está vacío, lo añade;
  - para cuando tiene `POR_ANIO(anio)` anime, o se acaban los `media`. Los que no empareja los escribe en la consola.
- Escribe `ordenarCatalogo(todos)` en `openings.json` como un array con una entrada por línea (`[\n  {…},\n  {…}\n]\n`) e imprime `resumenPorEpoca`.
- Sale con código `1` si una época que no es `clasicos` tiene menos de `MIN_ANIME_POR_EPOCA` anime. Si es `clasicos`, avisa con `Clásicos: N anime; quita 'clasicos' de EPOCAS` y sale con `0`.

- [ ] **Step 1: Guardar las fixtures reales, recortadas.** Con `curl` y el User-Agent de las Global Constraints, tres peticiones:
  - `/_next/data/{buildId}/anime/kimetsu_no_yaiba.json` → `tests/fixtures/animethemes-anime.json`. Se deja `pageProps.anime` con `id`, `slug`, `title` (`romaji`, `english`), `year`, `season`, `synonyms`, `resourcesV2` (solo `MAL` y `ANILIST`) y `themes` (los tres: OP1, ED1 y ED2, este con su entrada `spoiler: true`), cada entrada con un solo vídeo. Fuera `imagesV2`, `synopsis`, `studios`, `series` y el `theme`/`anime` repetido dentro de cada entrada.
  - `/_next/data/{buildId}/year/2019/spring.json` → `tests/fixtures/animethemes-temporada.json`, con 3 nodos (uno es `kimetsu_no_yaiba`, otro no es `TV`), sin `themes` ni `imagesV2`.
  - `consultaAniList(2019)` a `https://graphql.anilist.co` → `tests/fixtures/anilist-anio.json`, con 3 `media` (uno es el 101922).

  Si algún campo no coincide con lo de arriba, se ajusta el parseo a lo real y se anota en el mensaje del commit. Si la web o AniList no responden, la tarea queda **BLOCKED** y se avisa al controlador: no se inventan fixtures ni catálogo a mano.
- [ ] **Step 2: Tests.** Los casos raros se fabrican con `structuredClone` de las fixtures.
```js
// tests/openings-datos.test.js
import anime from './fixtures/animethemes-anime.json';
import temporada from './fixtures/animethemes-temporada.json';
import anilist from './fixtures/anilist-anio.json';
const kny = () => structuredClone(anime.pageProps.anime);
const op = (a) => a.themes.find((t) => t.type === 'OP');

test('datosNext lee el HTML y la ruta de datos', () => {
  const html = `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ buildId: 'abc', props: { pageProps: { x: 1 } } })}</script></html>`;
  expect(datosNext(html)).toEqual({ buildId: 'abc', pageProps: { x: 1 } });
  expect(datosNext(JSON.stringify({ pageProps: { x: 2 }, __N_SSG: true }))).toEqual({ buildId: null, pageProps: { x: 2 } });
  expect(() => datosNext('<html></html>')).toThrow('Sin datos de Next.js');
});
test('openingsDeAnime da el OP1 de Kimetsu con la forma del catálogo y sin los ED', () => {
  expect(openingsDeAnime(kny())).toEqual([{
    id: 9139, anime: 'Kimetsu no Yaiba', ingles: 'Demon Slayer: Kimetsu no Yaiba', sinonimos: ['Blade of Demon Destruction'],
    cancion: 'Gurenge', artistas: ['LiSA'], anio: 2019, secuencia: 1,
    audio: 'https://a.animethemes.moe/KimetsuNoYaiba-OP1-NCBD1080.ogg',
  }]);
});
test('descarta el OP sin canción, sin intérprete, sin .ogg, solo con entradas nsfw o spoiler, o con group', () => {
  const casos = [
    (t) => { t.song.title.romaji = '  '; },
    (t) => { t.song.staff.forEach((s) => { s.role = 'Composition'; }); },
    (t) => { t.entries.forEach((e) => e.videos.nodes.forEach((v) => { v.audio = null; })); },
    (t) => { t.entries.forEach((e) => { e.nsfw = true; }); },
    (t) => { t.entries.forEach((e) => { e.spoiler = true; }); },
    (t) => { t.group = { name: 'English Version' }; },
  ];
  for (const romper of casos) { const a = kny(); romper(op(a)); expect(openingsDeAnime(a)).toEqual([]); }
});
test('como mucho MAX_OP_POR_ANIME, por secuencia', () => {
  const a = kny();
  const otro = (id, sequence) => ({ ...structuredClone(op(a)), id, sequence });
  a.themes.push(otro(9301, 3), otro(9300, 2));
  expect(openingsDeAnime(a).map((o) => [o.id, o.secuencia])).toEqual([[9139, 1], [9300, 2]]);
  expect(openingsDeAnime(a, { max: 3 }).map((o) => o.id)).toEqual([9139, 9300, 9301]);
});
test('ingles de AniList si AnimeThemes no lo trae; un sinónimo igual al título se quita', () => {
  const a = kny(); a.title.english = null; a.synonyms.push({ text: 'Kimetsu no Yaiba!' });
  const [o] = openingsDeAnime(a, { media: { title: { english: 'Demon Slayer' } } });
  expect(o.ingles).toBe('Demon Slayer'); expect(o.sinonimos).toEqual(['Blade of Demon Destruction']);
});
test('idAniList', () => {
  expect(idAniList(kny())).toBe(101922);
  expect(idAniList({ resourcesV2: [{ site: 'MAL', link: 'https://myanimelist.net/anime/38000' }] })).toBe(null);
});
test('animesDeTemporada y emparejar', () => {
  const lista = animesDeTemporada(temporada.pageProps);
  expect(lista).toHaveLength(3);
  expect(lista).toContainEqual({ slug: 'kimetsu_no_yaiba', romaji: 'Kimetsu no Yaiba', anio: 2019, formato: 'TV' });
  const media = anilist.data.Page.media.find((m) => m.id === 101922);
  expect(emparejar(media, lista)).toEqual(['kimetsu_no_yaiba']);
  expect(emparejar({ title: { romaji: 'Kimetsu no Yaiba!!', english: null }, synonyms: [] }, lista)).toEqual(['kimetsu_no_yaiba']);
  expect(emparejar({ title: { romaji: 'Nada', english: null }, synonyms: [] }, lista)).toEqual([]);
  const noTv = lista.find((x) => x.formato !== 'TV');
  expect(emparejar({ title: { romaji: noTv.romaji, english: null }, synonyms: [] }, lista)).toEqual([]);
});
test('consultaAniList', () => {
  const { query, variables } = consultaAniList(2019, 2);
  expect(variables).toEqual({ anio: 2019, pagina: 2, porPagina: 50 });
  expect(query).toContain('sort: POPULARITY_DESC'); expect(query).toContain('format: TV');
});
test('ordenarCatalogo y resumenPorEpoca', () => {
  const o = (id, anime, anio, secuencia = 1) => ({ id, anime, anio, secuencia });
  const cat = ordenarCatalogo([o(3, 'B', 2015), o(1, 'A', 2015, 2), o(2, 'A', 2015), o(1, 'A', 2015, 2), o(4, 'C', 1995)]);
  expect(cat.map((x) => x.id)).toEqual([4, 2, 1, 3]);
  const r = resumenPorEpoca(cat, { '2010s': { desde: 2010, hasta: 2019 }, clasicos: { desde: 1980, hasta: 1999 } });
  expect(r).toEqual({ '2010s': { openings: 3, animes: 2 }, clasicos: { openings: 1, animes: 1 } });
});
```
```js
// tests/catalogo-opening.test.js
import catalogo from '../src/juego-opening/openings.json';
const o = (id, anime, anio) => ({ id, anime, ingles: null, sinonimos: [], cancion: `c${id}`, artistas: ['X'], anio, secuencia: 1, audio: `https://a.animethemes.moe/${id}.ogg` });
const mini = [o(1, 'A', 2005), o(2, 'A', 2005), o(3, 'B', 2012), o(4, 'C', 2015), o(5, 'D', 1995)];

test('rangoEpoca y enEpoca', () => {
  expect(rangoEpoca('2000s')).toEqual({ desde: 2000, hasta: 2009 });
  expect(rangoEpoca('nada')).toEqual({ desde: 2000, hasta: new Date().getFullYear() });
  expect(enEpoca(o(9, 'Z', 2009), '2000s')).toBe(true); expect(enEpoca(o(9, 'Z', 2010), '2000s')).toBe(false);
  expect(Object.keys(EPOCAS).every((k) => k.length <= 20)).toBe(true);
  expect(Object.keys(EPOCAS)[0]).toBe('todas');
});
test('elegirMazo: solo la época, uno por anime y como mucho la cantidad', () => {
  expect(elegirMazo(mini, { epoca: '2010s', cantidad: 5 }).map((x) => x.id).sort()).toEqual([3, 4]);
  const d2000 = elegirMazo(mini, { epoca: '2000s', cantidad: 5 });
  expect(d2000).toHaveLength(1); expect(d2000[0].anime).toBe('A');
  const todas = elegirMazo(mini, { epoca: 'todas', cantidad: 2 });
  expect(todas).toHaveLength(2); expect(new Set(todas.map((x) => x.anime)).size).toBe(2);
  expect(todas.every((x) => x.anio >= 2000)).toBe(true);
});
test('elegirMazo baraja con el azar que se le da', () => {
  const a = elegirMazo(mini, { epoca: 'todas', cantidad: 3 }, () => 0).map((x) => x.id);
  expect(elegirMazo(mini, { epoca: 'todas', cantidad: 3 }, () => 0).map((x) => x.id)).toEqual(a);
});
test('sugerenciasDe: sin repetidos y ordenadas', () => {
  const lista = [{ ...o(1, 'B', 2010), ingles: 'Bee', sinonimos: ['B', ' '], cancion: 'x', artistas: ['Z', 'Y'] },
                 { ...o(2, 'A', 2011), cancion: 'x ', artistas: ['Y'] }];
  expect(sugerenciasDe(lista)).toEqual({ canciones: ['x'], artistas: ['Y', 'Z'], animes: ['A', 'B', 'Bee'] });
});
test('el catálogo: bien formado, ids únicos y cada época con al menos 30 anime (Review Focus 6)', () => {
  expect(new Set(catalogo.map((x) => x.id)).size).toBe(catalogo.length);
  for (const x of catalogo) {
    expect(x).toEqual({ id: expect.any(Number), anime: expect.any(String), ingles: x.ingles === null ? null : expect.any(String),
      sinonimos: expect.any(Array), cancion: expect.any(String), artistas: expect.any(Array), anio: expect.any(Number),
      secuencia: expect.any(Number), audio: expect.stringMatching(/^https:\/\/a\.animethemes\.moe\/.+\.ogg$/) });
    expect(x.artistas.length).toBeGreaterThan(0);
  }
  for (const clave of Object.keys(EPOCAS)) {
    expect(new Set(catalogo.filter((x) => enEpoca(x, clave)).map((x) => x.anime)).size, clave).toBeGreaterThanOrEqual(30);
  }
});
```
- [ ] **Step 3: Ejecutar** `npm test`. Esperado: FAIL, los módulos no existen.
- [ ] **Step 4: Implementar** `openings-datos.js`, `epocas.js`, `catalogo.js` y `generar-openings.js`. Ejecutar `node herramientas/generar-openings.js` (unos 15 minutos la primera vez; después tira de la caché). Si avisa de que `clasicos` no llega a `MIN_ANIME_POR_EPOCA`, quitar `clasicos` de `EPOCAS`. Anotar en el mensaje del commit el `resumenPorEpoca` y cuántos anime no se emparejaron.
- [ ] **Step 5: Ejecutar** `npm test` y `npm run build`. Esperado: PASS, y `openings.json` va en un trozo aparte del build.
- [ ] **Step 6: Commit** `feat: catálogo fijo de openings con el audio de AnimeThemes (closes #14)`.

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
  - Si no, para cada `variantes(candidato)` normalizada `c` que no quede vacía, acierta cuando `distancia(r, c) <= tolerancia(c.length)`, o cuando las dos cadenas sin espacios coinciden.
- Candidatos por parte:
  - canción: `[cancion]`;
  - artista: `artistas`, y basta con acertar uno (llamada del planificador);
  - anime: `[anime, ingles, ...sinonimos]`, sin `null` ni vacíos.
- `sugerir`:
  - Con menos de 2 caracteres normalizados → `[]`.
  - Primero, los elementos con una palabra (normalizada) que empieza por el texto; después, los que lo contienen. Cada grupo en el orden de `lista`.
  - Sin repetidos y como mucho `max`.

- [ ] **Step 1: Tests**
```js
test('normalizar', () => {
  expect(normalizar('  Shingeki  no Kyojin!! ')).toBe('shingeki no kyojin');
  expect(normalizar('Pokémon')).toBe('pokemon');
  expect(normalizar('Tōkyō Ghoul')).toBe('tokyo ghoul'); expect(normalizar('Toukyou Ghoul')).toBe('tokyo ghoul');
  expect(normalizar('The Promised Neverland')).toBe('promised neverland');
  expect(normalizar('Fate/Zero')).toBe('fate zero');
  expect(normalizar('Kaguya & Shirogane')).toBe('kaguya and shirogane');
});
test('variantes', () => {
  expect(variantes('Shingeki no Kyojin Season 2')).toContain('Shingeki no Kyojin');
  expect(variantes('unravel (TV Size)')).toContain('unravel');
  expect(variantes('Mob Psycho 100 II')).toContain('Mob Psycho 100');
});
test('tolerancia', () => { expect([3, 4, 7, 8, 14, 15].map(tolerancia)).toEqual([0, 1, 1, 2, 2, 3]); });
test('distancia', () => { expect(distancia('gurenje', 'gurenge')).toBe(1); expect(distancia('', 'abc')).toBe(3); expect(distancia('ado', 'ado')).toBe(0); });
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
  expect(acierta('', ['x'])).toBe(false); expect(acierta('  !! ', [''])).toBe(false); expect(acierta('x', [])).toBe(false);
});
test('sugerir', () => {
  const l = ['Kimetsu no Yaiba', 'Jujutsu Kaisen', 'Akame ga Kill', 'Kaiji'];
  expect(sugerir('kime', l)).toEqual(['Kimetsu no Yaiba']);
  expect(sugerir('kai', l)).toEqual(['Jujutsu Kaisen', 'Kaiji']);
  expect(sugerir('ka', l)).toEqual(['Jujutsu Kaisen', 'Kaiji', 'Akame ga Kill']);
  expect(sugerir('ka', l, 1)).toEqual(['Jujutsu Kaisen']);
  expect(sugerir('k', l)).toEqual([]);
  expect(sugerir('ka', [...l, 'Kaiji'])).toEqual(['Jujutsu Kaisen', 'Kaiji', 'Akame ga Kill']);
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
- Consumes: `acierta` (Task 2); `EPOCAS`, `EPOCA_POR_DEFECTO` (Task 1, `epocas.js`).
- Produces: las constantes de "Valores fijados" que dicen `reglas.js` y estas funciones. Todas, salvo `crear`, `ranking`, `opcionesValidas` y `candidatos`, modifican `g` y devuelven `boolean` (si se aplicó):
  - `opcionesValidas(o): { canciones, modo, epoca }`: `canciones` (número o texto) fuera de `OPCIONES_CANCIONES` → 15; `modo` desconocido → `'hablada'`; `epoca` que no es clave de `EPOCAS` → `'todas'`
  - `candidatos(opening, parte): string[]`: los de Task 2
  - `crear({ jugadores: Array<{uid,nombre}>, modo, openings }): g`: `total = openings.length`, `numero = 1`, `actual = openings[0]`, `mazo` el resto, `fase 'sonando'`, `jugadores` con 0 puntos, `reproduciendo = { fuente: 'animethemes', id: actual.id, inicio: null, pausado: false }`. `siguiente` actualiza `reproduciendo.id`.
  - `anadirJugador(g, { uid, nombre })`: al final, con 0 puntos; `false` si ya está o en `final`
  - `quitarJugador(g, uid)`
  - `pulsar(g, uid, hora, ahora)`
  - `cerrarVentana(g, ahora)`
  - `responder(g, uid, texto, ahora)`, solo en modo escrita
  - `puntuar(g, marcas)`, solo en modo hablada
  - `vencerTurno(g, ahora)`
  - `verRespuesta(g)`, `finTiempo(g)`, `revelar(g)`, `siguiente(g)`
  - `corregir(g, indice, parte, valor)`
  - `ranking(g): Array<{ uid, nombre, puntos, puesto }>`: por puntos de mayor a menor; los empates comparten puesto (1, 1, 3) y entre ellos se ordena por nombre (`localeCompare('es')`)

**Máquina de estados:**
- **`pulsar`**
  - Se acepta en `sonando` o `pulsado` si `uid` está en `g.jugadores`, no está en `bloqueados` y no ha pulsado ya en esta ventana. Si `hora` no es un número, cuenta `ahora`.
  - La primera pulsación crea `ventana = { hasta: ahora + VENTANA_MS, pulsaciones: [] }`, pasa a `pulsado` y pone `pausado = true`. Cada pulsación se añade a `pulsaciones` como `{ uid, hora }`.
- **`cerrarVentana`**
  - Solo en `pulsado` y con `ahora >= ventana.hasta`.
  - Gana la pulsación de menor `hora`; si empatan, la que llegó primero.
  - Pasa a `respondiendo` con `turno = { uid, limite }`: `limite = ahora + TIEMPO_ESCRITA_MS` en escrita, `null` en hablada. La ventana se borra.
- **Resolver una respuesta** (interno, lo usan `responder`, `puntuar`, `vencerTurno` y `quitarJugador`)
  - Cada parte pendiente acertada suma `PUNTOS[parte]`. Las partes que ya no estaban pendientes quedan con marca `null`.
  - Se añade la respuesta a `respuestas`, el `uid` pasa a `bloqueados` y se quitan las partes acertadas de `pendientes`.
  - Si no quedan partes, o no queda ningún jugador de `g.jugadores` sin bloquear (los desconectados cuentan como que pueden pulsar), → `revelada`.
  - Si no, se vuelve a `sonando` con `pausado = false` y `turno = null`. Este es el rebote, y es igual tras un fallo total que tras un acierto parcial.
- **`responder`**
  - Solo de `turno.uid`, en `respondiendo` y modo escrita, con `ahora <= limite + MARGEN_MS`.
  - Recorta cada texto a `MAX_RESPUESTA` caracteres (lo que no sea texto cuenta como `''`) y lo corrige con `acierta` y `candidatos`.
- **`puntuar`**: en `respondiendo` y modo hablada; `marcas[parte] === true` es acierto. La respuesta queda con `texto: null` (en hablada no hay texto).
- **`vencerTurno`**: en `respondiendo` y modo escrita, si `ahora > limite + MARGEN_MS`, resuelve con `texto: null` y todo mal.
- **`verRespuesta`**: pone `solucionVisible = true` en cualquier fase que no sea `final`; `false` si ya lo estaba.
- **`finTiempo`**: solo en `sonando` → `revelada`. En `pulsado` o `respondiendo` se ignora.
- **`revelar`** (saltar canción): desde `sonando`, `pulsado` o `respondiendo` → `revelada`, sin añadir respuesta.
- **`revelada`**: `pausado = false`, para que la canción siga sonando mientras se ve la solución (llamada del planificador).
- **`siguiente`**
  - Solo desde `revelada`.
  - Si quedan canciones, saca la siguiente del `mazo`, suma 1 a `numero`, pone una `ronda` nueva y pasa a `sonando`.
  - Si `numero === total`, pasa a `final` con `pausado = true`.
- **`corregir`**
  - En `sonando`, `pulsado`, `respondiendo` o `revelada`, sobre `ronda.respuestas[indice]`, cuyo jugador sigue en `g.jugadores`.
  - `false` si la marca de esa parte es `null` (no se jugaba), si ya vale `valor`, o si `valor` es `true` y otra respuesta ya tiene esa parte a `true` (la parte ya está acertada).
  - Ajusta los puntos del jugador por la diferencia y de la respuesta, y recalcula `pendientes`: son las partes que ninguna respuesta tiene a `true`.
  - Si, fuera de `revelada`, se quedan sin partes pendientes → `revelada`.
- **`quitarJugador`** (lo usa el anfitrión al expulsar, Task 6)
  - Quita su pulsación de la `ventana`, si la hay; si la ventana se queda vacía, vuelve a `sonando` con `pausado = false`.
  - Si tiene el `turno`, lo resuelve como todo mal (como `vencerTurno`).
  - Lo saca de `g.jugadores` y de `bloqueados`, y después mira si queda alguien que pueda pulsar (si no, → `revelada`). `false` si no estaba.

- [ ] **Step 1: Tests.** Datos comunes:
```js
const op = (id, anime, ingles, cancion, artista, anio) => ({ id, anime, ingles, sinonimos: [], cancion, artistas: [artista], anio, secuencia: 1, audio: `https://a.animethemes.moe/${id}.ogg` });
const openings = [
  op(1, 'Kimetsu no Yaiba', 'Demon Slayer', 'Gurenge', 'LiSA', 2019),
  op(2, 'Shingeki no Kyojin', 'Attack on Titan', 'Guren no Yumiya', 'Linked Horizon', 2013),
  op(3, 'Tokyo Ghoul', null, 'unravel', 'TK from Ling tosite sigure', 2014),
];
const jugadores = [{ uid: 'u1', nombre: 'Ana' }, { uid: 'u2', nombre: 'Leo' }, { uid: 'u3', nombre: 'Eva' }];
const nada = { cancion: false, artista: false, anime: false };
const puntos = (g, uid) => g.jugadores.find((j) => j.uid === uid).puntos;
const turnoDe = (g, uid, t) => { pulsar(g, uid, t, t); cerrarVentana(g, t + VENTANA_MS); };
```
```js
test('gana la pulsación de menor hora aunque llegue después (Review Focus 1)', () => {
  const g = crear({ jugadores, modo: 'hablada', openings });
  expect(pulsar(g, 'u1', 1050, 0)).toBe(true); expect(g.fase).toBe('pulsado'); expect(g.reproduciendo.pausado).toBe(true);
  expect(pulsar(g, 'u2', 1000, 100)).toBe(true); expect(pulsar(g, 'u2', 1001, 150)).toBe(false);
  expect(g.ronda.ventana).toEqual({ hasta: 300, pulsaciones: [{ uid: 'u1', hora: 1050 }, { uid: 'u2', hora: 1000 }] });
  expect(cerrarVentana(g, 299)).toBe(false); expect(cerrarVentana(g, 300)).toBe(true);
  expect(g.fase).toBe('respondiendo'); expect(g.ronda.turno).toEqual({ uid: 'u2', limite: null }); expect(g.ronda.ventana).toBe(null);
});
test('empate de hora: gana la que llegó primero', () => {
  const g = crear({ jugadores, modo: 'hablada', openings });
  pulsar(g, 'u3', 500, 0); pulsar(g, 'u1', 500, 10); cerrarVentana(g, 300);
  expect(g.ronda.turno.uid).toBe('u3');
});
test('puntos por partes y rebote: solo quedan las partes que faltan', () => {
  const g = crear({ jugadores, modo: 'hablada', openings });
  turnoDe(g, 'u2', 0);
  expect(puntuar(g, { cancion: false, artista: false, anime: true })).toBe(true);
  expect(puntos(g, 'u2')).toBe(3); expect(g.fase).toBe('sonando'); expect(g.reproduciendo.pausado).toBe(false);
  expect(g.ronda.pendientes).toEqual(['cancion', 'artista']); expect(g.ronda.bloqueados).toEqual(['u2']); expect(g.ronda.turno).toBe(null);
  turnoDe(g, 'u1', 1000);
  expect(puntuar(g, { cancion: true, artista: true, anime: true })).toBe(true);
  expect(g.ronda.respuestas[1]).toEqual({ uid: 'u1', texto: null, marcas: { cancion: true, artista: true, anime: null }, puntos: 3 });
  expect(puntos(g, 'u1')).toBe(3); expect(g.ronda.pendientes).toEqual([]); expect(g.fase).toBe('revelada');
  expect(g.reproduciendo.pausado).toBe(false);
});
test('fallo total: quien falló no vuelve a pulsar; si no queda nadie, se revela sola (Review Focus 2)', () => {
  const g = crear({ jugadores, modo: 'hablada', openings });
  turnoDe(g, 'u1', 0); puntuar(g, nada);
  expect(g.fase).toBe('sonando'); expect(pulsar(g, 'u1', 1000, 1000)).toBe(false); expect(g.fase).toBe('sonando');
  turnoDe(g, 'u2', 2000); puntuar(g, nada);
  turnoDe(g, 'u3', 4000); puntuar(g, nada);
  expect(g.fase).toBe('revelada'); expect(g.ronda.bloqueados).toEqual(['u1', 'u2', 'u3']);
  expect(g.jugadores.map((j) => j.puntos)).toEqual([0, 0, 0]);
});
test('con un solo jugador: si falla, se revela sola', () => {
  const g = crear({ jugadores: [jugadores[0]], modo: 'hablada', openings });
  turnoDe(g, 'u1', 0); expect(puntuar(g, nada)).toBe(true); expect(g.fase).toBe('revelada');
});
test('escrita: corrige sola con faltas y nombre en inglés; vencido el tiempo cuenta vacía', () => {
  const g = crear({ jugadores, modo: 'escrita', openings });
  turnoDe(g, 'u1', 0);
  expect(g.ronda.turno).toEqual({ uid: 'u1', limite: 300 + TIEMPO_ESCRITA_MS });
  expect(puntuar(g, nada)).toBe(false);
  expect(responder(g, 'u2', { cancion: 'gurenge', artista: '', anime: '' }, 400)).toBe(false);
  expect(responder(g, 'u1', { cancion: 'gurenje', artista: '', anime: 'demon slayer' }, 5000)).toBe(true);
  expect(g.ronda.respuestas[0]).toEqual({ uid: 'u1', texto: { cancion: 'gurenje', artista: '', anime: 'demon slayer' }, marcas: { cancion: true, artista: false, anime: true }, puntos: 5 });
  expect(g.fase).toBe('sonando');
  turnoDe(g, 'u2', 6000);
  const { limite } = g.ronda.turno;
  expect(vencerTurno(g, limite + MARGEN_MS)).toBe(false);
  expect(responder(g, 'u2', { cancion: '', artista: 'LiSA', anime: '' }, limite + MARGEN_MS + 1)).toBe(false);
  expect(vencerTurno(g, limite + MARGEN_MS + 1)).toBe(true);
  expect(g.ronda.respuestas[1]).toEqual({ uid: 'u2', texto: null, marcas: { cancion: null, artista: false, anime: null }, puntos: 0 });
});
test('responder recorta a MAX_RESPUESTA', () => {
  const g = crear({ jugadores, modo: 'escrita', openings });
  turnoDe(g, 'u1', 0); responder(g, 'u1', { cancion: 'x'.repeat(200), artista: 7, anime: '' }, 1000);
  expect(g.ronda.respuestas[0].texto).toEqual({ cancion: 'x'.repeat(MAX_RESPUESTA), artista: '', anime: '' });
});
test('finTiempo solo en sonando; revelar salta desde respondiendo; verRespuesta una vez', () => {
  const g = crear({ jugadores, modo: 'hablada', openings });
  pulsar(g, 'u1', 0, 0);
  expect(finTiempo(g)).toBe(false); expect(g.fase).toBe('pulsado');
  cerrarVentana(g, 300); expect(finTiempo(g)).toBe(false);
  expect(verRespuesta(g)).toBe(true); expect(verRespuesta(g)).toBe(false); expect(g.ronda.solucionVisible).toBe(true);
  expect(revelar(g)).toBe(true); expect(g.fase).toBe('revelada'); expect(g.ronda.respuestas).toEqual([]); expect(g.reproduciendo.pausado).toBe(false);
  expect(revelar(g)).toBe(false);
  expect(siguiente(g)).toBe(true); expect(g.ronda.solucionVisible).toBe(false);
  expect(finTiempo(g)).toBe(true); expect(g.fase).toBe('revelada');
});
test('corregir suma o resta y no da dos veces la misma parte', () => {
  const g = crear({ jugadores, modo: 'escrita', openings });
  turnoDe(g, 'u1', 0); responder(g, 'u1', { cancion: 'nada', artista: '', anime: '' }, 1000);
  turnoDe(g, 'u2', 2000); responder(g, 'u2', { cancion: 'Gurenge', artista: '', anime: '' }, 3000);
  expect(g.ronda.pendientes).toEqual(['artista', 'anime']);
  expect(corregir(g, 0, 'cancion', true)).toBe(false);
  expect(corregir(g, 0, 'anime', true)).toBe(true);
  expect(puntos(g, 'u1')).toBe(3); expect(g.ronda.respuestas[0].puntos).toBe(3); expect(g.ronda.pendientes).toEqual(['artista']);
  expect(corregir(g, 0, 'anime', true)).toBe(false);
  expect(corregir(g, 1, 'cancion', false)).toBe(true);
  expect(puntos(g, 'u2')).toBe(0); expect(g.ronda.pendientes).toEqual(['cancion', 'artista']);
  expect(corregir(g, 0, 'cancion', true)).toBe(true); expect(puntos(g, 'u1')).toBe(5);
  expect(corregir(g, 5, 'cancion', true)).toBe(false);
  expect(corregir(g, 0, 'artista', true)).toBe(true); expect(g.fase).toBe('revelada'); expect(puntos(g, 'u1')).toBe(6);
});
test('corregir una parte que no se jugaba no hace nada', () => {
  const g = crear({ jugadores, modo: 'hablada', openings });
  turnoDe(g, 'u1', 0); puntuar(g, { cancion: true, artista: false, anime: false });
  turnoDe(g, 'u2', 1000); puntuar(g, nada);
  expect(g.ronda.respuestas[1].marcas.cancion).toBe(null);
  expect(corregir(g, 1, 'cancion', true)).toBe(false);
});
test('siguiente hasta final; ranking con empates', () => {
  const g = crear({ jugadores, modo: 'hablada', openings });
  expect(g.total).toBe(3); expect(g.numero).toBe(1); expect(g.mazo.map((o) => o.id)).toEqual([2, 3]);
  expect(siguiente(g)).toBe(false);
  turnoDe(g, 'u1', 0); puntuar(g, { cancion: true, artista: true, anime: true });
  expect(siguiente(g)).toBe(true);
  expect(g.numero).toBe(2); expect(g.actual.id).toBe(2); expect(g.mazo.map((o) => o.id)).toEqual([3]);
  expect(g.reproduciendo).toEqual({ fuente: 'animethemes', id: 2, inicio: null, pausado: false });
  expect(g.ronda).toEqual({ pendientes: ['cancion', 'artista', 'anime'], bloqueados: [], ventana: null, turno: null, respuestas: [], solucionVisible: false });
  turnoDe(g, 'u2', 1000); puntuar(g, { cancion: true, artista: true, anime: true });
  siguiente(g); revelar(g);
  expect(siguiente(g)).toBe(true); expect(g.fase).toBe('final'); expect(g.reproduciendo.pausado).toBe(true);
  expect(siguiente(g)).toBe(false); expect(pulsar(g, 'u3', 9000, 9000)).toBe(false);
  expect(ranking(g)).toEqual([
    { uid: 'u1', nombre: 'Ana', puntos: 6, puesto: 1 }, { uid: 'u2', nombre: 'Leo', puntos: 6, puesto: 1 },
    { uid: 'u3', nombre: 'Eva', puntos: 0, puesto: 3 },
  ]);
});
test('anadirJugador entra con 0 y puede pulsar en la canción actual', () => {
  const g = crear({ jugadores: jugadores.slice(0, 2), modo: 'hablada', openings });
  expect(anadirJugador(g, { uid: 'u3', nombre: 'Eva' })).toBe(true);
  expect(anadirJugador(g, { uid: 'u3', nombre: 'Eva' })).toBe(false);
  expect(g.jugadores.at(-1)).toEqual({ uid: 'u3', nombre: 'Eva', puntos: 0 });
  expect(pulsar(g, 'u3', 0, 0)).toBe(true);
});
test('quitarJugador: con el turno cuenta como fallo; su pulsación sale de la ventana; deja el ranking', () => {
  const g = crear({ jugadores, modo: 'hablada', openings });
  turnoDe(g, 'u3', 0);
  expect(quitarJugador(g, 'u3')).toBe(true); expect(quitarJugador(g, 'u3')).toBe(false);
  expect(g.jugadores.map((j) => j.uid)).toEqual(['u1', 'u2']); expect(g.ronda.turno).toBe(null); expect(g.fase).toBe('sonando');
  expect(g.ronda.respuestas).toEqual([{ uid: 'u3', texto: null, marcas: { cancion: false, artista: false, anime: false }, puntos: 0 }]);
  pulsar(g, 'u1', 100, 1000); pulsar(g, 'u2', 200, 1010);
  quitarJugador(g, 'u1'); cerrarVentana(g, 1300);
  expect(g.ronda.turno.uid).toBe('u2');
  expect(ranking(g).map((r) => r.uid)).toEqual(['u2']);
});
test('quitar al único que había pulsado vuelve a sonando', () => {
  const g = crear({ jugadores, modo: 'hablada', openings });
  pulsar(g, 'u1', 0, 0); quitarJugador(g, 'u1');
  expect(g.fase).toBe('sonando'); expect(g.ronda.ventana).toBe(null); expect(g.reproduciendo.pausado).toBe(false);
});
test('opcionesValidas', () => {
  expect(opcionesValidas({ canciones: 7, modo: 'x', epoca: 'zzz' })).toEqual({ canciones: 15, modo: 'hablada', epoca: 'todas' });
  expect(opcionesValidas({ canciones: '10', modo: 'escrita', epoca: '2010s' })).toEqual({ canciones: 10, modo: 'escrita', epoca: '2010s' });
  expect(opcionesValidas(undefined)).toEqual({ canciones: 15, modo: 'hablada', epoca: 'todas' });
});
test('candidatos', () => {
  expect(candidatos(openings[0], 'anime')).toEqual(['Kimetsu no Yaiba', 'Demon Slayer']);
  expect(candidatos(openings[2], 'anime')).toEqual(['Tokyo Ghoul']);
  expect(candidatos(openings[0], 'artista')).toEqual(['LiSA']); expect(candidatos(openings[0], 'cancion')).toEqual(['Gurenge']);
});
test('1000 partidas al azar: nunca más de 6 puntos por canción, nunca negativos, y todas llegan a final', () => {
  // azar con semilla: mulberry32(semilla), definida en el test; si falla, el mensaje lleva la semilla.
  for (let semilla = 1; semilla <= 1000; semilla++) {
    const azar = mulberry32(semilla);
    const g = crear({ jugadores, modo: azar() < 0.5 ? 'hablada' : 'escrita', openings });
    let ahora = 0;
    for (let paso = 0; paso < 400 && g.fase !== 'final'; paso++) {
      ahora += Math.floor(azar() * 3000);
      // una acción al azar entre pulsar (uid y hora al azar), cerrarVentana, responder|puntuar (texto o marcas al azar),
      // vencerTurno, finTiempo, revelar, siguiente, corregir (índice, parte y valor al azar) y verRespuesta
      if (g.fase === 'revelada') expect(g.ronda.respuestas.reduce((s, r) => s + r.puntos, 0), `semilla ${semilla}`).toBeLessThanOrEqual(6);
      expect(g.jugadores.every((j) => j.puntos >= 0), `semilla ${semilla}`).toBe(true);
    }
    if (g.fase !== 'final') { revelar(g); while (siguiente(g)) revelar(g); }
    expect(g.fase, `semilla ${semilla}`).toBe('final');
  }
});
```
  El comentario dentro del bucle del último test describe código que el implementador escribe; las tres `expect` van tal cual.
- [ ] **Step 2: Ejecutar** `npm test`. Esperado: FAIL.
- [ ] **Step 3: Implementar** `reglas.js`, sin DOM ni Firebase. `g` debe ser JSON puro, para guardarlo tal cual.
- [ ] **Step 4: Ejecutar** `npm test`. Esperado: PASS.
- [ ] **Step 5: Commit** `feat: reglas de Adivina el opening (closes #15)`.

### Task 4: Traductor de la partida de opening (#16)

**Files:**
- Create: `src/online/partida-opening.js`
- Test: `tests/partida-opening.test.js`

**Interfaces:**
- Consumes: `reglas.js` (Task 3).
- Produces (como `partida-anio.js`, sin `serializar`/`deserializar`: el anfitrión guarda `g` como JSON y no los usa):
  - `crearPartida(participantes: Array<{id,nombre}>, opciones, openings: Opening[]): g`: `R.crear({ jugadores: participantes.map(({ id, nombre }) => ({ uid: id, nombre })), modo: opcionesValidas(opciones).modo, openings })`. El mazo ya viene elegido (Task 6).
  - `procesarAccion(g, { uid, tipo, datos, hora }, { esMando, ahora }): { ok, motivo? }`:
    - de jugador: `pulsar`, `responder`; de mando: `puntuar`, `verRespuesta`, `revelar`, `siguiente`, `corregir`, `finTiempo`;
    - tipo que no es de ninguna lista (también `empezar` y `expulsar`) → `'no-aplica'`; de mando sin `esMando` → `'solo-mando'`;
    - `datos.carta !== g.actual.id` → `'carta-vieja'` (todas); en `puntuar`, `datos.turno !== g.ronda.respuestas.length` → `'turno-viejo'`;
    - la regla devuelve `false` → `'rechazada'`;
    - se comprueba en este orden: `'no-aplica'`, `'solo-mando'`, `'carta-vieja'`, `'turno-viejo'`, `'rechazada'`;
    - `pulsar(g, uid, hora, ahora)`; `responder(g, uid, { cancion, artista, anime }, ahora)`; `puntuar(g, { cancion, artista, anime })` (solo `=== true` es acierto); `corregir(g, datos.respuesta, datos.parte, datos.valor === true)`, con `respuesta` entero y `parte` de `PARTES` (si no, `'rechazada'`).
  - `pasarTiempo(g, ahora): boolean`: `cerrarVentana(g, ahora) || vencerTurno(g, ahora)`
  - `aPublico(g): object`: `g` sin `mazo`, con `restantes = mazo.length` y `ranking = ranking(g)`. `actual` queda en `{ id, audio }` salvo en `revelada` o `final`, o con `ronda.solucionVisible`.

- [ ] **Step 1: Tests** (los `openings` de Task 3):
```js
const participantes = [{ id: 'u1', nombre: 'Ana' }, { id: 'u2', nombre: 'Leo' }];
const nueva = (modo = 'hablada') => crearPartida(participantes, { canciones: 15, modo, epoca: 'todas' }, openings);
const de = (uid, tipo, datos, hora) => ({ uid, tipo, datos, hora });
const jugador = (ahora = 0) => ({ esMando: false, ahora });
const mando = (ahora = 0) => ({ esMando: true, ahora });

test('crearPartida', () => {
  const g = nueva();
  expect(g.jugadores).toEqual([{ uid: 'u1', nombre: 'Ana', puntos: 0 }, { uid: 'u2', nombre: 'Leo', puntos: 0 }]);
  expect(g).toMatchObject({ juego: 'opening', modo: 'hablada', total: 3, numero: 1, fase: 'sonando' });
  expect(nueva('nada').modo).toBe('hablada');
  expect(JSON.parse(JSON.stringify(g))).toEqual(g);
});
test('pulsar lleva la hora de la acción y el ahora del anfitrión', () => {
  const g = nueva();
  expect(procesarAccion(g, de('u1', 'pulsar', { carta: 1 }, 1050), jugador(0))).toEqual({ ok: true });
  expect(g.ronda.ventana).toEqual({ hasta: 300, pulsaciones: [{ uid: 'u1', hora: 1050 }] });
  expect(procesarAccion(g, de('u2', 'pulsar', { carta: 99 }, 1000), jugador(10))).toEqual({ ok: false, motivo: 'carta-vieja' });
  expect(procesarAccion(g, de('u1', 'pulsar', { carta: 1 }, 1060), jugador(20))).toEqual({ ok: false, motivo: 'rechazada' });
  expect(pasarTiempo(g, 299)).toBe(false); expect(pasarTiempo(g, 300)).toBe(true);
  expect(g.ronda.turno).toEqual({ uid: 'u1', limite: null });
});
test('las de mando sin mando, y las que no son del juego', () => {
  const g = nueva();
  for (const tipo of ['puntuar', 'verRespuesta', 'revelar', 'siguiente', 'corregir', 'finTiempo']) {
    expect(procesarAccion(g, de('u1', tipo, { carta: 1, turno: 0 }), jugador())).toEqual({ ok: false, motivo: 'solo-mando' });
  }
  for (const tipo of ['empezar', 'expulsar', 'otra']) expect(procesarAccion(g, de('u1', tipo, {}), mando())).toEqual({ ok: false, motivo: 'no-aplica' });
});
test('puntuar con el turno que se veía (Review Focus 4)', () => {
  const g = nueva();
  procesarAccion(g, de('u1', 'pulsar', { carta: 1 }, 0), jugador(0)); pasarTiempo(g, 300);
  const marcas = { cancion: true, artista: false, anime: false };
  expect(procesarAccion(g, de(null, 'puntuar', { carta: 1, turno: 5, ...marcas }), mando(400))).toEqual({ ok: false, motivo: 'turno-viejo' });
  expect(procesarAccion(g, de(null, 'puntuar', { carta: 1, turno: 0, ...marcas }), mando(400))).toEqual({ ok: true });
  expect(g.jugadores[0].puntos).toBe(2);
  expect(procesarAccion(g, de(null, 'puntuar', { carta: 1, turno: 1, ...marcas }), mando(500))).toEqual({ ok: false, motivo: 'rechazada' });
});
test('un siguiente que llega tarde no salta otra canción (Review Focus 4)', () => {
  const g = nueva();
  procesarAccion(g, de(null, 'revelar', { carta: 1 }), mando());
  expect(procesarAccion(g, de(null, 'siguiente', { carta: 1 }), mando())).toEqual({ ok: true });
  expect(procesarAccion(g, de(null, 'revelar', { carta: 1 }), mando())).toEqual({ ok: false, motivo: 'carta-vieja' });
  expect(g.numero).toBe(2); expect(g.fase).toBe('sonando');
});
test('responder y corregir', () => {
  const g = nueva('escrita');
  procesarAccion(g, de('u1', 'pulsar', { carta: 1 }, 0), jugador(0)); pasarTiempo(g, 300);
  expect(procesarAccion(g, de('u1', 'responder', { carta: 1, cancion: 'gurenge', artista: '', anime: '' }), jugador(1000))).toEqual({ ok: true });
  expect(g.jugadores[0].puntos).toBe(2);
  expect(procesarAccion(g, de(null, 'corregir', { carta: 1, respuesta: 0, parte: 'artista', valor: true }), mando())).toEqual({ ok: true });
  expect(g.jugadores[0].puntos).toBe(3);
  expect(procesarAccion(g, de(null, 'corregir', { carta: 1, respuesta: 0, parte: 'otra', valor: true }), mando())).toEqual({ ok: false, motivo: 'rechazada' });
});
test('vencer el turno escrito con el reloj', () => {
  const g = nueva('escrita');
  procesarAccion(g, de('u1', 'pulsar', { carta: 1 }, 0), jugador(0)); pasarTiempo(g, 300);
  const fin = g.ronda.turno.limite + MARGEN_MS;
  expect(pasarTiempo(g, fin)).toBe(false); expect(pasarTiempo(g, fin + 1)).toBe(true);
  expect(g.ronda.respuestas[0].texto).toBe(null);
});
test('aPublico no enseña la respuesta antes de tiempo', () => {
  const g = nueva();
  const p = aPublico(g);
  expect(p.mazo).toBeUndefined(); expect(p.restantes).toBe(2);
  expect(p.actual).toEqual({ id: 1, audio: 'https://a.animethemes.moe/1.ogg' });
  expect(p.ranking.map((r) => r.puesto)).toEqual([1, 1]);
  expect(g.mazo).toHaveLength(2);
  procesarAccion(g, de(null, 'verRespuesta', { carta: 1 }), mando());
  expect(aPublico(g).actual.cancion).toBe('Gurenge');
  const h = nueva(); procesarAccion(h, de(null, 'revelar', { carta: 1 }), mando());
  expect(aPublico(h).actual).toEqual(openings[0]);
});
```
- [ ] **Step 2: Ejecutar** `npm test`. Esperado: FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Ejecutar** `npm test`. Esperado: PASS.
- [ ] **Step 5: Commit** `feat: partida de opening para el bucle del anfitrión (#16)`.

### Task 5: Anfitrión multijuego: participantes, reloj y hora (#16)

**Files:**
- Create: `tests/apoyo/repo-falso.js`, `tests/anfitrion-multijuego.test.js`
- Modify: `src/online/anfitrion.js`, `src/online/juegos/anio.js`, `src/online/sala.js`, `tests/anfitrion.test.js`, `tests/sala.test.js`

**Interfaces:**
- Consumes: el adaptador de la fase 1 (`juegos/anio.js`, `juegos/index.js`); `equiposDesdeSala`, `repartoEspera` (`sala.js`).
- Produces:
  - **El contrato de un juego** (lo cumplen `juegoAnio` ahora y `juegoOpening` en Task 6). Un participante es `{ id, nombre }`: un equipo en el año; un jugador, con `id` = uid, en el opening.
    ```
    {
      participantes(sala): Array<{ id, nombre }>,           // los que entran en la partida, en su orden (su color)
      crear(participantes: () => Array<{id,nombre}>, opciones, { cargar }?): Promise<{ g } | { error: string }>,
      procesar(g, { uid, tipo, datos, hora }, { equipoDe, esMando, ahora }): { ok, motivo? },
      aPublico(g): object,
      tiene(g, id): boolean,
      sumar(g, { id, nombre }): true | string,              // un participante que llega con la partida empezada
      quitarSalidos?(g, ids: string[]): boolean,             // saca de g a quien ya no está en ids; true si cambia g
      terminada(g): boolean,
      participantesDe(g): Array<{ id, nombre }>,             // para la revancha, en su orden
      alPasarTiempo?(g, ahora: number): boolean,             // el reloj; true si cambia g
    }
    ```
    En `juegos/anio.js`: `tieneEquipo` → `tiene`, `sumarEquipo` → `sumar`, `equiposDe` → `participantesDe`, y `participantes(sala)` es el `equiposConJugadores` que hoy está en `anfitrion.js` (los equipos de `equiposDesdeSala` con algún jugador, como `{ id, nombre }`). No tiene `quitarSalidos` ni `alPasarTiempo`.
  - `arrancarAnfitrion(c, repo, { …las de ahora, reloj })`, con `reloj = { ahora: () => Date.now(), cada: (ms, fn) => { const t = setInterval(fn, ms); t?.unref?.(); return () => clearInterval(t); } }` por defecto. El `unref` (solo existe en Node) evita que un bucle de prueba que no se para deje vivo el proceso de Vitest.
  - `jugadoresDesdeSala(jugadores): Array<{ uid, nombre, conectado }>` en `sala.js`: por nombre (`localeCompare('es', { numeric: true })`), con `conectado` booleano. `repartoEspera` la usa en vez de su propia lista.
  - `tests/apoyo/repo-falso.js` exporta `repoFalso`, `salaBase`, `clon`, `esperar`, `C` y `TOKEN`, tal como están hoy en `tests/anfitrion.test.js`. `enviar(...lista)` acepta un cuarto elemento opcional, la `hora`: `[uid, tipo, datos = {}, hora]` → `{ key, uid, tipo, datos, ...(hora != null && { hora }) }`.

**Cambios en `anfitrion.js`** (llamadas de la revisión previa):
- `crear()` llama a `elegido.crear(() => elegido.participantes(sala), …)`; `nuevaPartida()` a `juego().crear(() => lista, …)` con `lista = juego().participantesDe(vieja)`.
- `sumarLlegados()`: con `lista = juego().participantes(sala)`, primero `juego().quitarSalidos?.(g, lista.map((p) => p.id))` (si devuelve `true`, hay cambio) y después, para cada `p` que no `tiene` ni está en `rechazados`, `sumar(g, p)`; si no es `true`, `p.id` va a `rechazados`.
- `aplicar()` pasa `{ uid, tipo, datos: d, hora }` y el contexto `{ equipoDe, esMando: mando, ahora: reloj.ahora() }`.
- **Reloj:** al arrancar, `reloj.cada(100, pasarTiempo)`, y su función de soltar va en `soltar` (así `parar()` y `ceder()` lo cancelan). `pasarTiempo()`: si `!g || parado || reclamando || ocupado || !juego()?.alPasarTiempo`, no hace nada; si `juego().alPasarTiempo(g, reloj.ahora())` devuelve `true`, `guardar(); ajustarEstado(); cambiado();`. El `tick()` de hoy (la vuelta de `paso`) conserva su nombre. `repo.guardarPrivado` no se usa.

- [ ] **Step 1: Mover el repo falso.** `repoFalso`, `salaBase`, `clon`, `esperar`, `C` y `TOKEN` pasan a `tests/apoyo/repo-falso.js`. En `tests/anfitrion.test.js` cambian el import y, por el cambio de nombre, el test "la revancha pide los equipos al adaptador" (`equiposDe` → `participantesDe`); nada más. `npm test` sigue en verde (176 tests).
- [ ] **Step 2: Tests.**
  - En `tests/sala.test.js`:
    ```js
    test('jugadoresDesdeSala: por nombre, con su conexión', () => {
      expect(jugadoresDesdeSala({ b: { nombre: 'Zoe', conectado: false }, a: { nombre: 'Ana', conectado: true }, c: { nombre: 'Leo' } }))
        .toEqual([{ uid: 'a', nombre: 'Ana', conectado: true }, { uid: 'c', nombre: 'Leo', conectado: false }, { uid: 'b', nombre: 'Zoe', conectado: false }]);
      expect(jugadoresDesdeSala(null)).toEqual([]);
    });
    ```
    Los tests de `repartoEspera` que ya hay no cambian.
  - En `tests/anfitrion-multijuego.test.js`, con el repo falso y un reloj falso:
    ```js
    function relojFalso() {
      const r = { t: 0, fns: [], soltados: 0,
        ahora: () => r.t,
        cada: (ms, fn) => { r.ms = ms; r.fns.push(fn); return () => { r.soltados++; r.fns = r.fns.filter((f) => f !== fn); }; },
        avanzar(ms) { r.t += ms; r.fns.forEach((f) => f()); } };
      return r;
    }
    ```
    - "el reloj llama a alPasarTiempo del juego y guarda si cambia": con `juegos: { anio: { ...juegoAnio, alPasarTiempo: vi.fn((g, ahora) => (ahora >= 500 && !g.pasado ? (g.pasado = true) : false)) } }` y la partida empezada → `reloj.ms` es `100`; `avanzar(100)` no guarda nada nuevo (`repo.privados.length` igual); `avanzar(400)` → `alPasarTiempo` recibe `ahora` `500`, `repo.privados.at(-1).pasado` es `true`, se publica y `alCambiar` se llama; `avanzar(100)` otra vez no guarda.
    - "sin partida el reloj no hace nada": antes de empezar, `avanzar(1000)` → `alPasarTiempo` no se llama.
    - "parar suelta el reloj": `anfitrion.parar()` → `reloj.soltados === 1` y `reloj.fns` vacío.
    - "aplicar pasa la hora de la acción y el ahora del reloj": con `procesar = vi.fn(() => ({ ok: false }))`, `reloj.t = 777` y `repo.enviar(['u1', 'confirmar', { pos: 0 }, 1234])` → `procesar` se llama con `(expect.any(Object), { uid: 'u1', tipo: 'confirmar', datos: { pos: 0 }, hora: 1234 }, expect.objectContaining({ esMando: false, ahora: 777 }))`.
    - "quitarSalidos recibe los ids de los participantes y su cambio se guarda": con `quitarSalidos = vi.fn().mockReturnValueOnce(true).mockReturnValue(false)` en `{ ...juegoAnio, quitarSalidos }` y la partida empezada (con `salaBase`) → se llama con `(expect.any(Object), ['ea', 'eb'])` y hay un guardado más que sin él. (Que devuelva siempre `true` haría un bucle: cada guardado avisa a la sala y vuelve a pasar por `sumarLlegados`.)
    - "participantes del juego, no equipos": con `{ ...juegoAnio, participantes: () => [{ id: 'x', nombre: 'X' }], crear: vi.fn(async () => ({ error: 'x' })) }`, `empezar()` → `{ ok: false, motivo: 'x' }`, y el primer argumento de `crear` es una función que da `[{ id: 'x', nombre: 'X' }]`.
- [ ] **Step 3: Ejecutar** `npm test`. Esperado: FAIL en los nuevos.
- [ ] **Step 4: Implementar** los cambios de arriba.
- [ ] **Step 5: Ejecutar** `npm test`. Esperado: PASS, con `tests/anfitrion.test.js` entero en verde.
- [ ] **Step 6: Commit** `refactor: el anfitrión trabaja con participantes, reloj y hora para cualquier juego (#16)`.

### Task 6: El opening en el anfitrión y reglas de datos (#16)

**Files:**
- Create: `src/online/juegos/opening.js`, `tests/anfitrion-opening.test.js`
- Modify: `src/online/juegos/index.js`, `src/online/vista-sala.js` (solo `NO_EMPIEZA`), `database.rules.json`, `tests/db/reglas-db.test.js`, `.superpowers/sdd/2026-12-27-fase-2-adivina-el-opening/modelo-datos.md`

**Interfaces:**
- Consumes: el contrato de Task 5; `crearPartida`, `procesarAccion`, `aPublico`, `pasarTiempo` (Task 4); `opcionesValidas`, `anadirJugador`, `quitarJugador` (Task 3); `cargarCatalogo`, `elegirMazo`, `MIN_OPENINGS` (Task 1); `jugadoresDesdeSala` (Task 5).
- Produces: `juegoOpening` y `JUEGOS = { anio: juegoAnio, opening: juegoOpening }`.
  ```
  juegoOpening = {
    participantes: (sala) => jugadoresDesdeSala(sala.jugadores).map(({ uid, nombre }) => ({ id: uid, nombre })),
    async crear(participantes, opciones, { cargar = cargarCatalogo } = {}) {
      // sin participantes → { error: 'pocos-jugadores' }, antes y después de cargar (como el año)
      // o = opcionesValidas(opciones); mazo = elegirMazo(await cargar(), { epoca: o.epoca, cantidad: o.canciones })
      // mazo.length < MIN_OPENINGS → { error: 'sin-openings' }; si no → { g: crearPartida(lista, o, mazo) }
    },
    procesar: procesarAccion, aPublico, alPasarTiempo: pasarTiempo,
    tiene: (g, id) => g.jugadores.some((j) => j.uid === id),
    sumar: (g, { id, nombre }) => anadirJugador(g, { uid: id, nombre }) || 'no-entra',
    quitarSalidos: (g, ids) => /* quitarJugador de cada uid de g.jugadores que no está en ids; true si quita alguno */,
    terminada: (g) => g.fase === 'final',
    participantesDe: (g) => g.jugadores.map(({ uid, nombre }) => ({ id: uid, nombre })),
  }
  ```
  Expulsar ya borra el nodo del jugador (`repo.expulsar`); en la vuelta siguiente, `quitarSalidos` lo saca de `g`, y ese cambio se guarda. Quien sale con `salir` sigue en `jugadores` (desconectado) y sigue en la partida.
- Produces, en `vista-sala.js`: `NO_EMPIEZA['pocos-jugadores'] = 'Hace falta al menos un jugador en la sala.'` y `NO_EMPIEZA['sin-openings'] = 'No hay bastantes openings de esa época.'`.
- Produces, en `database.rules.json`, dentro de `acciones/$accionId/datos` (antes de `"$otro": false`):
  - `"cancion"`, `"artista"`, `"anime"`: `newData.isBoolean() || (newData.isString() && newData.val().length <= 80)`
  - `"respuesta"`: `newData.isNumber()`
  - `"parte"`: `newData.val() === 'cancion' || newData.val() === 'artista' || newData.val() === 'anime'`
  - `"valor"`: `newData.isBoolean()`
  - Se quita el comentario "Un campo nuevo de una acción (p. ej. "texto" en la fase 2)…" y se cambia por uno que diga para qué son los nuevos.
- Produces, en `modelo-datos.md`: las opciones del opening, la tabla de acciones del opening con sus `datos` y la nota de que no hay nodo de sugerencias.

- [ ] **Step 1: Tests de `anfitrion-opening.test.js`.** Repo falso de `tests/apoyo/repo-falso.js` con una sala de opening y el reloj falso de Task 5:
```js
const op = (id, anime, anio) => ({ id, anime, ingles: null, sinonimos: [], cancion: `c${id}`, artistas: ['X'], anio, secuencia: 1, audio: `https://a.animethemes.moe/${id}.ogg` });
const CATALOGO = [...Array.from({ length: 8 }, (_, i) => op(i + 1, `A${i}`, 2011 + i)), ...Array.from({ length: 8 }, (_, i) => op(i + 101, `B${i}`, 2001 + i))];
const salaOpening = (opciones = { canciones: 5, modo: 'hablada', epoca: '2010s' }, jugadores = { u1: { nombre: 'Ana', conectado: true }, u2: { nombre: 'Leo', conectado: true }, m1: { nombre: 'Mando', conectado: true } }) =>
  ({ meta: { anfitrion: 'host', mandos: { m1: true }, juego: 'opening', opciones, estado: 'espera' }, equipos: null, jugadores, publico: null });
// arrancar con { sala: salaOpening(...) } y { cargar: vi.fn(async () => CATALOGO), reloj: relojFalso() }
```
  - **Empezar con la época:** `empezar()` → `{ ok: true }`; `cargar` se llama una vez; `g().mazo.length + 1` es `5` y cada opening (`actual` y `mazo`) tiene `anio` entre 2010 y 2019 y un `anime` distinto; `g().jugadores` es `[{ uid: 'u1', nombre: 'Ana', puntos: 0 }, { uid: 'u2', nombre: 'Leo', puntos: 0 }, { uid: 'm1', nombre: 'Mando', puntos: 0 }]` ordenados por nombre (Ana, Leo, Mando); `repo.estados` es `['jugando']`; el último publicado tiene `juego: 'opening'`, `actual` con solo `id` y `audio`, y `rechazados: []`.
  - **Sin época:** con `opciones: { canciones: 15, modo: 'hablada' }` → todas las del mazo tienen `anio >= 2000`, y `g().total` es `15` si hay al menos 15 anime de 2000 en adelante (con `CATALOGO` son 16).
  - **Con un solo jugador** en la sala → `{ ok: true }`.
  - **Sin jugadores** → `{ ok: false, motivo: 'pocos-jugadores' }`, `g()` es `null` y `repo.estados` es `[]`.
  - **Época sin bastantes openings:** `cargar` da 3 openings de 2010–2019 → `{ ok: false, motivo: 'sin-openings' }`, `g()` es `null` y `repo.estados` es `[]`.
  - **Pulsador (Review Focus 1):** `repo.enviar(['u1', 'pulsar', { carta: id }, 1050], ['u2', 'pulsar', { carta: id }, 1000])` en el mismo lote, con `id = g().actual.id` → `g().fase` es `'pulsado'`; `reloj.avanzar(300)` → `g().fase` es `'respondiendo'`, `g().ronda.turno.uid` es `'u2'` y el último publicado tiene esa fase.
  - **Recarga en `respondiendo` (Review Focus 3):** `estado` guardado = una partida de opening en modo escrita, ya en `respondiendo` con `turno = { uid: 'u1', limite: 10000 }`, `rechazados: []` y `sesion: 'antes'`; `reloj.t = 0` → tras arrancar, sin `empezar`, `g().fase` es `'respondiendo'`; `reloj.t = 11500; reloj.avanzar(0)` → sigue en `'respondiendo'`; `reloj.avanzar(1)` → la respuesta es `{ uid: 'u1', texto: null, … }`, la fase ya no es `'respondiendo'` y se ha guardado y publicado.
  - **Llega uno nuevo:** `repo.cambiarSala((s) => { s.jugadores.u4 = { nombre: 'Eva', conectado: true }; })` con la partida empezada → `g().jugadores.at(-1)` es `{ uid: 'u4', nombre: 'Eva', puntos: 0 }` y aparece en el último publicado; `rechazados` sigue `[]`.
  - **Expulsar:** `repo.enviar(['m1', 'expulsar', { uid: 'u2' }])` → `repo.expulsados` es `['u2']`; después, `g().jugadores.map((j) => j.uid)` no tiene `'u2'` y el último guardado (`repo.privados.at(-1)`) tampoco.
  - **Desconectarse no saca:** `repo.cambiarSala((s) => { s.jugadores.u1.conectado = false; })` → `u1` sigue en `g().jugadores`.
  - **Acciones de la pantalla:** `accionLocal('finTiempo', { carta: g().actual.id })` → `g().fase` es `'revelada'`; `accionLocal('siguiente', { carta: id })` dos veces con el mismo `id` → `g().numero` es `2`, no `3`.
  - **Un jugador no puntúa:** con `u1` en turno, `repo.enviar(['u2', 'puntuar', { carta: id, turno: 0, cancion: true, artista: true, anime: true }])` → los puntos no cambian; desde `m1` sí (6 puntos para `u1`).
  - **Revancha:** con una partida guardada en `final` → `revancha()` → `{ ok: true }`, `g().jugadores` en el mismo orden y con 0 puntos, `g().numero` es `1`.
  - **Regresión:** `tests/anfitrion.test.js` y `tests/anfitrion-multijuego.test.js` siguen en verde.
- [ ] **Step 2: Tests de reglas** en `tests/db/reglas-db.test.js`, en un test nuevo `'datos de una acción del opening'`:
  - `assertSucceeds`: `{ carta: 9139 }`; `{ carta: 9139, cancion: 'Gurenge', artista: '', anime: 'x'.repeat(80) }`; `{ carta: 9139, turno: 0, cancion: true, artista: false, anime: true }`; `{ carta: 9139, respuesta: 0, parte: 'anime', valor: true }`.
  - `assertFails`: `{ cancion: 'x'.repeat(81) }`; `{ anime: 3 }`; `{ respuesta: '0' }`; `{ parte: 'otra' }`; `{ parte: true }`; `{ valor: 'si' }`; `{ carta: 1, texto: 'x' }`.
  - En "meta solo admite los campos y valores previstos", añadir que `opciones: { canciones: 15, modo: 'escrita', epoca: '2010s' }` se acepta.
- [ ] **Step 3: Ejecutar** `npm test` y `npm run test:db`, con el `bin` de Java delante en el `PATH` (R4). Esperado: FAIL en los nuevos.
- [ ] **Step 4: Implementar** `juegos/opening.js`, el registro en `juegos/index.js`, `NO_EMPIEZA`, las reglas y `modelo-datos.md`.
- [ ] **Step 5: Ejecutar** `npm test` y `npm run test:db`. Esperado: PASS, también las pruebas de la fase 1. Anotar en el mensaje del commit "reglas: DEPLOY PENDIENTE".
- [ ] **Step 6: Commit** `feat: el anfitrión lleva Adivina el opening; reglas para sus acciones (#16)`.

### Task 7: Crear sala de opening y sala de espera sin equipos (#16)

**Files:**
- Create: `src/ui/opening.js`, `src/online/movil/mando-opening.js`, `tests/ui-opening.test.js`
- Modify: `src/inicio.js`, `src/online/repo.js`, `src/online/pantalla/espera.js`, `src/online/movil/espera.js`, `src/online/movil/mando.js`, `tests/db/repo.test.js`, `tests/mando-movil.test.js`

**Interfaces:**
- Consumes: `crearSala`, `escucharSala` (fase 1); `montarEsperaPantalla(contenedor, c, { alEmpezar, alFallar })` y `montarEsperaMovil(contenedor, c, { alFallar, alVolverAPartida })` (fase 1, las firmas no cambian); `jugadoresDesdeSala` (Task 5); `OPCIONES_CANCIONES`, `MODOS`, `opcionesValidas` (Task 3); `EPOCAS` (Task 1); `color` (`ui/linea.js`).
- Produces:
  - `src/ui/opening.js`: `NOMBRE_PARTE = { cancion: 'Canción', artista: 'Artista', anime: 'Anime' }`, `NOMBRE_MODO = { hablada: 'Respuesta hablada', escrita: 'Respuesta escrita' }` y `textoOpciones(opciones): string` (pasa antes por `opcionesValidas`).
  - `src/online/movil/mando-opening.js`: `htmlCuerpoMandoOpening(p, sala, { enviando = false } = {}): string`. Sin `p` y en espera: "Empezar la partida" (`data-a="m-empezar"`), activo con 1 jugador o más, y si no, la nota "Hace falta al menos un jugador en la sala." Con `p`, de momento `''` (Task 10 lo rellena).
  - En `htmlPanelMando` (`mando.js`): si `sala.meta?.juego === 'opening'`, el cuerpo es `htmlCuerpoMandoOpening(p, sala, { enviando })`, sin "Pasar el turno" ni "Jugar por"; la lista de jugadores con "Expulsar" y el `<details>` no cambian.
  - En `crearSala` (`repo.js`): `opciones: { ...opciones, ...(opciones.meta != null && { meta: Number(opciones.meta) }) }`.

- [ ] **Step 1: Tests.**
  - `tests/ui-opening.test.js`:
    ```js
    test('textoOpciones', () => {
      expect(textoOpciones({ canciones: 15, modo: 'hablada', epoca: 'todas' })).toBe('15 canciones · Respuesta hablada · Todas (2000–hoy)');
      expect(textoOpciones({ canciones: 10, modo: 'escrita', epoca: '2010s' })).toBe('10 canciones · Respuesta escrita · 2010–2019');
      expect(textoOpciones({})).toBe('15 canciones · Respuesta hablada · Todas (2000–hoy)');
    });
    ```
  - `tests/mando-movil.test.js`:
    ```js
    test('panel del mando en la espera del opening: Empezar con un jugador', () => {
      const sala = { meta: { juego: 'opening', estado: 'espera', anfitrion: 'h' }, equipos: null, jugadores: { u1: { nombre: 'Ana', conectado: true } } };
      const html = htmlPanelMando(null, sala, { uid: 'u9' });
      expect(html).toContain('data-a="m-empezar"'); expect(html).not.toMatch(/data-a="m-empezar"[^>]*disabled/);
      expect(html).toContain('data-a="m-expulsar"'); expect(html).not.toContain('m-jugar-por');
      const vacia = htmlPanelMando(null, { ...sala, jugadores: {} }, { uid: 'u9' });
      expect(vacia).toMatch(/data-a="m-empezar"[^>]*disabled/); expect(vacia).toContain('Hace falta al menos un jugador en la sala.');
    });
    ```
  - `tests/db/repo.test.js`: `crearSala({ juego: 'opening', opciones: { canciones: 15, modo: 'hablada', epoca: 'todas' } })` → `meta.opciones` es exactamente `{ canciones: 15, modo: 'hablada', epoca: 'todas' }` (sin `meta`), y la sala del año sigue guardando `meta: 10`.
- [ ] **Step 2: Ejecutar** `npm test` y `npm run test:db`. Esperado: FAIL en los nuevos.
- [ ] **Step 3: Pantallas.**
  - **Crear sala** (`montarCrear`):
    - Un `md-outlined-select name="juego"` arriba: "¿De qué año es?" (`anio`, por defecto) y "Adivina el opening" (`opening`). Cada juego tiene su grupo de opciones (`.opciones-anio`, `.opciones-opening`) y solo se ve el del juego elegido.
    - Opening: "Canciones" (`OPCIONES_CANCIONES`, por defecto 15), "Respuesta" (`MODOS`, cada opción con su `supporting-text`: **Hablada** · "En persona: se responde en voz alta"; **Escrita** · "En Discord: se escribe en el móvil") y "Época" (`EPOCAS` en su orden, con su `nombre`; "Todas (2000–hoy)" elegida).
    - La nota de `cabida` y su comprobación al enviar solo corren con el juego del año. El opening no comprueba nada al crear: el test del catálogo (Task 1) ya asegura que cada época llega.
    - Al enviar: `crearSala({ juego: 'opening', opciones: opcionesValidas({ canciones, modo, epoca }) })`, o la del año como hoy.
    - El texto de entrada dice "cada uno jugará desde su móvil" con el opening y "cada equipo" con el año.
  - **Espera en la pantalla de sala** (`sala.meta.juego === 'opening'`):
    - El título de la sección es "Jugadores" y la lista sale de `jugadoresDesdeSala`, cada uno con su punto de conexión (`miembroHtml`) y su color (`color(i)`, el mismo orden con el que empieza la partida, R11).
    - Debajo, `textoOpciones(sala.meta.opciones)`.
    - "Empezar" se activa con 1 jugador o más; sin nadie, "Hace falta al menos un jugador en la sala."; mientras carga, "Preparando los openings…".
    - El texto del QR del mando dice "empezar, puntuar las respuestas y pasar de canción" en vez de lo del año.
    - El código, el QR y el enlace no cambian.
  - **Espera en el móvil** (opening): sin la lista de equipos ni el formulario de crear equipo (`hidden`). El título es "Estás dentro", la nota "Espera a que empiece la partida." y se ve "Eres {nombre}, en la sala {código}". El panel del mando sale como hoy. "La sala está llena" sigue igual con `MAX_JUGADORES`.
- [ ] **Step 4: Ejecutar** `npm test` y `npm run test:db`. Esperado: PASS.
- [ ] **Step 5: Verificación manual.** Con `npm run dev -- --host`:
  - Crear una sala de opening en modo escrita con 10 canciones y la época "2010–2019".
  - Entra un móvil: no se le pide equipo, la pantalla lo lista con su punto y "Empezar" ya está activo; debajo pone "10 canciones · Respuesta escrita · 2010–2019".
  - Entra un segundo móvil y aparece en la lista. Con el QR del mando, el panel del móvil tiene "Empezar la partida" activo y "Expulsar".
  - No se pulsa "Empezar": la partida se comprueba en Task 8 y Task 9.
  - Crear después una sala del año: sigue igual que en la fase 1, con su nota de equipos.
- [ ] **Step 6: Commit** `feat: crear sala de opening y espera sin equipos (#16)`.

### Task 8: Pantalla de sala del opening (#16)

**Files:**
- Create: `src/online/pantalla/opening.js`, `src/online/pantalla/final.js`
- Modify: `src/online/vista-sala.js` (`pintarPantalla` y `abrir`), `src/online/pantalla/partida.js` (usa `final.js`), `src/ui/opening.js`, `tests/ui-opening.test.js`, `src/main.js` (los `md-*` nuevos, como `@material/web/chips/filter-chip.js` y `@material/web/chips/chip-set.js`)

**Interfaces:**
- Consumes: `arrancarAnfitrion` (`g()`, `accionLocal(tipo, datos)`, `revancha`, `volverAEspera`); `crearReproductor`, `htmlDisco`, `pintarDisco`; `datosDelBoton`, `recienPintado`; `esc`, `crearAviso`, `enfocar`; `color`; `FRAGMENTO_MS`, `TIEMPO_HABLADA_MS`, `PARTES`, `PUNTOS`, `ranking` (Task 3); `NOMBRE_PARTE` (Task 7).
- Produces:
  - `montarOpeningPantalla(contenedor, anfitrion, { codigo }): { pintar(g), avisar(texto), desmontar() }`, la misma forma que `montarPartidaPantalla`.
  - En `vista-sala.js`: `abrir()` guarda `meta.juego` y `mostrarPartida` monta `montarOpeningPantalla` si es `'opening'`, o `montarPartidaPantalla` si no. "Usar esta pestaña" vuelve a `pintarPantalla()` con el mismo juego.
  - `src/online/pantalla/final.js`: `htmlBotonesFinal(ocupado, { cargando = 'Cargando canciones…' } = {}): string` (los botones `data-a="revancha"` y `data-a="espera"`, como hoy) y `crearDespues({ alOcupado, avisar }): (que, hacer, fallo) => Promise<void>` (lo que hoy hace `despues` en `pantalla/partida.js`: marca ocupado, espera, avisa con `fallo[motivo] ?? fallo.otro` salvo `'parada'`/`'otra-pestana'`, avisa `fallo.error` si lanza, y desmarca). `pantalla/partida.js` pasa a usarlos, sin cambiar lo que pinta.
  - En `src/ui/opening.js`: `textoResultado(respuesta, nombre): string` y `htmlSolucion(opening): string` (anime, canción, artistas, `OP{secuencia}` y año, todo con `esc`).

- [ ] **Step 1: Tests** en `tests/ui-opening.test.js`:
```js
test('textoResultado', () => {
  expect(textoResultado({ marcas: { cancion: true, artista: false, anime: true }, puntos: 5 }, 'Ana')).toBe('Ana: canción ✓, anime ✓ (+5)');
  expect(textoResultado({ marcas: { cancion: null, artista: false, anime: null }, puntos: 0 }, 'Leo')).toBe('Leo: no ha acertado nada');
});
test('htmlSolucion escapa y dice OP y año', () => {
  const h = htmlSolucion({ anime: 'A<b>', cancion: 'C', artistas: ['X', 'Y'], secuencia: 2, anio: 2019 });
  expect(h).toContain('A&lt;b&gt;'); expect(h).toContain('X, Y'); expect(h).toContain('OP2'); expect(h).toContain('2019');
});
```
  Y en `tests/vista-anio.test.js` (o el que ya cubre `htmlPartida`), que la pantalla final del año sigue teniendo `data-a="revancha"` y `data-a="espera"` tras usar `htmlBotonesFinal`.
- [ ] **Step 2: Ejecutar** `npm test`. Esperado: FAIL en los nuevos.
- [ ] **Step 3: Implementar las vistas por fase.** Arriba siempre: "Canción N de T" y el marcador compacto (`ranking`, cada jugador con `color(i)`, su índice en `g.jugadores`, R11).
  - **`sonando`:**
    - el disco (`htmlDisco`) o un ecualizador animado;
    - "¡Pulsa en tu móvil!";
    - tres chips "Canción · Artista · Anime", marcados cuando ya no están en `pendientes`, sin mostrar el texto;
    - los jugadores en `bloqueados`, atenuados.
  - **`pulsado`:** "¡Han pulsado!".
  - **`respondiendo`:**
    - "Responde: {nombre}" en grande y una cuenta atrás: 10 s desde que se pinta la fase en hablada; en escrita, `turno.limite - Date.now()` (la pantalla es el anfitrión, su reloj vale). La cuenta se actualiza en su propio elemento cada 250 ms, sin repintar la vista.
    - En **hablada**:
      - botón "Ver respuesta" (`verRespuesta`), que muestra `htmlSolucion(g.actual)`;
      - un chip conmutador ✓ por cada parte pendiente, con su nombre y puntos ("Anime +3"). Las marcas son estado local de la vista y se borran cuando cambia `fase|numero|respuestas.length`;
      - botón "Confirmar" con `data-turno="${g.ronda.respuestas.length}"` y `data-marcas` con las partes marcadas al pintarlo (`'cancion,anime'`), que envía `puntuar { carta, turno, cancion, artista, anime }` con esos valores.
    - En **escrita**: "{nombre} está escribiendo…".
    - Siempre: "Saltar canción" (`revelar`).
  - **Tras cada respuesta:** si `respuestas.length` ha crecido desde el último pintado, `avisar(textoResultado(…))`.
  - **`revelada`:**
    - `htmlSolucion(g.actual)`;
    - la lista de respuestas de la ronda con sus marcas y puntos;
    - "Siguiente" (`siguiente`).
  - **`final`:** ranking con puestos y `htmlBotonesFinal(ocupado, { cargando: 'Preparando los openings…' })`, con `crearDespues` y `NO_REVANCHA = { 'sin-openings': 'No hay bastantes openings de esa época.', 'pocos-jugadores': 'Hace falta al menos un jugador en la sala.', otro: 'No se ha podido empezar la revancha.' }`.
  - **Botones:** cada uno que cambia la partida (`verRespuesta`, `puntuar`, `revelar`, `siguiente`, `corregir`) lleva `data-carta="${g.actual.id}"` (y `data-turno` el de puntuar), y sus datos se leen con `datosDelBoton` y `data-marcas`, no de `g`. La clave de `recienPintado` es `fase|numero|respuestas.length`: un toque antes de `MIRAR_MS` desde que cambió no hace nada (R14). El foco se devuelve al mismo control tras repintar, como en `pantalla/partida.js`.
  - **Audio** (con `crearReproductor`):
    - cuando cambia `g.actual.id`, `musica.poner(g.actual.audio)`; después, `musica.sonar()` si `g.reproduciendo.pausado === false` y `musica.audio.pause()` si no;
    - si el navegador lo bloquea, la capa "Toca para activar el sonido" de `crearReproductor`;
    - en `timeupdate` con `audio.currentTime * 1000 >= FRAGMENTO_MS`, o en `ended`, con la fase en `sonando` → `accionLocal('finTiempo', { carta: g.actual.id })`, una sola vez por `id`;
    - en el evento `error` del `<audio>`: lo mismo, y el aviso "No se pudo cargar el audio de este opening. Si pasa con todos, prueba la pantalla en Chrome, Edge o Firefox.";
    - un segundo `<audio preload="auto">` con `g.mazo[0]?.audio`, para que la siguiente empiece sin espera;
    - al desmontar, `musica.parar()` y pausar el segundo.
- [ ] **Step 4: Ejecutar** `npm test`. Esperado: PASS.
- [ ] **Step 5: Verificación manual.** Sala de opening en modo hablada, época "2010–2019", con un móvil dentro (aún sin vista propia: el móvil se queda en la espera hasta Task 9). Empezar:
  - Suena el opening (sale de `a.animethemes.moe`) y se ve "Canción 1 de 15".
  - Desde la consola del móvil: `const r = await import('/hits-teams/src/online/repo.js'); r.enviarAccion('ABCD', 'pulsar', { carta: <id> })`, con el código de la sala y el `id` que se ve en `publico`. La música se pausa y aparece "Responde: X".
  - "Ver respuesta", marcar Anime y "Confirmar" deja +3, sale el aviso "X: anime ✓ (+3)" y la música sigue.
  - A los 30 s de música se revela sola, con el año entre 2010 y 2019.
  - Un doble clic en "Siguiente" pasa una sola canción.
  - "Revancha" desde la pantalla final empieza otra partida.
- [ ] **Step 6: Commit** `feat: pantalla de sala de Adivina el opening (#16)`.

### Task 9: Móvil: pulsador y estado de la ronda (#16)

**Files:**
- Create: `src/online/movil/opening.js`, `src/online/movil/opening-estado.js`, `tests/opening-movil.test.js`
- Modify: `src/online/sala.js` (`vistaJugador`), `src/online/vista-sala.js` (`seguirMovil`), `tests/sala.test.js`

**Interfaces:**
- Consumes: `escucharSala`, `enviarAccion` (fase 1); `crearCandado` (`jugada.js`); `htmlPanelMando`, `accionesMando` (Task 7); `esc`, `crearAviso`, `enfocar`; `htmlSolucion` (Task 8).
- Produces:
  - `vistaJugador(sala, uid, …)`: primero, `if (sala.meta?.juego === 'opening') return (sala.meta.estado ?? 'espera') === 'espera' ? 'espera' : 'partida';`. Lo demás no cambia.
  - En `seguirMovil` (`vista-sala.js`): en modo `'partida'`, `montarOpeningMovil` si `sala.meta.juego === 'opening'`, y si no, `montarPartidaMovil` como hoy.
  - `queHagoOpening(p, uid): { vista, yo, quien }` (puro, en `opening-estado.js`):
    - `vista`, decidida en este orden: `'cargando'` (sin `p`) → `'final'` → `'revelada'` → `'fuera'` (no estoy en `p.jugadores`) → en `sonando`/`pulsado`: `'bloqueado'` (estoy en `bloqueados`), `'pulsado-ya'` (estoy en `ventana.pulsaciones`) o `'pulsar'` → en `respondiendo`: `'mi-turno'` o `'turno-de-otro'`;
    - `yo`: mi entrada de `p.ranking` (`{ uid, nombre, puntos, puesto }`) o `null`;
    - `quien`: el nombre de quien tiene el turno, o `null`.
  - `htmlOpeningMovil(p, q, { enviando = false } = {}): string` (puro, en `opening-estado.js`).
  - `montarOpeningMovil(contenedor, c, uid, { alFallar } = {}): () => void`. Task 11 añade aquí la respuesta escrita.

- [ ] **Step 1: Tests.**
  - `tests/sala.test.js`:
    ```js
    test('vistaJugador en el opening: sin equipo, a la partida en cuanto empieza', () => {
      const s = (estado) => ({ meta: { juego: 'opening', estado, anfitrion: 'h' }, equipos: null, jugadores: { yo: { nombre: 'Ana' } }, publico: null });
      expect(vistaJugador(s('espera'), 'yo')).toBe('espera'); expect(vistaJugador(s(undefined), 'yo')).toBe('espera');
      expect(vistaJugador(s('jugando'), 'yo')).toBe('partida'); expect(vistaJugador(s('final'), 'yo')).toBe('partida');
    });
    ```
  - `tests/opening-movil.test.js`:
    ```js
    const p = ({ fase, ventana = null, bloqueados = [], turno = null, solucionVisible = false, actual = { id: 1, audio: 'a' } }) => ({
      juego: 'opening', modo: 'hablada', numero: 1, total: 5, fase, actual,
      jugadores: [{ uid: 'u1', nombre: 'Ana', puntos: 0 }, { uid: 'u2', nombre: 'Leo', puntos: 0 }],
      ranking: [{ uid: 'u1', nombre: 'Ana', puntos: 0, puesto: 1 }, { uid: 'u2', nombre: 'Leo', puntos: 0, puesto: 1 }],
      ronda: { pendientes: ['cancion', 'artista', 'anime'], bloqueados, ventana, turno, respuestas: [], solucionVisible },
    });
    test('queHagoOpening', () => {
      expect(queHagoOpening(null, 'u1').vista).toBe('cargando');
      expect(queHagoOpening(p({ fase: 'sonando' }), 'u9').vista).toBe('fuera');
      expect(queHagoOpening(p({ fase: 'sonando' }), 'u1')).toEqual({ vista: 'pulsar', yo: { uid: 'u1', nombre: 'Ana', puntos: 0, puesto: 1 }, quien: null });
      expect(queHagoOpening(p({ fase: 'pulsado', ventana: { hasta: 1, pulsaciones: [{ uid: 'u1', hora: 1 }] } }), 'u1').vista).toBe('pulsado-ya');
      expect(queHagoOpening(p({ fase: 'pulsado', ventana: { hasta: 1, pulsaciones: [{ uid: 'u2', hora: 1 }] } }), 'u1').vista).toBe('pulsar');
      expect(queHagoOpening(p({ fase: 'sonando', bloqueados: ['u1'] }), 'u1').vista).toBe('bloqueado');
      expect(queHagoOpening(p({ fase: 'respondiendo', turno: { uid: 'u1', limite: null } }), 'u1').vista).toBe('mi-turno');
      expect(queHagoOpening(p({ fase: 'respondiendo', turno: { uid: 'u2', limite: null } }), 'u1')).toMatchObject({ vista: 'turno-de-otro', quien: 'Leo' });
      expect(queHagoOpening(p({ fase: 'revelada' }), 'u1').vista).toBe('revelada');
      expect(queHagoOpening(p({ fase: 'final' }), 'u9').vista).toBe('final');
    });
    test('el móvil no enseña la solución antes de revelada, aunque esté en los datos', () => {
      const visto = p({ fase: 'respondiendo', turno: { uid: 'u2', limite: null }, solucionVisible: true, actual: { id: 1, anime: 'Kimetsu no Yaiba', cancion: 'Gurenge', artistas: ['LiSA'], secuencia: 1, anio: 2019, audio: 'a' } });
      const html = htmlOpeningMovil(visto, queHagoOpening(visto, 'u1'));
      expect(html).not.toContain('Gurenge'); expect(html).not.toContain('Kimetsu'); expect(html).toContain('Leo está respondiendo');
      const revelada = { ...visto, fase: 'revelada' };
      expect(htmlOpeningMovil(revelada, queHagoOpening(revelada, 'u1'))).toContain('Gurenge');
    });
    test('el pulsador lleva la carta y se desactiva enviando', () => {
      const s = p({ fase: 'sonando' });
      expect(htmlOpeningMovil(s, queHagoOpening(s, 'u1'))).toMatch(/data-a="pulsar"(?![^>]*disabled)/);
      expect(htmlOpeningMovil(s, queHagoOpening(s, 'u1'), { enviando: true })).toMatch(/data-a="pulsar"[^>]*disabled/);
    });
    ```
- [ ] **Step 2: Ejecutar** `npm test`. Esperado: FAIL en los nuevos.
- [ ] **Step 3: Implementar.**
  - **`pulsar`:** un botón redondo (`data-a="pulsar"`) de al menos el 50 % del alto de la pantalla, con el texto "¡Pulsar!". Al tocarlo se envía `pulsar { carta: p.actual.id }`, se llama a `navigator.vibrate?.(50)` y el candado (`crearCandado`) lo desactiva hasta el siguiente `publico`; si no llega en `ESPERA_MS`, se abre y avisa como en `movil/partida.js`.
  - **`pulsado-ya`:** el botón desactivado con "¡Pulsado! A ver quién ha sido el primero…".
  - **`bloqueado`:** el botón desactivado con "Ya has respondido en esta canción".
  - **`mi-turno`:** en hablada, "¡Te toca! Responde en voz alta" con una cuenta atrás local de 10 s; en escrita, de momento lo mismo con "Escribe tu respuesta" (Task 11 pone el formulario).
  - **`turno-de-otro`:** "{quien} está respondiendo".
  - **`revelada`:** `htmlSolucion(p.actual)`, lo que he ganado en esta canción (mi respuesta de `p.ronda.respuestas`, o "+0") y mis puntos.
  - **`final`:** mi puesto y el ranking.
  - **`fuera`:** "Entrarás en la partida en cuanto la pantalla te sume." (el anfitrión lo añade con 0 puntos, Task 6).
  - **Siempre:** mis puntos y "Canción N de T".
  - **Mando:** si `esMando(sala.meta, uid)`, debajo va `htmlPanelMando(p, sala, { uid, abierto, enviando })`, con las acciones de `accionesMando(c, enviar)` (el mismo candado) y `m-expulsar` sin candado, como en `movil/partida.js`.
  - Se repinta con `innerHTML` solo si cambia `publico`, el mando o la lista de jugadores (con mando), como `montarPartidaMovil`.
- [ ] **Step 4: Ejecutar** `npm test`. Esperado: PASS.
- [ ] **Step 5: Verificación manual.**
  - Partida completa de 5 canciones en modo hablada, con dos móviles y la pantalla en el portátil, compartiendo la pestaña con audio en Discord.
  - Al empezar, los dos móviles pasan solos al pulsador.
  - Los dos móviles pulsan casi a la vez: solo uno responde y el otro ve "X está respondiendo".
  - Quien falla ve "Ya has respondido en esta canción" y el otro puede rebotar.
  - Un tercer móvil entra en la canción 3 y aparece con 0 puntos en la pantalla y en su móvil.
  - Al revelar, cada móvil ve la solución con el año (entre los de la época elegida).
- [ ] **Step 6: Commit** `feat: pulsador en el móvil para Adivina el opening (closes #16)`.

### Task 10: Modo hablada desde el mando (#17)

**Files:**
- Modify: `src/online/movil/mando-opening.js`, `src/online/movil/mando.js`, `src/online/movil/opening.js`, `tests/mando-movil.test.js`

**Interfaces:**
- Consumes: `htmlPanelMando`, `accionesMando(c, enviar)` (fase 1 y Task 7); `htmlSolucion`, `NOMBRE_PARTE` (Tasks 7–8); `PARTES`, `PUNTOS` (Task 3).
- Produces:
  - `htmlCuerpoMandoOpening(p, sala, { enviando = false, marcas = [] } = {})`, ya con la partida:
    - en `respondiendo` con modo hablada: "Ver respuesta" (`data-a="m-ver"`), y si `p.ronda.solucionVisible`, `htmlSolucion(p.actual)`; un botón conmutador por cada parte pendiente (`data-a="m-marca" data-v="{parte}"`, `aria-pressed` según `marcas`, con su texto "Anime +3"); "Confirmar" (`data-a="m-puntuar" data-marcas="{marcas.join(',')}"`);
    - en `revelada`: "Siguiente" (`data-a="m-siguiente-op"`);
    - siempre, salvo en `final`: "Saltar canción" (`data-a="m-saltar"`);
    - en `final`: la nota de la fase 1, "La revancha o la vuelta a la sala de espera se eligen en la pantalla.";
    - todos los que envían, `disabled` con `enviando`.
  - `htmlPanelMando(p, sala, { …, marcas })` pasa `marcas` a `htmlCuerpoMandoOpening`.
  - `marcasDe(texto): { cancion, artista, anime }`, exportada de `mando-opening.js`: `'cancion,anime'` → `{ cancion: true, artista: false, anime: true }`; `''` → todo `false`.
  - En `accionesMando(c, enviar)`, las claves del opening:
    - `'m-ver': (_, p) => enviar('verRespuesta', { carta: p.actual.id })`
    - `'m-puntuar': (d, p) => enviar('puntuar', { carta: p.actual.id, turno: p.ronda.respuestas.length, ...marcasDe(d.marcas) })`
    - `'m-saltar': (_, p) => enviar('revelar', { carta: p.actual.id })`
    - `'m-siguiente-op': (_, p) => enviar('siguiente', { carta: p.actual.id })`
  - En `montarOpeningMovil`: las marcas son estado local (`'m-marca'` las conmuta y repinta, sin enviar nada) y se borran cuando cambia `fase|numero|respuestas.length`.

- [ ] **Step 1: Tests** en `tests/mando-movil.test.js`:
```js
test('marcasDe', () => {
  expect(marcasDe('cancion,anime')).toEqual({ cancion: true, artista: false, anime: true });
  expect(marcasDe('')).toEqual({ cancion: false, artista: false, anime: false });
});
test('acciones del mando del opening con la carta y el turno que se ven', async () => {
  const enviar = vi.fn(async () => {});
  const a = accionesMando('ABCD', enviar);
  const p = { actual: { id: 7 }, ronda: { respuestas: [{}] } };
  await a['m-puntuar']({ marcas: 'anime' }, p);
  expect(enviar).toHaveBeenLastCalledWith('puntuar', { carta: 7, turno: 1, cancion: false, artista: false, anime: true });
  await a['m-ver']({}, p); expect(enviar).toHaveBeenLastCalledWith('verRespuesta', { carta: 7 });
  await a['m-saltar']({}, p); expect(enviar).toHaveBeenLastCalledWith('revelar', { carta: 7 });
  await a['m-siguiente-op']({}, p); expect(enviar).toHaveBeenLastCalledWith('siguiente', { carta: 7 });
});
test('cuerpo del mando del opening en hablada', () => {
  const sala = { meta: { juego: 'opening', estado: 'jugando', anfitrion: 'h' }, jugadores: {} };
  const p = { fase: 'respondiendo', modo: 'hablada', actual: { id: 7 }, ronda: { pendientes: ['cancion', 'anime'], respuestas: [], solucionVisible: false, turno: { uid: 'u1', limite: null } } };
  const html = htmlCuerpoMandoOpening(p, sala, { marcas: ['anime'] });
  expect(html).toContain('data-a="m-ver"'); expect(html).toContain('data-marcas="anime"');
  expect(html).toContain('Anime +3'); expect(html).toContain('Canción +2'); expect(html).not.toContain('Artista +1');
  expect(html).toContain('data-a="m-saltar"');
  expect(htmlCuerpoMandoOpening({ ...p, fase: 'revelada' }, sala)).toContain('data-a="m-siguiente-op"');
  expect(htmlCuerpoMandoOpening({ ...p, fase: 'final' }, sala)).not.toContain('m-saltar');
});
```
- [ ] **Step 2: Ejecutar** `npm test`. Esperado: FAIL en los nuevos.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Ejecutar** `npm test`. Esperado: PASS.
- [ ] **Step 5: Verificación manual.** Llevar una partida entera en modo hablada desde el mando, sin tocar el portátil: empezar, ver la respuesta, puntuar por partes, un acierto parcial con rebote de otro jugador, saltar una canción y llegar a la pantalla final. Tocar "Confirmar" en el mando y en la pantalla a la vez puntúa una sola vez.
- [ ] **Step 6: Commit** `feat: modo de respuesta hablada desde el mando (closes #17)`.

### Task 11: Modo escrita con autocompletado y corrección manual (#18)

**Files:**
- Modify: `src/online/movil/opening.js`, `src/online/movil/opening-estado.js`, `src/online/movil/mando-opening.js`, `src/online/movil/mando.js`, `src/online/pantalla/opening.js`, `tests/opening-movil.test.js`, `tests/mando-movil.test.js`

**Interfaces:**
- Consumes: `cargarCatalogo`, `sugerenciasDe` (Task 1); `sugerir` (Task 2); `TIEMPO_ESCRITA_MS`, `MAX_RESPUESTA`, `PARTES` (Task 3); `enviarConEnter`, `enfocar` (`ui/html.js`).
- Produces:
  - `parteDeOtro(ronda, indice, parte): boolean` en `opening-estado.js`: si otra respuesta de la ronda (no la `indice`) tiene esa parte a `true`.
  - `datosRespuesta(p, campos): { carta, cancion, artista, anime }` en `opening-estado.js`: los textos recortados a `MAX_RESPUESTA`, con `''` en las partes que ya no están en `pendientes`.
  - `'m-corregir': (d, p) => enviar('corregir', { carta: p.actual.id, respuesta: Number(d.respuesta), parte: d.parte, valor: d.valor === '1' })` en `accionesMando`.

- [ ] **Step 1: Tests.**
```js
// tests/opening-movil.test.js
test('parteDeOtro', () => {
  const ronda = { respuestas: [{ marcas: { cancion: true, artista: false, anime: null } }, { marcas: { cancion: null, artista: false, anime: true } }] };
  expect(parteDeOtro(ronda, 1, 'cancion')).toBe(true); expect(parteDeOtro(ronda, 0, 'cancion')).toBe(false);
  expect(parteDeOtro(ronda, 0, 'anime')).toBe(true); expect(parteDeOtro(ronda, 0, 'artista')).toBe(false);
});
test('datosRespuesta', () => {
  const p = { actual: { id: 7 }, ronda: { pendientes: ['cancion', 'anime'] } };
  expect(datosRespuesta(p, { cancion: ' Gurenge ', artista: 'LiSA', anime: 'x'.repeat(100) }))
    .toEqual({ carta: 7, cancion: ' Gurenge ', artista: '', anime: 'x'.repeat(80) });
});
// tests/mando-movil.test.js
test('m-corregir lleva la respuesta, la parte y el valor del botón', async () => {
  const enviar = vi.fn(async () => {});
  await accionesMando('ABCD', enviar)['m-corregir']({ respuesta: '1', parte: 'anime', valor: '1' }, { actual: { id: 7 } });
  expect(enviar).toHaveBeenLastCalledWith('corregir', { carta: 7, respuesta: 1, parte: 'anime', valor: true });
});
```
- [ ] **Step 2: Ejecutar** `npm test`. Esperado: FAIL en los nuevos.
- [ ] **Step 3: Móvil del jugador en turno, modo escrita.**
  - **Formulario:** tres `md-outlined-text-field` con `maxlength="80"`, "Canción", "Artista" y "Anime". Las partes que ya no están en `pendientes` salen desactivadas con "✓ ya acertada".
  - **Sin perder lo escrito (F32):** la vista tiene tres hijos fijos: el estado (que se repinta con `innerHTML` como en Task 9), el formulario y el sitio del panel del mando. El formulario se crea una vez por turno (clave `numero|respuestas.length|turno.uid`) y, mientras dura el turno, un `publico` nuevo solo cambia en su sitio lo desactivado y las sugerencias, sin tocar el texto.
  - **Sugerencias:**
    - al montar, `sugerenciasDe(await cargarCatalogo())`, una vez (el catálogo es fijo, no cambia durante la sala);
    - bajo cada campo, hasta 6 botones con `sugerir(texto, sugerencias[categoria])` (`canciones`, `artistas` o `animes`), que rellenan el campo al tocarlos;
    - si el catálogo no carga, el formulario sigue sin sugerencias.
  - **Tiempo:** cuenta atrás local de 20 s desde que aparece el formulario.
  - **Envío:** "Enviar" o Enter (`enviarConEnter`) manda `responder` con `datosRespuesta(p, campos)` una sola vez (candado).
  - **Foco:** el primer campo libre recibe el foco con `enfocar` al crear el formulario.
- [ ] **Step 4: Corrección manual.**
  - En la pantalla de sala (`revelada`, y en `sonando` o `respondiendo` para las respuestas ya dadas de la ronda), cada respuesta muestra el texto escrito y sus tres marcas.
  - Tocar una marca envía `corregir { carta, respuesta: i, parte, valor: !valor }` con `accionLocal`, con los valores en el botón (`data-carta`, `data-respuesta`, `data-parte`, `data-valor`) y `recienPintado`.
  - Lo mismo en el panel del mando (`data-a="m-corregir"`), en `htmlCuerpoMandoOpening`.
  - Una marca a ✗ cuya parte ya tiene otro (`parteDeOtro`) sale desactivada con el texto "Esa parte ya la acertó otro jugador", en la pantalla y en el mando: así no se envía algo que el anfitrión rechazaría sin decir nada. El anfitrión lo sigue rechazando por si acaso.
  - Una marca `null` (la parte no se jugaba) no se puede tocar.
  - También vale en modo hablada para deshacer un ✓ equivocado.
- [ ] **Step 5: Ejecutar** `npm test`. Esperado: PASS.
- [ ] **Step 6: Verificación manual en modo escrita.**
  - Dos móviles. Escribir "kimetsu no yaba" acierta el anime (si sale Kimetsu; si no, una falta en el anime que suene).
  - Una sugerencia tocada rellena el campo, y lo escrito sigue ahí cuando el otro jugador pulsa o llega un `publico` nuevo.
  - Dejar pasar los 20 s cuenta como fallo y el pulsador se reabre para el otro.
  - Corregir desde el mando un ✗ a ✓ suma los puntos en el marcador; una parte que ya tiene otro sale desactivada.
  - Partida completa de 5 canciones.
- [ ] **Step 7: Commit** `feat: respuesta escrita con autocompletado y corrección (closes #18)`.

---

## Fuera de esta fase

- Listas de YouTube (#19–#23): las cubre el plan de la fase 3.
- Regenerar el catálogo cuando salgan anime nuevos: se vuelve a ejecutar `node herramientas/generar-openings.js` (con la caché, solo pide lo nuevo) y se hace commit del JSON.
- Comprobar el audio desde el generador: `a.animethemes.moe` da 403 fuera del navegador. Un audio roto se ve en la partida (aviso y se revela).
- Revancha sin repetir los openings de la partida anterior.
- Elegir los openings por temporada o por género. Hoy se filtran por época, con los más populares de cada año en AniList.
- Sonido en cada móvil: `g.reproduciendo` se publica, pero solo lo usa la pantalla.
- Protección contra trampas: `actual.audio` y `actual.id` permiten deducir la respuesta, y se acepta.
- Avisar en el mando o en la pantalla cuando el anfitrión rechaza una acción: no hay canal de vuelta; se evita pintando desactivado lo que se rechazaría.
