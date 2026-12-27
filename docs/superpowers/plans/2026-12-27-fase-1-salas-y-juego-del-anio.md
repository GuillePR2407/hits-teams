# Fase 1: salas online + juego del año — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pasar "¿De qué año es?" a Vite + Material 3, mantener "Jugar aquí" en un dispositivo, y añadir salas online con Firebase donde la pantalla de sala pone la música y los móviles juegan (equipos o en solitario), con mando de anfitrión en el móvil.

**Architecture:** Web estática (Vite, JS sin framework, mismo patrón que hoy: `innerHTML` + delegación con `data-a`) publicada en GitHub Pages. La pantalla de sala es la autoridad: lee `acciones` de Firebase Realtime Database, aplica `reglas.js` mediante una capa pura (`partida-anio.js`) y publica el estado. Toda la lógica de decisión es pura y se prueba con Vitest; la capa de Firebase es fina y se prueba con el emulador (reglas) y a mano (flujos).

**Tech Stack:** Vite, Vitest, Firebase JS SDK modular (Realtime Database + Anonymous Auth), `@material/web`, `@material/material-color-utilities`, `qrcode`, `@firebase/rules-unit-testing` + `firebase-tools` (emulador, requiere Java 11+), GitHub Actions (`actions/deploy-pages`).

**Spec:** `docs/superpowers/specs/2026-12-27-salas-online-design.md`

## Global Constraints

- Alojamiento: GitHub Pages en `https://guillepr2407.github.io/hits-teams/` → `base: '/hits-teams/'` en Vite.
- Firebase plan Spark: sin Cloud Functions. Toda la lógica corre en el navegador.
- Interfaz en español. Nombres de equipo y jugador: máximo 24 caracteres (como hoy).
- Reglas del juego del año = las de `reglas.js` actual (MAX_FICHAS 5, FICHAS_INICIALES 2, PRECIO_CARTA 3, `cartasNecesarias = equipos * meta + 10`, años repetidos valen a cualquier lado).
- La música suena solo en la pantalla de sala.
- Código de sala: 4 letras; enlace `…/#/sala/ABCD`.
- Salas caducan a las 24 h.
- Color base Material 3: `#20307a`; tema claro/oscuro según el sistema.
- Los móviles no muestran año/título/artista antes de revelar (no hace falta ocultarlo en los datos).
- Sin cuentas: identidad con Firebase Anonymous Auth, persistente en el navegador.
- Cada commit cita su issue (`(#n)`); el último commit de cada tarea usa `closes #n`.

## Review Focus

1. **Dos móviles del mismo equipo confirman a la vez**: gana el primero, el segundo se ignora sin romper nada → test en Task 9 (`anfitrion.test.js`).
2. **La pantalla de sala se recarga a mitad de retos**: recupera la misma fase, retos y fichas → test de ida y vuelta `serializar`/`deserializar` con arrays vacíos en Task 6, y test de recuperación en Task 9.
3. **Abrir un enlace de sala inexistente o caducada**: mensaje claro en vez de pantalla en blanco → `estadoDeSala` en Task 6 y su uso en Task 7.
4. **La partida empieza desde el mando y el navegador de la pantalla bloquea el audio (autoplay)**: la pantalla muestra "Toca para activar el sonido" → test de `intentarReproducir` en Task 3.
5. **Nombres vacíos, repetidos o larguísimos al crear equipo o unirse** → test de `normalizarNombre` y `nombreLibre` en Task 6.

---

## Estructura de archivos

```
index.html                         (raíz Vite; carga src/main.js)
vite.config.js  package.json  .gitignore
.github/workflows/desplegar.yml
firebase.json  .firebaserc  database.rules.json
herramientas/generar-canciones.js  (escribe src/juego-anio/canciones.js)
src/
  main.js              arranque: tema + router
  router.js            parseRuta(hash) y navegación
  inicio.js            pantalla de inicio (Crear sala / Unirse / Jugar aquí)
  tema/tema.js         tokens M3 desde un color, claro/oscuro
  tema/base.css        tipografía, layouts .pantalla-sala / .pantalla-movil
  ui/html.js           esc, url, aviso
  ui/linea.js          htmlCarta, htmlLinea, nombreHueco, htmlFichas, htmlMarcador
  ui/audio.js          intentarReproducir
  juego-anio/reglas.js     reglas (antes ./reglas.js)
  juego-anio/canciones.js  catálogo (antes ./canciones.js)
  juego-anio/musica.js     cargarCanciones (iTunes, JSONP)
  local/aqui.js        "Jugar aquí" (antes app.js)
  online/config.js     configuración pública de Firebase
  online/firebase.js   init + usuario anónimo
  online/sala.js       lógica pura de salas
  online/partida-anio.js   lógica pura del anfitrión para el juego del año
  online/repo.js       todo el acceso a Firebase
  online/anfitrion.js  bucle del anfitrión
  online/pantalla/espera.js  online/pantalla/partida.js
  online/movil/unirse.js  online/movil/espera.js  online/movil/partida.js  online/movil/mando.js
tests/  (Vitest; tests/db/ para reglas con emulador)
```

