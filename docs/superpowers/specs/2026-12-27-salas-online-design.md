# Salas online de juegos musicales — diseño

Fecha: 2026-12-27
Estado: aprobado con las respuestas del usuario a la revisión

## Intención

Hoy el proyecto es "¿De qué año es?": un juego de colocar canciones en una línea de tiempo, por equipos, en un solo dispositivo (`index.html`, `app.js`, `reglas.js`, `canciones.js`, publicado en GitHub Pages, sin servidor).

Se quiere convertir en una web de juegos musicales para jugar **con amigos**, en dos situaciones:

- **Tardes en Discord**: cada uno en su casa, todos en un canal de voz.
- **Tardes de juegos en casa de alguien**: todos en la misma habitación.

Quien organiza crea una sala y pasa un enlace; los demás entran desde el móvil. Habrá dos juegos: el del año (el que ya existe) y **Adivina el opening** (openings de anime con pulsador). El diseño debe seguir **Material 3** de Google.

Éxito: desde que alguien abre la web hasta que el grupo está jugando pasa menos de un minuto, sin cuentas ni instalaciones, y funciona igual en Discord que en el sofá.

## Objetivos, no objetivos, anti-objetivos

**Objetivos**
- Salas privadas a las que se entra con enlace o código corto, sin registro.
- Una "pantalla de sala" (portátil o tele) que pone la música y muestra el tablero; cada jugador usa su móvil como mando.
- Juego del año online, por equipos o en solitario.
- Juego Adivina el opening con pulsador y puntuación por partes.
- Listas de YouTube como fuente extra para el juego del año, con revisión y guardado.
- Rediseño completo en Material 3.

**No objetivos (por ahora)**
- Que la música suene en cada dispositivo sincronizada. Se deja la puerta abierta (ver "Preparado para el futuro").
- Spotify (descartado por el usuario).
- Chat, voz o vídeo dentro de la web: ya hablan por Discord o en persona.
- Emparejamiento con desconocidos, salas públicas, rankings globales.
- Cuentas de usuario, perfiles, historial entre partidas.
- App nativa.
- Que otra persona herede la sala si quien la lleva se va.
- Protección contra trampas: de momento no preocupa (decisión del usuario). Los móviles no muestran la respuesta en pantalla, pero no se oculta en los datos.

**Anti-objetivos (sería un fracaso aunque funcione)**
- Pedir registro o login a los jugadores.
- Que preparar una partida sea más lento que hoy.
- Copiar la marca, nombre o aspecto de juegos comerciales existentes: el juego del año mantiene su nombre y reglas propias.

## Restricciones

- Alojamiento: **GitHub Pages** (solo archivos estáticos). Lo dinámico va en **Firebase**.
- Interfaz en español.
- Las reglas del juego del año son las de `reglas.js` actual (fichas, retos, comprar carta, saltar canción, años repetidos valen a cualquier lado) y deben seguir cubiertas por `herramientas/probar-reglas.js` o su sucesor.
- Plan gratuito de Firebase (Spark): sin Cloud Functions. Todo lo que necesite lógica corre en el navegador de la pantalla de sala.
- La configuración de Firebase es pública en el cliente; la seguridad depende de las reglas de la base de datos.
- APIs externas llamadas desde el navegador: iTunes (audio del catálogo, como hoy), AnimeThemes (openings), YouTube (IFrame Player y Data API con clave restringida por dominio), MusicBrainz (año original; máximo ~1 petición/segundo y cabecera de identificación genérica).

## Enfoques considerados

Para las salas en tiempo real sobre GitHub Pages:

| Enfoque | A favor | En contra |
|---|---|---|
| **A. GitHub Pages + Firebase** (elegido) | Nada que mantener, gratis para grupos de amigos, guarda salas y listas, la pantalla de sala puede recuperarse tras recargar | Cuenta de Firebase y dependencia de un servicio externo |
| B. GitHub Pages + servidor propio pequeño (Cloudflare o similar) | Más control, guarda secretos, la partida sobrevive al cierre de la pantalla de sala | Más código y algo que desplegar y mantener; poca ganancia para el uso real |
| C. Conexión directa entre navegadores (WebRTC) | Sin cuentas ni coste | Falla en algunas redes, la sala muere si se cierra la pestaña, listas solo locales |

Elegido **A** por el usuario: mantiene GitHub Pages, no hay servidor que cuidar y permite guardar listas.

Dónde suena la música: se consideró sonar en cada dispositivo sincronizado (mejor sonido, pero complejo y con desfases de 1–2 s en YouTube) frente a sonar solo en la pantalla de sala. Elegido **solo en la pantalla de sala**; en Discord, quien organiza comparte esa pestaña con audio.

## Decisiones del usuario

