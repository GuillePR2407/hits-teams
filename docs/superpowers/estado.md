# Dónde nos hemos quedado (27-12-2026)

Este documento es para retomar el trabajo. Resume qué está hecho, qué falta y qué decisiones hay tomadas.

- **Diseño:** [specs/2026-12-27-salas-online-design.md](specs/2026-12-27-salas-online-design.md)
- **Plan fase 1** (salas y juego del año): [plans/2026-12-27-fase-1-salas-y-juego-del-anio.md](plans/2026-12-27-fase-1-salas-y-juego-del-anio.md)
- **Plan fase 2** (Adivina el opening): [plans/2026-12-27-fase-2-adivina-el-opening.md](plans/2026-12-27-fase-2-adivina-el-opening.md)
- **Guía de Firebase:** [../guia-firebase.md](../guia-firebase.md)
- **Kanban:** <https://github.com/users/GuillePR2407/projects/7>

## Cómo se trabaja

Cada tarea del plan la implementa un subagente y otro la revisa; si la revisión encuentra fallos, se corrigen y se revisan otra vez antes de pasar a la siguiente.

- El trabajo se hace en la rama `fase-1-salas`, en el worktree `.claude/worktrees/fase-1-salas`.
- El registro detallado, con cada tarea, revisión y decisión, está en `.superpowers/sdd/2026-12-27-fase-1-salas-y-juego-del-anio/progress.md`, dentro de ese worktree. No está en git.

Para retomar, pídele a Claude: *"sigue con las siguientes tareas del plan de la fase 1"*. Leerá el registro y continuará por la tarea 8.

## Fase 1: estado de las tareas

| # | Tarea | Issue | Estado |
|---|---|---|---|
| 1 | Vite, módulos ES, Vitest y despliegue | #1, #2 | ✅ Hecha |
| 2 | Pasar turno y equipos que llegan tarde (reglas) | #12 (parte) | ✅ Hecha |
| 3 | Tema Material 3 y piezas de UI | #3 | ✅ Hecha |
| 4 | Router, inicio y "Jugar aquí" en M3 | #4 | ✅ Hecha (comprobada en navegador) |
| 5 | Firebase: reglas de seguridad y pruebas con emulador | #5 | ✅ Hecha (31 pruebas en el emulador). Falta el despliegue: paso del usuario |
| 6 | Lógica pura de salas y partida online | #8 (parte) | ✅ Hecha |
| 7 | Crear sala, unirse con enlace, presencia | #6 | ✅ Hecha. Falta probar con móviles reales cuando haya proyecto de Firebase |
| 8 | Sala de espera con equipos y QR | #7 | ⏭ Siguiente |
| 9 | Bucle del anfitrión y recuperación al recargar | #8 | Pendiente |
| 10 | Pantalla de sala del juego del año | #9 | Pendiente |
| 11 | Vista del móvil del juego del año | #10 | Pendiente |
| 12 | Mando de anfitrión en el móvil | #11 | Pendiente |
| 13 | Desconexiones y llegadas tarde (interfaz) | #12 | Pendiente |
| 14 | Limpiar salas caducadas | #13 | Pendiente |

Pruebas al cierre: `npm test` 48 ✅ · `npm run test:db` 42 ✅ (emulador) · `npm run build` ✅.

## Orden acordado