Se borran: `app.js`, `reglas.js`, `canciones.js`, `estilo.css` de la raíz (se mueven a `src/`), `herramientas/probar-reglas.js` (pasa a `tests/reglas.test.js`).

## Modelo de datos (fija nombres para todas las tareas)

```
salas/{codigo}/
  meta:       { anfitrion: uid, mandos: { [uid]: true }, juego: 'anio', opciones: { meta, musica, epoca }, creada: number(ms), estado: 'espera'|'jugando'|'final' }
  equipos/{equipoId}: { nombre }
  jugadores/{uid}: { nombre, equipo: equipoId|null, conectado: boolean, token?: string }
  publico:    string  (JSON de aPublico(g); string para que Firebase no altere arrays vacíos)
  acciones/{pushId}: { uid, tipo, datos, hora: serverTimestamp }
privado/{codigo}: { estado: string (JSON de g), tokenMando: string }
anfitriones/{uid}/{codigo}: creada(ms)
```

Tipos de acción (`tipo`): jugador → `confirmar {pos}`, `retar {pos}`, `saltar`, `comprar`. Solo mando → `empezar`, `revelar`, `siguiente {acierto: boolean}`, `pasarTurno`, `expulsar {uid}`, y cualquier acción de jugador con `datos.comoEquipo` (jugar por un equipo ausente).

---

### Task 1: Vite, módulos ES, Vitest y despliegue (#1, #2)

**Files:**
- Create: `package.json`, `vite.config.js`, `.gitignore`, `.github/workflows/desplegar.yml`, `src/main.js`, `tests/reglas.test.js`
- Move: `reglas.js` → `src/juego-anio/reglas.js`, `canciones.js` → `src/juego-anio/canciones.js`, `app.js` → `src/local/aqui.js`, `estilo.css` → `src/local/estilo.css` (temporal, lo sustituye Task 3)
- Modify: `index.html`, `herramientas/generar-canciones.js:8`
- Delete: `herramientas/probar-reglas.js`

**Interfaces:**
- Produces: `src/juego-anio/reglas.js` exporta con nombre `MAX_FICHAS, PRECIO_CARTA, barajar, encaja, insertar, cartasNecesarias, crear, activo, saltar, comprar, confirmar, retar, revelar, siguiente` (mismo comportamiento). `src/juego-anio/canciones.js` exporta `CANCIONES`. `src/local/aqui.js` exporta `montarAqui(contenedor: HTMLElement): void`.
- Scripts npm: `dev`, `build`, `preview`, `test` (`vitest run`).

- [ ] **Step 1: Crear `package.json`** con `"type": "module"` y devDependencies `vite`, `vitest`. `npm install`.
- [ ] **Step 2: Portar las pruebas.** `tests/reglas.test.js` con los mismos casos de `herramientas/probar-reglas.js` como `test(...)` de Vitest: `encaja con años repetidos`, `robo: A falla y B acierta`, `acierto: el reto pierde la ficha`, `comprar y saltar`, `3000 partidas al azar terminan sin perder cartas`. Mismas aserciones, importando `* as R from '../src/juego-anio/reglas.js'`.
- [ ] **Step 3: Ejecutar** `npm test`. Esperado: FAIL, no existe `src/juego-anio/reglas.js`.
- [ ] **Step 4: Mover y convertir.** `git mv` los archivos. En `reglas.js` quitar el IIFE y `module.exports` y usar `export`. En `canciones.js` cambiar `var CANCIONES =` por `export const CANCIONES =`. En `aqui.js` quitar el IIFE, importar `* as R`, `CANCIONES` y `./estilo.css`, y envolver el arranque en `montarAqui(contenedor)`; `audio` y `aviso` se crean dentro del contenedor. `index.html` pasa a `<div id="app"></div><script type="module" src="/src/main.js"></script>`. `main.js` llama a `montarAqui(document.getElementById('app'))`.
- [ ] **Step 5: Actualizar el generador.** `herramientas/generar-canciones.js`: `OUT` apunta a `src/juego-anio/canciones.js`, la cabecera escrita usa `export const CANCIONES =`, y la regex de lectura `=\s*(\[[\s\S]*\]);` sigue valiendo.
- [ ] **Step 6: Ejecutar** `npm test`. Esperado: PASS (5 tests). `npm run dev` → se juega una partida como antes.
- [ ] **Step 7: `vite.config.js`** con `base: '/hits-teams/'` y `test: { environment: 'node' }`. Workflow `desplegar.yml`: en push a `main` → `npm ci`, `npm test`, `npm run build`, `actions/upload-pages-artifact` (`dist`), `actions/deploy-pages`. Permisos `pages: write`, `id-token: write`.
- [ ] **Step 8: Paso manual (usuario).** En GitHub → Settings → Pages → Source: "GitHub Actions".
- [ ] **Step 9: Commit y push** `feat: Vite, módulos ES y despliegue con Actions (closes #1, closes #2)`. Verificar que la acción termina en verde y que `https://guillepr2407.github.io/hits-teams/` carga el juego.