1. Música solo en la pantalla de sala; en Discord se comparte pantalla con audio. Podría cambiar en el futuro.
2. Adivina el opening: openings de anime; el primero que pulsa responde; canción = 2 puntos, artista = 1, anime = 3.
3. Dos modos de respuesta en openings, elegibles al crear la sala: **hablada** (pensada para en persona) y **escrita** (pensada para Discord).
4. Juego del año: se puede jugar **por equipos o en solitario** en la misma sala.
5. Fuentes de canciones: catálogo actual, **AnimeThemes para los openings (fijo)**, listas de **YouTube**. **Spotify, fuera.**
6. Pantalla de revisión opcional al importar listas, y las listas revisadas se guardan.
7. Infraestructura: **Firebase + GitHub Pages**.
8. Orden de trabajo: (1) base + salas + juego del año, (2) Adivina el opening, (3) listas de YouTube.
9. Se mantiene **"Jugar aquí"**: el juego del año en un solo dispositivo, sin móviles, como hoy.
10. Quien organiza puede **llevar la sala desde su móvil** con un panel de anfitrión, además de jugar.
11. Las trampas no preocupan de momento.

## Diseño

### Papeles

- **Pantalla de sala (anfitrión)**: el navegador que crea la sala. Pone el audio, muestra tablero, marcador y código/QR para unirse, y **es la autoridad**: ejecuta las reglas, decide resultados y publica el estado visible. Quien lo maneja también puede jugar desde su móvil.
- **Jugador**: entra con el enlace desde el móvil, pone su nombre, y envía acciones ("elijo el hueco 3", "pulso", "mi respuesta es…"). Solo ve lo que le toca.
- **Mando de anfitrión**: el móvil de quien organiza, enlazado desde la pantalla de sala con un QR o enlace especial ("llevar la sala desde el móvil"). Tiene, además de su vista de jugador, un panel con las acciones de anfitrión: empezar, marcar ✓ de título/artista o por parte, "ver respuesta", cerrar retos, corregir respuestas escritas, pasar turno, jugar por un equipo ausente, expulsar. Esas acciones viajan como `acciones` de tipo anfitrión; la pantalla de sala solo las acepta si el `uid` está en `meta.mandos`. Todo lo que hace el mando también se puede hacer tocando la pantalla de sala.

### Jugar aquí (sin móviles)

El juego del año se puede jugar como hoy, en un solo dispositivo, sin sala ni Firebase: "Jugar aquí" en el inicio. Comparte `reglas.js` y los componentes de Material 3 con el modo online; la partida se guarda en `localStorage` como hoy.

### Flujo

1. Inicio: "Crear sala" o "Unirse con código".
2. Crear sala: elegir juego (año / opening), fuente de canciones y opciones del juego. Se genera un código de 4 letras y un enlace (`…/#/sala/ABCD`) con QR.
3. Unirse: abrir el enlace → nombre → (juego del año) elegir equipo existente o crear uno. El nombre e identidad se recuerdan en ese dispositivo para volver a entrar si se recarga.
4. Sala de espera en la pantalla de sala: lista de jugadores/equipos; botón "Empezar".
5. Partida → pantalla final → revancha o volver a la sala de espera con los mismos jugadores.

### Modelo de datos en Firebase (Realtime Database)

Se elige Realtime Database (no Firestore) por su baja latencia para el pulsador y por la presencia (`onDisconnect`). Identidad con **Firebase Anonymous Auth** (invisible para el usuario).

```
salas/{codigo}/
  meta:      { anfitrion: uid, mandos: { uid: true }, juego, opciones, creada, estado }
  jugadores/{uid}: { nombre, equipo, conectado }
  publico:   estado visible para todos (lo escribe solo el anfitrión)
  acciones/{pushId}: { uid, tipo, datos, hora: serverTimestamp }  (escriben los jugadores)
privado/{codigo}: estado completo con respuestas y mazo (solo lo lee/escribe el anfitrión)
listas/{id}: listas importadas y revisadas
```

- El anfitrión escucha `acciones`, aplica las reglas, actualiza `publico` y `privado`, y borra las acciones procesadas.
- Los móviles no muestran año, título, artista ni anime de la canción que suena hasta que se revela. Como las trampas no preocupan de momento, no hace falta ocultarlo también en los datos.
- Reglas de seguridad: solo `meta.anfitrion` escribe `publico`, `meta` y `privado`; cada jugador solo escribe su propio nodo en `jugadores` y acciones con su `uid`.
- Si la pantalla de sala se recarga, recupera la partida desde `privado`.

### Desconexiones y llegadas tarde (llamada de diseño)

- La partida nunca se queda parada esperando a alguien. Si le toca a un equipo sin nadie conectado, el anfitrión (pantalla o mando) puede jugar por él o pasar turno.
- Se puede entrar con la partida empezada: en el juego del año, a un equipo existente o nuevo; en openings, como jugador nuevo con 0 puntos.
- Un jugador que recarga o vuelve tras dormirse el móvil recupera su sitio (misma identidad anónima en ese dispositivo).

### Juego del año (fase 1)

