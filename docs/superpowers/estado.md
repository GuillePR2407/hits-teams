# Dónde nos hemos quedado (28-12-2026)

Este documento es para retomar el trabajo. Resume qué está hecho, qué falta y qué decisiones hay tomadas.

- **Diseño:** [specs/2026-12-27-salas-online-design.md](specs/2026-12-27-salas-online-design.md)
- **Plan fase 1** (salas y juego del año): [plans/2026-12-27-fase-1-salas-y-juego-del-anio.md](plans/2026-12-27-fase-1-salas-y-juego-del-anio.md)
- **Plan fase 2** (Adivina el opening): [plans/2026-12-27-fase-2-adivina-el-opening.md](plans/2026-12-27-fase-2-adivina-el-opening.md)
- **Guía de Firebase:** [../guia-firebase.md](../guia-firebase.md)
- **Kanban:** <https://github.com/users/GuillePR2407/projects/7>

## Cómo se trabaja

Cada tarea del plan la implementa un subagente y otro la revisa. Si la revisión encuentra fallos, se corrigen y se revisan otra vez antes de pasar a la siguiente. Al final de cada fase, un revisor lee la rama entera.

## Fase 1: terminada

Las 14 tareas (#1–#13) están hechas, revisadas y con la revisión final aprobada:

- Vite, Material 3 y "Jugar aquí".
- Firebase: reglas y pruebas con el emulador.
- Crear sala y unirse con enlace.
- Sala de espera con QR.
- Bucle del anfitrión con recuperación al recargar.
- Pantalla de sala y vista del móvil del juego del año.
- Mando del anfitrión en el móvil.
- Desconexiones y llegadas tarde.
- Limpieza de salas caducadas.

Pruebas al cierre: `npm test` 176 ✅ · `npm run test:db` 49 ✅ (emulador) · `npm run build` ✅.

**Despliegue (28-12):** las reglas con `datos.carta` y `datos.turno` están desplegadas en hits-teams, y la fase 1 está en main y en GitHub Pages. Para volver a desplegar las reglas:

```
npx firebase deploy --only database --project hits-teams
```

## Siguiente: fase 2, Adivina el opening (#14–#18)

- **Rama:** `fase-2-opening`, que sale de la fase 1. Aún no tiene commits propios.
- **Registro:** `.superpowers/sdd/2026-12-27-fase-2-adivina-el-opening/progress.md`. No está en git.
- **Revisión previa del plan:** `preflight.md`, en esa misma carpeta.

El plan se escribió antes de las tareas 8–14, y la revisión previa ha encontrado 36 desajustes con el código actual, 7 de ellos bloqueantes. Cada uno lleva una decisión propuesta. Los principales:
- **Adaptador del juego:** hay que añadir `src/online/juegos/opening.js` y generalizar el adaptador, que hoy supone equipos. Hay que añadir participantes sin equipo, un reloj para el pulsador y la hora de cada acción.
- **Reglas de Firebase:** tienen que admitir los datos nuevos (`cancion`, `artista`, `anime`, `respuesta`, `parte`, `valor`), con sus pruebas en el emulador, y volver a desplegarse.
- **Crear sala:** `crearSala` hace `Number(opciones.meta)` y da NaN en una sala de opening.
- **Móviles sin equipo:** `vistaJugador` los manda a la sala de espera, así que nunca llegarían al pulsador.
- **Tests vacíos:** el plan tiene varios tests de ejemplo sin aserciones.

Para retomar: *"sigue con la fase 2"*. Hay que aplicar las decisiones de `preflight.md` en el registro y después lanzar la tarea 1.

**Decisión del 28-12: catálogo fijo con el audio de AnimeThemes.**

Por qué:
- La API de AnimeThemes (`api.animethemes.moe`) respondió 503 con un desafío de Cloudflare el 27-12 y el 28-12.
- Desde el navegador, con origen github.io, también la bloquea CORS.
- El audio sí funciona: `https://a.animethemes.moe/<Anime>-OP1.ogg` carga y suena desde github.io. Probado con Shingeki no Kyojin, Bakemonogatari y Naruto, de unos 90 s cada uno. El vídeo `v.animethemes.moe/….webm` también carga.

Qué cambia en el plan de la fase 2:
- **La tarea 1** deja de ser un cliente que consulta la API durante la partida. Pasa a ser un catálogo fijo en el proyecto, como el del juego del año.
- **Cada opening del catálogo** lleva: anime, canción, artista, año (para la época), sinónimos para el autocompletado y la URL `.ogg`.
- **El catálogo** se genera una sola vez y se guarda en el repo. Si la API vuelve, con un script; si no, a mano con ayuda de Jikan o AniList, comprobando que cada URL de audio existe.
- **El juego no depende de la API**, así que desaparecen el error "AnimeThemes saturado" y el reintento.

Esta decisión anula los puntos del `preflight.md` que dependían del cliente de la API: la paginación, `Retry-After` y la fixture de respuesta.

Después viene la fase 3, listas de YouTube (#19–#23). Su plan aún no está escrito.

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
  - dos modos: "hablada", en la que el anfitrión marca ✓, y "escrita", con autocompletado y corrección tolerante, en la que el anfitrión puede corregir;
  - **la época se elige al crear la sala**: Todas (2000–hoy), 2000s, 2010s, 2020s, y Clásicos (1980–1999) si hay bastantes;
  - **se puede jugar desde 1 jugador**;
  - **en el modo escrita hay 20 s para responder**.

## Pasos pendientes del usuario

1. **Clave de Firebase:** restringirla en Google Cloud.
   - Referentes permitidos:
     - `https://guillepr2407.github.io/*`
     - `http://localhost:5173/*`
     - `http://localhost:4173/*`
   - APIs permitidas: Identity Toolkit, Token Service y Firebase Realtime Database.
2. **Alerta de GitHub:** cerrar la alerta de "secret scanning" como falso positivo. La clave de Firebase es pública por diseño.
3. **Kanban:** cambiar la vista a "Board"; desde la línea de comandos no se puede.

## Notas técnicas para la fase 2

- Las reglas de `acciones/*/datos` solo admiten `pos`, `acierto`, `uid`, `comoEquipo`, `carta` y `turno`. Para el pulsador y las respuestas escritas habrá que añadir campos, cada uno con su prueba en el emulador, y volver a desplegar las reglas.
- El juego se elige por `meta.juego`, con un adaptador en `src/online/juegos/` (R10). La fase 2 añade `juegos/opening.js`.
- Una acción que depende del estado debe llevar el dato que el emisor vio: la carta (R12) o el turno (R13). En la pantalla, ese dato va en el botón cuando se pinta.

**Pendientes menores** (aceptados en la revisión final, no bloquean):
- La pausa de 0,6 s en los botones de la pantalla puede tragarse un clic muy rápido, por ejemplo al marcar Sí/No justo después de revelar.
- El aviso de conexión cortada se repite si la conexión va y viene.
- Revancha y "Volver a la sala de espera" solo están en la pantalla, no en el mando.
- La presencia es por usuario y no por conexión: con dos pestañas abiertas, cerrar una deja al jugador como desconectado.
- No hay pruebas de las vistas a nivel de DOM.

## Entorno

- Node 26 en local y Node 24 en CI. El proyecto exige Node ≥ 24.12.
- Java: Temurin 21, en `C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot`. Si una terminal no encuentra `java`, añade su `bin` al PATH.
- `firebase-tools` está fijado a la versión 15, porque la 16 necesita Java 25.
- Scripts:
  - `npm run dev`, `npm test` y `npm run build`;
  - `npm run test:db`: pruebas de las reglas y del repo con el emulador;
  - `npm run dev:emulador`: la web contra los emuladores locales.