### Task 2: Reglas para equipos que entran tarde y turnos pasados (#12, parte pura)

**Files:**
- Modify: `src/juego-anio/reglas.js`
- Test: `tests/reglas.test.js`

**Interfaces:**
- Produces: `crear({ equipos: Array<{id: string, nombre: string}>, meta, canciones }, azar?)`. Cada equipo conserva `id`. `pasarTurno(g): boolean`. `anadirEquipo(g, { id, nombre }): boolean`. `indiceEquipo(g, id): number` (-1 si no existe).

- [ ] **Step 1: Tests**
```js
test('pasarTurno avanza al siguiente equipo y conserva la carta', () => {
  const g = R.crear({ equipos: [{id:'a',nombre:'A'},{id:'b',nombre:'B'}], meta: 5, canciones: cartas(30) });
  const carta = g.carta;
  expect(R.pasarTurno(g)).toBe(true);
  expect(g.turno).toBe(1); expect(g.carta).toBe(carta); expect(g.fase).toBe('colocar');
  expect(R.pasarTurno(g)).toBe(true); expect(g.turno).toBe(0); expect(g.ronda).toBe(2);
});
test('pasarTurno solo en fase colocar', () => { /* tras confirmar, fase retos → false */ });
test('anadirEquipo da línea con 1 carta y fichas iniciales; rechaza id repetido y fase final', () => {
  // equipo nuevo: linea.length === 1, fichas === 2; anadirEquipo(g,{id:'a',...}) === false
});
test('indiceEquipo', () => { expect(R.indiceEquipo(g,'b')).toBe(1); expect(R.indiceEquipo(g,'z')).toBe(-1); });
```
En la simulación de 3000 partidas, añadir un `anadirEquipo` aleatorio (5 %) y un `pasarTurno` (5 %). La comprobación de "no se pierden ni duplican cartas" se mantiene.
- [ ] **Step 2: Ejecutar** `npm test`. Esperado: FAIL.
- [ ] **Step 3: Implementar** las tres funciones. `pasarTurno` reutiliza el avance de turno y ronda de `siguiente`, extraído a una función interna `avanzarTurno(g)` sin robar carta nueva.
- [ ] **Step 4: Ejecutar** `npm test`. Esperado: PASS. `aqui.js` pasa `id` (`e0`, `e1`, …) al crear.
- [ ] **Step 5: Commit** `feat: pasar turno y añadir equipos a mitad de partida (#12)`.

### Task 3: Tema Material 3 y piezas de UI compartidas (#3)

**Files:**
- Create: `src/tema/tema.js`, `src/tema/base.css`, `src/ui/html.js`, `src/ui/linea.js`, `src/ui/audio.js`
- Test: `tests/tema.test.js`, `tests/audio.test.js`

**Interfaces:**
- Produces:
  - `tokensDesdeColor(hex: string, oscuro: boolean): Record<string, string>`: claves `--md-sys-color-*` en kebab-case (`--md-sys-color-on-primary-container`…), valores `#rrggbb`.
  - `aplicarTema(hex = '#20307a'): void`: aplica los tokens a `document.documentElement` y escucha `prefers-color-scheme`.
  - `esc(s)`, `url(s)`, `crearAviso(contenedor) → (texto: string) => void` en `ui/html.js` (tal como hoy en `app.js`).
  - `htmlCarta(c, nueva)`, `htmlLinea(linea, hueco?, nueva?)`, `nombreHueco(linea, i)`, `htmlFichas(n)`, `htmlMarcador(g)` en `ui/linea.js` (los de `app.js`, con clases M3).
  - `intentarReproducir(audio: {play(): Promise<void>}, alBloqueo: () => void, alError: () => void): Promise<boolean>`.
- Dependencias: `@material/web`, `@material/material-color-utilities`. Fuente: Roboto Flex (Google Fonts) en `index.html`.

- [ ] **Step 1: Tests**
```js
test('tokens claro y oscuro distintos y bien formados', () => {
  const c = tokensDesdeColor('#20307a', false), o = tokensDesdeColor('#20307a', true);
  expect(c['--md-sys-color-primary']).toMatch(/^#[0-9a-f]{6}$/);
  expect(c['--md-sys-color-on-primary-container']).toBeDefined();
  expect(c['--md-sys-color-surface']).not.toBe(o['--md-sys-color-surface']);
});
test('intentarReproducir avisa si el navegador bloquea', async () => {
  const bloqueo = vi.fn(), error = vi.fn();
  const audio = { play: () => Promise.reject(Object.assign(new Error(), { name: 'NotAllowedError' })) };
  expect(await intentarReproducir(audio, bloqueo, error)).toBe(false);
  expect(bloqueo).toHaveBeenCalledOnce(); expect(error).not.toHaveBeenCalled();
});
test('intentarReproducir ignora AbortError y llama a alError en otros fallos', async () => { /* AbortError → ninguno; NetworkError → alError */ });
```
- [ ] **Step 2: Ejecutar** `npm test`. Esperado: FAIL.
- [ ] **Step 3: Implementar.** Para los tokens, `themeFromSourceColor(argbFromHex(hex)).schemes.light|dark.toJSON()`, pasando cada clave camelCase a `--md-sys-color-kebab`. En `base.css`, la escala tipográfica M3 con dos contextos: `.pantalla-sala` (display grandes, pensado para verse a 3 m o por pantalla compartida) y `.pantalla-movil` (botones de al menos 56 px, una mano). Los colores de década y de equipo de hoy se conservan como acentos sobre las superficies M3. Seguir la guía `frontend-design:frontend-design` para la dirección visual.
- [ ] **Step 4: Ejecutar** `npm test`. Esperado: PASS.
- [ ] **Step 5: Commit** `feat: tema Material 3 y piezas de UI compartidas (closes #3)`.

