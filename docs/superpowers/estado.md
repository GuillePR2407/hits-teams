# Dónde nos hemos quedado (29-12-2026)

Este documento es para retomar el trabajo. Resume qué está hecho, qué falta y qué decisiones hay tomadas.

- **Diseño:** [specs/2026-12-27-salas-online-design.md](specs/2026-12-27-salas-online-design.md)
- **Plan fase 1** (salas y juego del año): [plans/2026-12-27-fase-1-salas-y-juego-del-anio.md](plans/2026-12-27-fase-1-salas-y-juego-del-anio.md)
- **Plan fase 2** (Adivina el opening): [plans/2026-12-27-fase-2-adivina-el-opening.md](plans/2026-12-27-fase-2-adivina-el-opening.md)
- **Guía de Firebase:** [../guia-firebase.md](../guia-firebase.md)
- **Kanban:** <https://github.com/users/GuillePR2407/projects/7>

## Próxima sesión: por dónde seguir

1. **Publicar las mejoras del opening** (con el visto bueno del usuario):
   - juntar la rama `mejoras-opening` con main (avance rápido desde b195de2) y subirla;
   - comprobar que GitHub Pages despliega bien;
   - no hace falta desplegar reglas de Firebase;
   - borrar el registro de trabajo `.superpowers/sdd/2026-12-29-mejoras-opening/`.
2. **Fase 3, listas de YouTube (#19–#23):** primero hay que escribir su plan.
3. **Preguntas abiertas para el usuario:** las de la fase 2, más abajo.

Todo el trabajo está en el worktree `.claude/worktrees/fase-1-salas`, en la rama `mejoras-opening`.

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

## Fase 2, Adivina el opening (#14–#18): terminada y publicada

- **Despliegue (28-12):** las reglas con los datos del opening están desplegadas en hits-teams, la fase 2 está en main (57c42a0) y en GitHub Pages, y #14–#18 están en Hecho en el kanban.
- **Pruebas al cierre:** `npm test` 345 ✅ · `npm run test:db` 51 ✅ · `npm run build` ✅.
- Las decisiones tomadas durante la fase (P1–P16) están en los commits y en este documento. El registro de trabajo se borró.

Qué hay:
- **Catálogo fijo:** `src/juego-opening/openings.json`, con 618 openings y audio de AnimeThemes, todos comprobados en el navegador. Se regenera con `node herramientas/generar-openings.js`.
- **Épocas:** se elige al crear la sala. Cada partida lleva un opening por franquicia, como mucho.
- **Comparación tolerante:** acepta faltas, el título corto antes de ':' y los artistas en cualquier orden.
- **Pantalla de sala:** suena el audio (máx. 30 s, se para al pulsar) y muestra marcador, solución, correcciones y final con revancha.
- **Móvil:** pulsador, estado de la ronda, llegada a mitad de partida con 0 puntos, sin elegir equipo.
- **Modo hablada:** desde el mando del anfitrión, ver la respuesta, marcar las partes, confirmar, saltar y pasar a la siguiente.
- **Modo escrita:** formulario con sugerencias, 20 s y corrección manual en la pantalla y en el mando.
- **Sin probar todavía:** móviles reales, vibración y audio compartido en Discord.

**Preguntas abiertas para el usuario:**
- Mientras alguien responde en modo hablada, la solución se ve en la pantalla de sala si el anfitrión pulsa «Ver respuesta». Si rebota, ya se oculta, pero quien estaba mirando la ha visto. La alternativa es que, pulsado desde el mando, la solución salga solo en el mando.
- Quien lleva el mando también juega, y en su móvil ve la solución y todo lo escrito.

**Pendientes menores de la fase 2** (aceptados, no bloquean):
- `verRespuesta` no comprueba el turno y se acepta en modo escrita si alguien fabrica la acción a mano.
- Las cuentas atrás del móvil empiezan de nuevo al recargar; el tiempo real lo controla el anfitrión.
- Las sugerencias solo buscan por principio o por trozo del título.
- Siguen sin pruebas a nivel de DOM.
- Al crear la sala aparece a veces un 400 en la consola, probablemente el emulador de Auth con un usuario anónimo viejo. Es inofensivo.

## Mejoras de Adivina el opening (#24–#33): hechas en la rama `mejoras-opening`

Pedidas el 29-12 tras jugar con amigos. Diseño: [specs/2026-12-29-mejoras-opening-design.md](specs/2026-12-29-mejoras-opening-design.md) · plan: [plans/2026-12-29-mejoras-opening.md](plans/2026-12-29-mejoras-opening.md).

- Las 10 tareas están hechas y revisadas, con revisión final de la rama, una tanda de arreglos y su revisión. Las issues #24–#33 están cerradas y en Hecho.
- **Pruebas al cierre:** `npm test` 396 ✅ · `npm run test:db` 51 ✅ · `npm run build` ✅ · prueba en Chrome con el emulador ✅.
- **Falta:** juntar la rama con main y publicar, con el visto bueno del usuario. No hace falta desplegar reglas.

Qué hay:
- **Catálogo por años:** `src/juego-opening/anios/AAAA.json` (2575 canciones de 714 animes, openings y endings, con vídeo) y `indice.json` para el recuento del formulario. Se regenera con `node herramientas/generar-openings.js`.
- **Crear sala:** años desde/hasta (1980–hoy), solo openings / openings y endings / solo endings, solo conocidos / todos, inicio desde el principio o al azar, y número de canciones. Muestra cuántos animes hay y no deja crear si no hay bastantes.
- **Variedad:** cada canción sale de una franquicia elegida al azar; se cuentan unas 20 por año (10 antes de 2000).
- **Saga:** acertar «JoJo» o «Attack on Titan» vale como anime aunque la canción sea de otra temporada.
- **Al revelar:** «Opening N» / «Ending N» y el vídeo de fondo sin sonido, oscurecido y sincronizado. Si el vídeo de AnimeThemes falla (pasa a menudo), no se muestra y ya está.
- **Modo escrita:** lo escrito se envía solo medio segundo antes del final; la cuenta va con la hora del servidor.
- **Jugar en esta pestaña:** desde el navegador de la pantalla, otra pestaña puede entrar como jugador con una identidad propia solo para esa sala.
- **Volumen:** barra en la pantalla de sala (80 por defecto, se recuerda). En iPhone/iPad no hace nada: Safari no deja cambiar el volumen.

Pendientes menores (aceptados en la revisión final):
- Con inicio al azar, más o menos 1 de cada 6 veces quedan menos de 10 s de canción al revelar.
- Si la pestaña de jugador está en la misma ventana que la pantalla, Chrome ralentiza la pantalla oculta: mejor otra ventana.
- Una sala creada antes de publicar hace la revancha con las opciones por defecto nuevas.
- Sin probar en iPhone/iPad: que la canción arranque (hay un aviso «Toca para activar el sonido» como respaldo).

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
  - **los años se eligen al crear la sala** (desde/hasta; antes eran épocas);
  - **el anfitrión juega desde otra pestaña** como un jugador más;
  - **vídeo de fondo al revelar**, sin sonido, mientras sigue el audio;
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

## Notas técnicas

- Las reglas de `acciones/*/datos` admiten `pos`, `acierto`, `uid`, `comoEquipo`, `carta`, `turno` y, desde la fase 2, `cancion`, `artista`, `anime`, `respuesta`, `parte` y `valor`.
- El juego se elige por `meta.juego`, con un adaptador en `src/online/juegos/` (`anio.js` y `opening.js`).
- El audio de un opening solo está en la partida privada del anfitrión, nunca en `publico`.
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