1. Terminar la fase 1, tareas 8 a 14. La fase 2 la necesita: salas, sala de espera, bucle del anfitrión y mando.
2. **Fase 2, Adivina el opening**, justo después, por prioridad del usuario. El plan ya está escrito: 10 tareas, issues #14–#18.
3. Fase 3, listas de YouTube (#19–#23). Su plan aún no está escrito.

## Decisiones tomadas por el usuario

- Uso: tardes de Discord (se comparte la pestaña con audio) y tardes en casa.
- La música suena solo en la pantalla de sala, de momento.
- Juego del año: por equipos o en solitario en la misma sala.
- Se mantiene "Jugar aquí", y el panel de anfitrión va en el móvil.
- Sin Spotify. Los openings salen de AnimeThemes.
- Las trampas no son prioridad por ahora.
- Opening:
  - el primero que pulsa responde;
  - puntos: canción 2, artista 1, anime 3;
  - dos modos: "hablada" (el anfitrión marca ✓) y "escrita" (autocompletado y corrección tolerante; el anfitrión puede corregir);
  - **la época se elige al crear la sala**: Todas (2000–hoy), 2000s, 2010s, 2020s, y Clásicos (1980–1999) si hay bastantes;
  - **se puede jugar desde 1 jugador**;
  - **en el modo escrita hay 20 s para responder**.

## Pasos pendientes del usuario

1. **Firebase:** seguir la [guía](../guia-firebase.md): crear el proyecto, pegar la configuración en `src/online/config.js`, cambiar `.firebaserc` y desplegar las reglas.
2. **GitHub Pages:** Settings → Pages → Source → "GitHub Actions".
3. **Kanban:** cambiar la vista a "Board"; desde la línea de comandos no se puede.

## Notas técnicas para las próximas tareas

Son cosas que salieron en las revisiones y que les tocan a tareas futuras.

**Tarea 8 (sala de espera)**
- Usa `escucharSala`, que escucha cada parte de la sala por separado, porque las reglas no dejan leer la sala entera.
- Usa `salir(c)` al salir de la vista.
- El QR usa la librería `qrcode`, que ya está instalada.

**Tarea 9 (bucle del anfitrión)**
- Hay que pasar **todas** las canciones filtradas a `crearPartida` y explicar al jugador por qué no se le deja entrar tarde, si es el caso.
- `anadirEquipo` cuenta mal las cartas tras recargar en la fase `revelada`, porque compara objetos y no ids: hay que corregirlo para que cuente por `id`.
- El token del mando se lee de `salas/{c}/solicitudes/{uid}` y se compara con `privado/{c}.tokenMando`.
- `expulsar` debería quitar también `meta/mandos/{uid}`.
- Hay que validar que `jugadores/*.equipo` existe en `equipos`, porque las reglas no lo comprueban.

**Tareas 12 y 13**
- Las reglas no impiden que un expulsado vuelva a entrar, así que la pantalla de sala debe ignorar los uid expulsados.
- La acción `comoEquipo` solo vale si viene de un mando.

**Tarea 14 (limpiar salas)**
- Hay que limpiar cada código por separado y borrar la entrada propia de `anfitriones` en otra escritura, porque un código caducado puede haberlo ocupado otra persona.

**Fase 2**
- Las reglas de `acciones/*/datos` solo admiten `pos`, `acierto`, `uid`, `comoEquipo` y `carta` (la de `saltar`, R12).
- Para el pulsador y las respuestas escritas habrá que añadir campos, con su prueba en el emulador, y volver a desplegar las reglas.

**Pendientes menores** (los verá la revisión final de la fase 1):
- reintentos de código: 5 intentos en total;
- falta un tiempo límite al escribir sin conexión;
- la presencia es por usuario y no por conexión: si alguien tiene dos pestañas y cierra una, sale como desconectado;
- no hay pruebas de las vistas;
- un enlace a una sala caducada que ya se ha borrado dice "no existe" en vez de "caducada".

## Entorno

- Node 26 en local y Node 24 en CI. El proyecto exige Node ≥ 24.12.
- Java: Temurin 21, en `C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot`. Si una terminal no encuentra `java`, añade su `bin` al PATH.
- `firebase-tools` está fijado a la versión 15, porque la 16 necesita Java 25.
- Scripts:
  - `npm run dev`, `npm test` y `npm run build`;
  - `npm run test:db`: pruebas de las reglas y del repo con el emulador;
  - `npm run dev:emulador`: la web contra los emuladores locales.