### Task 4: Router, inicio y "Jugar aquí" en Material 3 (#4)

**Files:**
- Create: `src/router.js`, `src/inicio.js`
- Modify: `src/local/aqui.js`, `src/main.js`
- Delete: `src/local/estilo.css`
- Test: `tests/router.test.js`

**Interfaces:**
- Produces: `parseRuta(hash: string): { vista: 'inicio'|'aqui'|'crear'|'unirse'|'sala', codigo?: string, mando?: string }`. `#/sala/abcd?mando=XYZ` → `{ vista:'sala', codigo:'ABCD', mando:'XYZ' }`. Si la ruta es desconocida o el código no tiene 4 letras, devuelve `inicio`. `ir(ruta: string): void`. `montarInicio(contenedor)`.
- Consumes: Task 3 (`ui/*`, tema).

- [ ] **Step 1: Tests** de `parseRuta`: `''`→inicio, `'#/aqui'`→aqui, `'#/sala/abcd'`→codigo `'ABCD'`, `'#/sala/AB'`→inicio, `'#/sala/ABCD?mando=t1'`→mando `'t1'`, `'#/loquesea'`→inicio.
- [ ] **Step 2: Ejecutar** `npm test`. Esperado: FAIL.
- [ ] **Step 3: Implementar** `parseRuta`, el router (`hashchange` → monta la vista) y el inicio con tres acciones: **Crear sala**, **Unirse con código** (campo de 4 letras) y **Jugar aquí**. Rehacer `aqui.js` con componentes `md-*` y `ui/linea.js`, manteniendo la lógica y los textos actuales. Hasta Task 7, "Crear sala" y "Unirse" muestran "Próximamente".
- [ ] **Step 4: Ejecutar** `npm test`, esperado PASS. `npm run dev` y jugar una partida completa en "Jugar aquí", con 2 y con 6 equipos, en claro y en oscuro.
- [ ] **Step 5: Commit** `feat: inicio y Jugar aquí en Material 3 (closes #4)`.

### Task 5: Firebase: proyecto, reglas de seguridad y pruebas con emulador (#5)

**Files:**
- Create: `firebase.json`, `.firebaserc`, `database.rules.json`, `src/online/config.js`, `src/online/firebase.js`, `tests/db/reglas-db.test.js`, `vitest.db.config.js`
- Modify: `package.json` (script `test:db`: `firebase emulators:exec --only database "vitest run -c vitest.db.config.js"`)

**Interfaces:**
- Produces: `iniciarFirebase(): { db, auth }` (instancia única). `uidActual(): Promise<string>`: `signInAnonymously` con persistencia local; devuelve siempre el mismo uid en ese navegador.
- Dependencias: `firebase`; devDependencies `firebase-tools`, `@firebase/rules-unit-testing`.

- [ ] **Step 1: Paso manual (usuario).**
  - Crear el proyecto en la consola de Firebase.
  - Activar Realtime Database (región europe-west1) y Authentication → Anónimo.
  - Añadir `guillepr2407.github.io` a los dominios autorizados.
  - Copiar la configuración web en `src/online/config.js`. Es pública por diseño.
- [ ] **Step 2: Tests de reglas** (`tests/db/reglas-db.test.js`, con `initializeTestEnvironment`). Cada caso es un `test` con `assertSucceeds` o `assertFails`:
  - sin autenticar no se lee `salas/ABCD` → falla
  - crear `salas/ABCD/meta` con `anfitrion` = mi uid → ok; sobrescribir una meta ajena → falla
  - escribir `salas/ABCD/meta` con `anfitrion` distinto de mi uid → falla
  - solo el anfitrión escribe `publico` y lee o escribe `privado/ABCD` → ok para él, falla para otro
  - un jugador escribe `jugadores/{suUid}` → ok; `jugadores/{otroUid}` → falla; el anfitrión borra `jugadores/{otroUid}` → ok
  - crear una acción con `uid` = mi uid → ok; con otro uid → falla; modificar una acción existente → falla; el anfitrión la borra → ok
  - crear `equipos/{id}` nuevo → ok; sobrescribir un equipo existente siendo jugador → falla
  - con `meta.creada` de hace más de 24 h, escribir en `jugadores` o `acciones` → falla
  - `anfitriones/{uid}` solo lo lee y escribe ese uid