- Mismas reglas que hoy (`reglas.js`), adaptadas a equipos con varios jugadores: cualquiera del equipo en turno elige hueco y confirma; gana la primera confirmación. Retos igual: cualquiera del equipo retador puede pedir el reto.
- Un equipo con un único jugador es juego en solitario; no hay modo aparte.
- "¿Dijo bien título y artista?" lo marca la pantalla de sala, como hoy.
- Audio: catálogo actual vía iTunes, en la pantalla de sala.
- Móvil del jugador: su línea (o la de su equipo), botón de hueco cuando es su turno, botón de retar con fichas, fichas disponibles.

### Adivina el opening (fase 2)

- Canciones de **AnimeThemes** (openings: título de canción, artistas, anime, audio). Opciones al crear la sala: número de canciones (por defecto 15) y modo de respuesta.
- Ronda: suena el opening en la pantalla de sala → los jugadores pulsan en el móvil → gana el turno la pulsación con menor `serverTimestamp` → la música se pausa y se muestra quién pulsó.
- Puntos: canción 2, artista 1, anime 3 (máximo 6 por canción). Juego individual (cada móvil es un jugador).
- Fallo total: el pulsador se reabre para el resto, la música sigue, y quien falló no puede volver a pulsar en esa canción.
- Acierto parcial: los demás pueden rebotar las partes que falten (propuesta; se puede quitar si complica).
- Modo **hablada**: el jugador dice la respuesta en voz alta; la pantalla de sala muestra la solución solo al tocar "ver respuesta" y quien la lleva marca ✓ por parte.
- Modo **escrita**: el jugador escribe en su móvil con sugerencias de autocompletado (títulos, artistas, animes conocidos); la pantalla de sala corrige sola tolerando mayúsculas, tildes y faltas pequeñas, y acepta nombres alternativos del anime (romaji, inglés…) que dé AnimeThemes. Quien lleva la sala puede corregir a mano.
- Fin tras N canciones; gana quien más puntos tenga.

### Listas de YouTube (fase 3)

- Quien crea la sala pega el enlace de una lista de YouTube. Se usa solo para el juego del año (los openings salen siempre de AnimeThemes).
- Se leen los vídeos con la YouTube Data API; título y artista se deducen del nombre del vídeo; el año original se busca en MusicBrainz.
- Pantalla de revisión opcional: lista de canciones con año, título y artista editables, quitar canciones, o "jugar ya".
- Las listas revisadas se guardan en `listas/` para reutilizarlas (llamada de diseño): cada lista tiene un código para compartirla; cualquiera con el código la puede usar y solo quien la creó la puede editar. El navegador recuerda los códigos de las listas que ha usado.
- Audio: el propio vídeo, en un reproductor de YouTube en la pantalla de sala, tapado o fuera de vista para no revelar el título.

### Diseño visual

- **Material 3** con los componentes oficiales **Material Web** (`@material/web`) y colores generados con `@material/material-color-utilities` a partir de un color base. Si un componente se queda corto (Material Web está en modo mantenimiento), se hace a mano siguiendo las pautas de Material 3.
- Tema claro y oscuro según el sistema.
- La pantalla de sala, pensada para verse de lejos o por pantalla compartida: texto grande, código/QR siempre visible en la sala de espera.
- El móvil, pensado para una mano: botones grandes, el pulsador ocupando media pantalla.
- Al implementar se usará la guía `frontend-design` para que no quede genérico.

### Herramientas y despliegue

- Se pasa el proyecto a **Vite** (módulos ES, dependencias npm). Despliegue automático a GitHub Pages con GitHub Actions al hacer push a `main`.
- Se deja de dar soporte a abrir `index.html` con doble clic (`file://`).
- `reglas.js` sigue siendo lógica pura, sin pantalla ni Firebase, con pruebas en Node.

### Preparado para el futuro

Para que más adelante el audio pueda sonar en cada móvil, `publico` incluye `reproduciendo: { fuente, id, inicio: serverTimestamp, pausado }` aunque hoy solo lo use la pantalla de sala. Si algún día preocupan las trampas, habrá que revisar esto, porque el `id` permite buscar la respuesta.

## Lo que queda para quien construya

Decisiones del constructor, marcadas como tales:

- (Llamada de diseño) Color base del tema: el azul actual `#20307a`.
- (Llamada de diseño) Limpieza de salas viejas sin Cloud Functions: al crear una sala, el cliente borra las salas del mismo anfitrión con más de 24 h; además una regla impide escribir en salas de más de 24 h.
- Estructura de carpetas, enrutado por hash, librería de QR, algoritmo de comparación tolerante de respuestas.
- Qué fragmento del opening suena y cuánto dura (por defecto: desde el principio, hasta que alguien pulse o un máximo de ~30 s).
- Cómo filtrar AnimeThemes para que salgan openings conocidos (por popularidad o por años) en vez de cualquiera.
- Límite de jugadores por sala (sugerido: 12).