- [ ] **Step 3: Ejecutar** `npm run test:db`. Esperado: FAIL, faltan las reglas.
- [ ] **Step 4: Escribir `database.rules.json`.** Para la caducidad, usar `root.child('salas/'+$c+'/meta/creada').val() > now - 86400000`. Exigir `meta.creada <= now`.
- [ ] **Step 5: Ejecutar** `npm run test:db`. Esperado: PASS. Desplegar con `npx firebase deploy --only database`.
- [ ] **Step 6: Commit** `feat: Firebase y reglas de seguridad (closes #5)`.

### Task 6: Lógica pura de salas y del anfitrión (#8, núcleo)

**Files:**
- Create: `src/online/sala.js`, `src/online/partida-anio.js`
- Test: `tests/sala.test.js`, `tests/partida-anio.test.js`

**Interfaces:**
- Produces, en `sala.js`:
  - `ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ'`, `CADUCIDAD_MS = 86400000`, `MAX_JUGADORES = 12`
  - `generarCodigo(azar = Math.random): string`: 4 letras de `ALFABETO`
  - `estadoDeSala(meta: object|null, ahora: number): 'no-existe'|'caducada'|'abierta'`
  - `esMando(meta, uid): boolean`: true si es `meta.anfitrion` o está en `meta.mandos`
  - `rolEnSala(meta, uid): 'pantalla'|'jugador'`
  - `normalizarNombre(texto: string, porDefecto: string): string`: recorta, junta espacios, máximo 24 caracteres; si queda vacío, `porDefecto`
  - `nombreLibre(nombre: string, usados: string[]): string`: sin distinguir mayúsculas; si está usado, añade " 2", " 3"…
  - `equiposDesdeSala(equipos: Record<id,{nombre}>, jugadores: Record<uid,{nombre,equipo,conectado}>): Array<{ id, nombre, jugadores: string[], conectados: number }>`, en orden de nombre
- Produces, en `partida-anio.js`:
  - `crearPartida(equipos: Array<{id,nombre}>, opciones: {meta}, canciones): g`, con `g.reproduciendo = { fuente: 'itunes', id, inicio: null, pausado: true }`
  - `procesarAccion(g, accion: {uid, tipo, datos}, ctx: { equipoDe: (uid) => string|null, esMando: boolean }): { ok: boolean, motivo?: string }`: modifica `g`
  - `aPublico(g): object`: quita `mazo` y `descartes` y añade `mazoRestante`. Si la fase no es `revelada` ni `final`, `carta` queda en `{ id, audio }`
  - `serializar(g): string`, `deserializar(texto): g`

- [ ] **Step 1: Tests de `sala.js`**
```js
test('generarCodigo: 4 letras sin I ni O', () => { for (let i=0;i<500;i++) expect(generarCodigo()).toMatch(/^[A-HJ-NP-Z]{4}$/); });
test('estadoDeSala', () => {
  expect(estadoDeSala(null, 0)).toBe('no-existe');
  expect(estadoDeSala({ creada: 0 }, CADUCIDAD_MS + 1)).toBe('caducada');
  expect(estadoDeSala({ creada: 0 }, 1000)).toBe('abierta');
});
test('normalizarNombre', () => {
  expect(normalizarNombre('   ', 'Jugador')).toBe('Jugador');
  expect(normalizarNombre('  Ana   María ', 'x')).toBe('Ana María');
  expect(normalizarNombre('x'.repeat(40), 'y')).toHaveLength(24);
});
test('nombreLibre', () => { expect(nombreLibre('ana', ['Ana', 'Ana 2'])).toBe('ana 3'); expect(nombreLibre('Leo', ['Ana'])).toBe('Leo'); });
test('esMando y rolEnSala', () => { /* anfitrion → pantalla y mando; mandos[u] → jugador y mando; otro → jugador, no mando */ });
test('equiposDesdeSala cuenta conectados y deja fuera a jugadores sin equipo', () => { /* … */ });
```
- [ ] **Step 2: Tests de `partida-anio.js`.** El contexto de prueba tiene `equipoDe` = `{u1:'a', u2:'a', u3:'b'}` y `esMando` = false.
  - `confirmar` de u1 en turno de `a` → ok, fase `retos`; un segundo `confirmar` de u2 → `{ok:false}` y `g.pos` no cambia
  - `confirmar` de u3 (equipo b) en turno de `a` → `{ok:false, motivo:'no-es-tu-turno'}`
  - `retar` de u3 → ok y quita una ficha a b; `retar` de u1 (equipo en turno) → false
  - `revelar` y `siguiente` sin ser mando → false; con `esMando: true` → ok
  - `confirmar` con `datos.comoEquipo:'b'` y `esMando:true` en turno de b → ok; el mismo sin mando → false
  - `pasarTurno` solo con mando
  - `aPublico` antes de revelar no tiene `carta.year`, `carta.title` ni `mazo`; después de revelar sí tiene `carta.year`
  - ida y vuelta: `deserializar(serializar(g))` igual a `g` con `retos: []`, `descartes: []` y `fase: 'retos'` (Review Focus 2)
- [ ] **Step 3: Ejecutar** `npm test`. Esperado: FAIL.
- [ ] **Step 4: Implementar.** `procesarAccion` traduce `equipoDe(uid)` (o `comoEquipo` si es mando) a índice con `R.indiceEquipo` y llama a `R.*`. Las acciones `empezar` y `expulsar` no las procesa: devuelve `{ok:false, motivo:'no-aplica'}` porque las maneja `anfitrion.js`.
- [ ] **Step 5: Ejecutar** `npm test`. Esperado: PASS.
- [ ] **Step 6: Commit** `feat: lógica pura de salas y del anfitrión (#8)`.

### Task 7: Acceso a Firebase, crear sala y unirse con enlace y QR (#6)

**Files:**
- Create: `src/online/repo.js`, `src/online/movil/unirse.js`
- Modify: `src/inicio.js`, `src/router.js`
- Test: `tests/db/repo.test.js` (contra el emulador)

**Interfaces:**
- Consumes: `iniciarFirebase`, `uidActual` (Task 5); `generarCodigo`, `estadoDeSala`, `normalizarNombre`, `nombreLibre` (Task 6).
- Produces, en `repo.js` (todas `async` salvo las de escuchar, que devuelven una función para dejar de escuchar):
  - `crearSala({ juego, opciones }): Promise<string>`: genera un código; si ya existe, reintenta hasta 5 veces. Escribe `meta`, `privado/{c}.tokenMando` (aleatorio con `crypto.randomUUID()`) y `anfitriones/{uid}/{c}`
  - `leerMeta(c): Promise<meta|null>`
  - `unirse(c, nombre): Promise<void>`: escribe `jugadores/{uid}` y marca la presencia (`conectado: true`, y `onDisconnect` → false)
  - `crearEquipo(c, nombre): Promise<string>`, `elegirEquipo(c, equipoId): Promise<void>`, `registrarToken(c, token): Promise<void>`
  - `escucharSala(c, cb: ({ meta, equipos, jugadores, publico: object|null }) => void): () => void`
  - `enviarAccion(c, tipo, datos = {}): Promise<void>`
  - `escucharAcciones(c, cb: (Array<{ key, uid, tipo, datos, hora }>) => void): () => void`: en orden de `key`
  - `borrarAccion(c, key)`, `publicar(c, publico: object)`, `guardarPrivado(c, g)`, `leerPrivado(c): Promise<{ estado: g|null, tokenMando }>`, `anadirMando(c, uid)`, `expulsar(c, uid)`, `ponerEstado(c, estado)`
- Dependencia: `qrcode`.

- [ ] **Step 1: Test de integración contra el emulador.** `crearSala` devuelve un código de 4 letras y `leerMeta` tiene `anfitrion` = uid. Un segundo usuario hace `unirse` y `escucharSala` del anfitrión lo recibe con `conectado: true`. `enviarAccion` del segundo usuario llega a `escucharAcciones`.
- [ ] **Step 2: Ejecutar** `npm run test:db`. Esperado: FAIL.
- [ ] **Step 3: Implementar `repo.js`.** En `src/online/firebase.js`, `connectDatabaseEmulator` cuando `import.meta.env.MODE === 'test'`.
- [ ] **Step 4: Ejecutar** `npm run test:db`. Esperado: PASS.
- [ ] **Step 5: Pantallas.**
  - "Crear sala" en el inicio con las opciones de hoy (música, época, cartas para ganar). Al crear se navega a `#/sala/CODIGO`.
  - Vista `sala`: `leerMeta` → `estadoDeSala`. Si la sala no existe: "Esa sala no existe. Revisa el código." Si ha caducado: "Esta sala ha caducado. Pide un enlace nuevo." En los dos casos, botón para volver al inicio (Review Focus 3).
  - Si la sala está abierta, `rolEnSala` decide entre pantalla de sala y móvil.
  - Móvil sin nombre registrado: `unirse.js` pide el nombre y llama a `unirse`. Si recarga, como el uid es el mismo, entra directo.
- [ ] **Step 6: Verificación manual.** Con `npm run dev -- --host`, crear la sala en el portátil y entrar con dos móviles por el enlace. Recargar un móvil: conserva su nombre.
- [ ] **Step 7: Commit** `feat: crear sala y unirse con enlace (closes #6)`.

### Task 8: Sala de espera con equipos (#7)

**Files:**
- Create: `src/online/pantalla/espera.js`, `src/online/movil/espera.js`

**Interfaces:**
- Consumes: `repo.*` (Task 7); `equiposDesdeSala`, `nombreLibre`, `MAX_JUGADORES` (Task 6).
- Produces: `montarEsperaPantalla(contenedor, c, { alEmpezar: () => void })` y `montarEsperaMovil(contenedor, c)`.

- [ ] **Step 1: Pantalla de sala.**
  - En grande: código, QR del enlace y el enlace para copiar.
  - Equipos con sus jugadores, y un punto de conexión por jugador.
  - Botón "Empezar", activo con 2 o más equipos con jugadores. Al pulsarlo llama a `alEmpezar`, conectado en Task 9.
  - Por debajo, un segundo QR para "llevar la sala desde el móvil", que conecta en Task 12.
- [ ] **Step 2: Móvil.**
  - Lista de equipos: "Unirme" a uno existente, o "Crear equipo" con un nombre sugerido que pasa por `nombreLibre`.
  - Se puede cambiar de equipo mientras se está en la sala de espera.
  - Si ya hay `MAX_JUGADORES` jugadores: "La sala está llena".
- [ ] **Step 3: Verificación manual.** Tres móviles: dos en el mismo equipo y uno solo. La pantalla muestra dos equipos, uno con 2 jugadores y otro con 1, y "Empezar" está activo.
- [ ] **Step 4: Commit** `feat: sala de espera con equipos o en solitario (closes #7)`.

### Task 9: Bucle del anfitrión y recuperación tras recargar (#8)

**Files:**
- Create: `src/online/anfitrion.js`
- Test: `tests/anfitrion.test.js`

**Interfaces:**
- Consumes: `procesarAccion`, `crearPartida`, `aPublico` (Task 6); `repo.*` (Task 7); `R.anadirEquipo` (Task 2); `cargarCanciones` (que se mueve de `aqui.js` a `src/juego-anio/musica.js` con la firma `cargarCanciones(lista): Promise<Array<cancion>>`).
- Produces: `arrancarAnfitrion(c, repo, { alCambiar: (g) => void, cargar = cargarCanciones }): Promise<{ empezar(): Promise<boolean>, accionLocal(tipo, datos): void, parar(): void, g(): object|null }>`. El parámetro `repo` se inyecta para poder probarlo con un repositorio falso.

- [ ] **Step 1: Tests con un repo falso en memoria** (objeto con las funciones de `repo.js` que usa, guardando en arrays):
  - dos `confirmar` del mismo equipo en el mismo lote → el primero se aplica, el segundo se ignora, y los dos quedan borrados (Review Focus 1)
  - una acción de un uid que no está en `jugadores` se borra sin aplicarse
  - tras `empezar`, `publicar` recibe un `aPublico` y `guardarPrivado` recibe `g`
  - `arrancarAnfitrion` con `leerPrivado` que ya trae una partida en fase `retos` → `g().fase === 'retos'` sin llamar a `empezar` (Review Focus 2)
  - un jugador con `token === tokenMando` → se llama a `anadirMando(c, uid)` una sola vez
  - un jugador que llega con la partida empezada y crea un equipo nuevo → `anadirEquipo` y el equipo aparece en `publicar`
  - `expulsar` con mando → `repo.expulsar(c, uid)`
- [ ] **Step 2: Ejecutar** `npm test`. Esperado: FAIL.
- [ ] **Step 3: Implementar.**
  - Procesar las acciones una a una en orden de `key`. El contexto sale de `jugadores` y `meta` del último `escucharSala`.
  - Tras cada lote que cambie algo: `publicar`, `guardarPrivado` y `alCambiar(g)`.
  - `empezar` filtra `CANCIONES` con las opciones (igual que `empezar()` de hoy), llama a `cargar`, crea la partida y hace `ponerEstado('jugando')`.
- [ ] **Step 4: Ejecutar** `npm test`. Esperado: PASS.
- [ ] **Step 5: Commit** `feat: bucle del anfitrión con recuperación (closes #8)`.

### Task 10: Juego del año online, pantalla de sala (#9)

**Files:**
- Create: `src/online/pantalla/partida.js`

**Interfaces:**
- Consumes: `arrancarAnfitrion` (Task 9); `ui/linea.js`, `intentarReproducir` (Task 3).
- Produces: `montarPartidaPantalla(contenedor, anfitrion)`, que se repinta en cada `alCambiar`.

- [ ] **Step 1: Implementar las vistas por fase:**
  - `colocar` / `retos`: marcador, disco, línea del equipo en turno con el hueco elegido y los retos, y "Revelar" en `retos`.
  - `revelada`: año, portada y resultado, y "¿Dijo bien título y artista? Sí / No".
  - `final`: ranking, "Revancha" (nueva partida con los mismos equipos) y "Volver a la sala de espera".
  - Todos los botones llaman a `anfitrion.accionLocal`.
  - Audio: un `<audio>` con `g.carta.audio` que se reproduce con `intentarReproducir`. Si el navegador lo bloquea, una capa a pantalla completa "Toca para activar el sonido" (Review Focus 4).
- [ ] **Step 2: Verificación manual.** Partida completa a 5 cartas con 2 equipos desde los móviles, compartiendo la pestaña en Discord con audio.
- [ ] **Step 3: Commit** `feat: pantalla de sala del juego del año (closes #9)`.

### Task 11: Juego del año online, vista del móvil (#10)

**Files:**
- Create: `src/online/movil/partida.js`

**Interfaces:**
- Consumes: `escucharSala`, `enviarAccion` (Task 7); `ui/linea.js`.
- Produces: `montarPartidaMovil(contenedor, c, uid)`.

- [ ] **Step 1: Implementar.**
  - **Turno de mi equipo (`colocar`):** la línea del equipo con huecos. El hueco elegido es solo de este móvil. "Colocar" envía `confirmar {pos}`. "Otra canción (1 ficha)" envía `saltar` y "Comprar carta" envía `comprar`.
  - **`retos` de otro equipo:** si mi equipo tiene fichas y aún no ha retado, eliges hueco y "Retar (1 ficha)" envía `retar {pos}`.
  - **El resto del tiempo:** "Turno de X", fichas y cartas de mi equipo.
  - **Lo que no se muestra:** `carta.year`, `title` y `artist` hasta la fase `revelada`.
  - **Después de enviar:** se desactiva el botón hasta que llegue un `publico` nuevo, para no enviar dos veces.
- [ ] **Step 2: Verificación manual.** Dos móviles del mismo equipo pulsan "Colocar" casi a la vez: solo cuenta uno y ninguno se queda bloqueado.
- [ ] **Step 3: Commit** `feat: vista móvil del juego del año (closes #10)`.

### Task 12: Mando de anfitrión en el móvil (#11)

**Files:**
- Create: `src/online/movil/mando.js`
- Modify: `src/online/movil/partida.js`, `src/online/movil/espera.js`, `src/router.js`

**Interfaces:**
- Consumes: `registrarToken`, `enviarAccion` (Task 7); `esMando` (Task 6); la gestión de mandos de Task 9.
- Produces: `htmlPanelMando(publico, sala): string` y `accionesMando(c)`, que se insertan en las vistas de móvil cuando `esMando(meta, uid)`.

- [ ] **Step 1: Implementar.**
  - Al abrir `#/sala/C?mando=T`, el móvil se une como jugador y llama a `registrarToken(c, T)`.
  - Cuando aparece en `meta.mandos`, se muestra el panel plegable "Anfitrión" con las acciones de la fase:
    - en espera: Empezar
    - en `retos`: Revelar
    - en `revelada`: Sí / No al título y artista
    - siempre: Pasar turno y "Jugar por [equipo]", que envía la acción del jugador con `comoEquipo`
    - en la lista de jugadores: Expulsar
- [ ] **Step 2: Verificación manual.** Llevar una partida entera desde el mando sin tocar el portátil. Si al empezar el navegador bloquea el audio, la pantalla de sala muestra la capa de la Task 10.
- [ ] **Step 3: Commit** `feat: mando de anfitrión en el móvil (closes #11)`.

### Task 13: Desconexiones y llegadas tarde en la interfaz (#12)

**Files:**
- Modify: `src/online/pantalla/partida.js`, `src/online/movil/espera.js`, `src/online/movil/partida.js`

**Interfaces:**
- Consumes: `equiposDesdeSala` (Task 6), `pasarTurno` y `comoEquipo` (Tasks 2 y 6), la llegada de equipos nuevos (Task 9).

- [ ] **Step 1: Implementar.**
  - **Pantalla de sala:** si el equipo en turno tiene `conectados === 0`, aviso "Nadie de X está conectado" con "Pasar turno" y "Jugar por X". Con "Jugar por X", los huecos se tocan en la pantalla.
  - **Móvil que entra con la partida empezada:** ve los equipos, se une a uno o crea otro, que entra con 1 carta y 2 fichas.
  - **Móvil expulsado:** al desaparecer su nodo en `jugadores`, ve "Te han sacado de la sala" y puede volver a unirse.
- [ ] **Step 2: Verificación manual.**
  - Bloquear el único móvil de un equipo cuando le toca: aparece el aviso y "Pasar turno" funciona.
  - Desbloquearlo: vuelve a su sitio.
  - Un tercer móvil entra a mitad de partida y crea equipo.
- [ ] **Step 3: Commit** `feat: desconexiones y llegadas tarde (closes #12)`.

### Task 14: Limpiar salas viejas (#13)

**Files:**
- Modify: `src/online/repo.js`, `src/online/sala.js`
- Test: `tests/sala.test.js`, `tests/db/repo.test.js`

**Interfaces:**
- Produces: `salasCaducadas(mias: Record<codigo, creada>, ahora): string[]` en `sala.js` y `limpiarMisSalas(): Promise<number>` en `repo.js`. `limpiarMisSalas` se llama dentro de `crearSala`, antes de generar el código.

- [ ] **Step 1: Tests.**
  - `salasCaducadas({ AAAA: 0, BBBB: ahora }, ahora)` con `ahora > CADUCIDAD_MS` → `['AAAA']`.
  - Contra el emulador: tras `limpiarMisSalas`, desaparecen `salas/AAAA`, `privado/AAAA` y `anfitriones/uid/AAAA`, y `BBBB` sigue.
- [ ] **Step 2: Ejecutar** `npm test` y `npm run test:db`. Esperado: FAIL.
- [ ] **Step 3: Implementar.** La regla de caducidad de escritura ya existe desde Task 5.
- [ ] **Step 4: Ejecutar.** Esperado: PASS.
- [ ] **Step 5: Commit** `feat: limpiar salas caducadas (closes #13)`.

---

## Fuera de esta fase

Adivina el opening (#14–#18) y las listas de YouTube (#19–#23) tienen su propio plan. Solo se deja preparado `g.reproduciendo`, que se publica dentro de `aPublico`.
