# Mejoras de Adivina el opening tras la primera partida

Fecha: 29-12-2026. Se hace antes de la fase 3 (YouTube). Parte del diseño general ([2026-12-27-salas-online-design.md](2026-12-27-salas-online-design.md)) y de lo que construyó la fase 2.

## Por qué

El usuario jugó con sus amigos, por Discord y en persona, y salieron cinco cosas:

- **Variedad:** el catálogo (618 openings de los animes más populares) se queda corto.
- **Años:** las épocas fijas son poco personalizables.
- **Respuesta escrita:** si se acaba el tiempo con la respuesta escrita pero sin enviar, se pierde.
- **Anfitrión:** no puede jugar desde su ordenador sin abrir una pestaña de incógnito.
- **Sagas:** «JoJo» o «Monogatari» no valen para una parte concreta de la saga.

También quiere:
- endings, además de openings;
- un modo en que la canción empieza en un punto al azar;
- ver el vídeo del opening de fondo al revelar.

Las ideas de variedad, tipos de canción y punto al azar vienen de AnimeMusicQuiz. De su web solo se pudo leer la portada; lo demás pide cuenta.

**El éxito:** una tarde de juego con más canciones distintas, que se adapta a lo que el grupo conoce y que se ve mejor al revelar.

## Objetivos

1. **Catálogo más grande:**
   - los 20 animes más populares de cada año desde 2000, y los 10 más populares de cada año entre 1980 y 1999;
   - todos los openings de cada anime, no solo 2;
   - también sus endings.
2. **Al crear la sala, nuevos selectores:**
   - **Años**, «desde» y «hasta», entre 1980 y el año actual. Sustituye a las épocas.
   - **Canciones**: «Solo openings», «Openings y endings» o «Solo endings».
   - **Popularidad**: «Solo conocidos» o «Todos».
   - **Inicio**: «Desde el principio» o «En un punto al azar».
3. **Modo escrita:** al acabarse los 20 s, lo escrito se envía solo.
4. **Anfitrión jugador:** desde otra pestaña del mismo navegador, el anfitrión entra como un jugador más.
5. **Sagas:** el nombre de la saga cuenta como acierto del anime. Por ejemplo, «JoJo» vale para «JoJo no Kimyou na Bouken Part 4».
6. **Al revelar**, la pantalla de sala pone el vídeo del opening o ending de fondo, sin sonido y sincronizado con el audio, que sigue sonando.
7. **Barra de volumen en la pantalla de sala**, en los dos juegos (ver «Barra de volumen»).

## Fuera de alcance

- Importar listas de MyAnimeList o AniList, o filtrar por dificultad según cuánta gente acierta: AnimeMusicQuiz lo tiene, pero aquí no se pide.
- Canciones «insert».
- Puntos por acertar si es opening o ending.
- Vídeo en los móviles.
- Protección contra trampas, que sigue sin ser prioridad.

## Lo que no debe pasar

- **Nada destripa la respuesta antes de revelar.**
  - El vídeo no se descarga antes de revelar.
  - Ni el vídeo ni el punto de inicio van en `publico`, como ya pasa con el audio (P11).
  - El nombre de la saga no aparece en ningún sitio antes de revelar.
- **Nada de lo que ya funciona empeora:**
  - el juego del año;
  - las salas, reconexiones y revanchas;
  - los modos hablada y escrita.
- **La identidad del anfitrión no se toca.** La pestaña de la pantalla de sala nunca pierde ni cambia su identidad porque otra pestaña entre a jugar. Si la perdiera, perdería la sala.
- **El móvil no descarga el catálogo entero para las sugerencias** si la sala solo usa unos años.

## Decisiones tomadas por el usuario

- **Anfitrión jugador:** desde otra pestaña, como un jugador más. Se acepta que, si cierra esa pestaña, vuelve a entrar como jugador nuevo y pierde los puntos.
- **Vídeo al revelar:** de fondo, sin sonido, mientras el audio sigue (opción A). La opción B, en la que el vídeo sustituye al audio y la música se corta mientras carga, se descartó.
- **Popularidad:** sí al selector «Solo conocidos / Todos».
- **Tamaño del catálogo:** 20 animes por año desde 2000 y 10 antes, con más de 2 openings por anime.
- **Endings:** un selector de tres opciones: solo openings, openings y endings, o solo endings.
- **Inicio en un punto al azar:** sí, como opción al crear la sala.
- **Barra de volumen en la pantalla de sala.**

## Decisiones del diseño

Las marcadas con *(propuesta)* las ha tomado quien escribe el diseño, y el usuario puede cambiarlas.

### Catálogo

- **Generador:** se amplía el que ya existe (`herramientas/generar-openings.js` y `openings-datos.js`). Usa la popularidad de AniList y las rutas `/_next/data` de la web de AnimeThemes, con su caché.
  - Pasa a 20 animes por año desde 2000 y 10 antes.
  - Toma todos los temas de tipo OP y ED, sin grupos.
- **Campos nuevos de cada canción:**
  - `tipo`: `'OP'` o `'ED'`.
  - `video`: el nombre del archivo `.webm` del mismo tema, en `v.animethemes.moe`.
  - `saga`: la lista de nombres de la saga (ver «Sagas»), solo si hay alguno distinto del nombre del anime.
  - `puesto`: el puesto del anime por popularidad en su año, empezando por 1.
- **«Conocidos»** *(propuesta)*: los animes con `puesto` ≤ 12 desde 2000 y ≤ 8 antes. Así «Solo conocidos» es más o menos el catálogo de hoy, que funcionó bien.
- **Carga por años:** el catálogo se parte en un archivo por año y solo se cargan los del rango elegido.
  - Es carga diferida, como ahora.
  - La pantalla de sala carga el rango al repartir; el móvil lo carga solo en modo escrita, para las sugerencias.
  - El total calculado está entre 3.000 y 5.000 canciones.
- **Comprobación de audio y vídeo:** cada URL nueva se comprueba en un navegador real, con `loadedmetadata`, como en la fase 2, y las entradas rotas se quitan.
  - Fuera del navegador, `a.animethemes.moe` devuelve 403.
  - `video` sale de la misma entrada de vídeo que el audio, así que los dos comparten la misma línea de tiempo.
  - La caché del generador ya tiene 648 páginas de anime con los endings y los `.webm`; solo hay que pedir los animes nuevos.
  - Si el vídeo falla pero el audio no, la canción se queda sin `video`.
- **Qué cuenta como anime del catálogo** *(propuesta)*: un anime entra en los 20 (o 10) de su año si tiene al menos una canción válida de cualquier tipo. `puesto` es su posición entre los que han entrado, no el puesto bruto de AniList. Así «Solo conocidos» se parece de verdad al catálogo de hoy.
- **Mazo:** sigue habiendo como mucho una canción por franquicia y partida, y nunca la misma canción dos veces. Ahora se filtra por años, tipo y popularidad.
- **Reparto equilibrado** *(propuesta)*: el mazo elige primero la franquicia, todas con la misma probabilidad, y después una de sus canciones.
  - Con todos los OP y ED, Naruto tiene unas 119 canciones y Conan 79, frente a las 2–5 de la mayoría.
  - Si se barajan las canciones, como hoy, esas franquicias saldrían en casi todas las partidas, que es lo contrario de la variedad.
- **Índice pequeño para el formulario:** el generador escribe un resumen con las franquicias de cada año por tipo y popularidad. Con él, el formulario de crear sala cuenta lo que hay sin descargar el catálogo.

### Opciones de la sala

- **Lo que se guarda:** `meta.opciones` guarda `desde`, `hasta`, `tipos` (`'op'`, `'op-ed'` o `'ed'`), `popularidad` (`'conocidos'` o `'todos'`) e `inicio` (`'principio'` o `'azar'`), junto a `canciones` y `modo`. Sustituyen a `epoca`.
- **Valores por defecto** *(propuesta)*: 2000–año actual, solo openings, solo conocidos y desde el principio. Así una sala creada sin tocar nada se parece a la de hoy.
- **Validación:**
  - Si «desde» es mayor que «hasta», se intercambian.
  - El formulario dice cuántos animes distintos hay con lo elegido, por ejemplo «Hay 46 animes con esta selección». Cuenta franquicias distintas, filtradas por años, tipo y popularidad, porque cada partida lleva como mucho una canción de cada franquicia.
  - Si son menos que las canciones de la partida, no deja crear la sala y lo explica *(propuesta)*.
- **Reglas de Firebase:** ya aceptan estos campos sin cambios. `meta.opciones.$otro` admite cualquier número, booleano o texto de hasta 20 caracteres. Basta con añadir una prueba en el emulador que lo confirme.
- **La pantalla de sala y la sala de espera** muestran el resumen de las opciones, por ejemplo «10 canciones · Respuesta escrita · 2005–2015 · Openings y endings · Conocidos · Inicio al azar».

### Inicio en un punto al azar

- **Sorteo:** al repartir cada canción, el anfitrión sortea `inicio` entre 0 y 1 y lo guarda en `g.actual`. Nunca va en `publico`.
- **Reproducción:** la pantalla, cuando conoce la duración del audio, empieza en `inicio × max(0, duración − 30 s)`. Al recargar la pantalla, la canción vuelve al mismo punto.
- **Corte de 30 s:** se cuenta desde el punto de inicio, no desde el segundo 0. El código de hoy corta al llegar al segundo 30 del audio, así que hay que cambiarlo.

### Endings

- **Al revelar**, la pantalla y los móviles indican el tipo y el número, por ejemplo «Opening 2» o «Ending 1».
- **Nombre del juego:** se sigue llamando «Adivina el opening» *(propuesta)*. El selector de canciones deja claro que puede haber endings.
- **Las partes y los puntos no cambian:** canción 2, artista 1 y anime 3.

### Vídeo al revelar (solo en la pantalla de sala)

- **Al pasar a `revelada`**, la pantalla crea un vídeo sin sonido con `g.actual.video`:
  - empieza en el punto actual del audio;
  - aparece con un fundido cuando empieza a reproducirse, de fondo, oscurecido para que la solución se lea bien;
  - si se desfasa más de 0,3 s del audio, se corrige.
- **Si falla o tarda**, no se muestra y no pasa nada más.
- **Al pasar a la siguiente canción, al llegar al final o al salir:** se quita el vídeo y se corta la descarga (`removeAttribute('src')` y `load()`).
- **Antes de `revelada`**, el vídeo nunca se carga.

### Respuesta escrita al acabarse el tiempo

- **La cuenta atrás va contra el límite del anfitrión** *(propuesta)*: el móvil cuenta hasta `turno.limite` usando la diferencia con la hora del servidor (`ahoraServidor`), no desde que aparece el formulario.
  - Si contara desde que aparece el formulario, el envío automático llegaría tarde con una conexión lenta: habría que sumar el viaje del aviso de turno y el de la respuesta.
  - Esto sustituye la cuenta local que se decidió en la fase 2.
- **Al llegar a 0,5 s del límite:**
  - si hay algo escrito en algún campo, el móvil envía `responder` con lo escrito, una sola vez y con el candado de siempre;
  - si todo está vacío, no se envía nada y el anfitrión lo da por fallo, como hoy.
- **El margen del anfitrión** (el límite más 1,5 s) cubre lo que tarda en llegar.
- **El formulario se desactiva** al enviarse.

### El anfitrión juega desde otra pestaña

Cómo funciona hoy:
- Todas las pestañas del mismo navegador comparten una identidad anónima.
- El enlace de la sala (`#/sala/CODIGO`) es el mismo para la pantalla y para los jugadores. El papel se decide por la identidad: la del anfitrión ve la pantalla.
- Si una segunda pestaña del anfitrión abre la sala, ve el aviso de «otra pestaña» con «Usar esta pestaña».

Qué se añade:
- En ese aviso, un botón **«Jugar en esta pestaña»**.
- Al pulsarlo, la pestaña pasa a una identidad anónima propia de la pestaña. Se guarda en `sessionStorage`, de modo que dura mientras la pestaña esté abierta y aguanta recargas.
- Con esa identidad entra como jugador: pone su nombre, se une y juega.
- Se recuerda en esa pestaña que es «jugador de la sala CODIGO», para que al recargar no vuelva a ser pantalla.

Restricción técnica:
- Nunca se cierra la sesión ni se cambia dónde se guarda la identidad que comparten las pestañas, porque eso le quitaría la sala a la pantalla.
- La forma prevista es una segunda app de Firebase con su propio Auth, con persistencia de sesión, y su propia base de datos, usada en esa pestaña para todo.

Vale para los dos juegos, el del año y el del opening *(propuesta)*: es el mismo mecanismo de sala.

**Alcance de la identidad propia** *(propuesta)*: solo vale para esa sala.
- Si la pestaña sale de la sala («Volver al inicio», crear otra sala o unirse a otra), vuelve a la identidad compartida del navegador. Por ejemplo, se recarga la página sin la marca de jugador.
- Así, una sala creada desde esa pestaña nunca tiene un anfitrión cuya identidad muere al cerrarla.

### Sagas

- **Corrección:** al corregir el anime, `saga` se suma a los candidatos, igual que el nombre en inglés y los sinónimos.
- **De dónde sale la saga:** del título de la serie en AnimeThemes, `series.nodes[0].title.romaji`. Ejemplos: «JoJo's Bizarre Adventure», «Mobile Suit Gundam», «Monogatari», «Fate».
- **Formas cortas** *(propuesta)*: el título completo no basta, porque «JoJo» no se parece lo bastante a «JoJo's Bizarre Adventure».
  - El generador añade las formas cortas obvias, como el texto antes de «'s» o antes de «:».
  - También añade una lista pequeña escrita a mano, en el generador, con los alias de las sagas grandes: «JoJo», «Gundam» y las que salgan al revisar el catálogo.
  - Todo se guarda en `saga` como lista.
- **Sugerencias:** las del modo escrita incluyen los nombres de saga.
- **Rango de las sugerencias** *(propuesta)*: cubren todo el rango de años, sin filtrar por tipo ni popularidad. Si se filtraran, la lista misma daría pistas.
- **Riesgo aceptado:** una saga amplia, como «Fate», acierta cualquier parte de esa saga. Es lo que se pide. La regla de que, si hay números, tienen que coincidir sigue igual.

### Barra de volumen

- **Dónde:** solo en la pantalla de sala, que es la única que suena, en los dos juegos. Los móviles y el mando no la llevan.
- **Cómo es:** un `md-slider` de Material 3, con un icono de altavoz y el nombre accesible «Volumen». Va de 0 a 100 y por defecto está en 80.
- **Qué controla:** la música de la pantalla, que es el `<audio>` de `src/ui/reproductor.js`. El vídeo de fondo va sin sonido.
- **Cuándo cambia:** al momento, a mitad de canción y sin reiniciarla.
- **Dónde se guarda:** en `localStorage` (`hits:volumen`). Aguanta recargas y salas nuevas.
- **Qué no hace:** no cambia ninguna regla del juego y nunca pasa por Firebase.

## Enfoques considerados

- **Vídeo:**
  - A: vídeo de fondo sin sonido mientras sigue el audio. **Elegido.**
  - B: el vídeo sustituye al audio; es más simple, pero la música se corta mientras carga un archivo de 20–40 MB.
- **Anfitrión jugador:**
  - A: otra pestaña como un jugador más. **Elegido.**
  - B: jugar en la propia pantalla con una tecla; en modo escrita se vería lo que escribe en la pantalla compartida.
- **Carga del catálogo:**
  - Un solo archivo de unos 500 kB comprimidos, que también descargaría el móvil.
  - Un archivo por año, cargando solo el rango elegido. **Elegido** *(propuesta)*.
- **Catálogo:**
  - Seguir con el catálogo fijo y comprobado. **Elegido.**
  - Consultar la API de AnimeThemes durante la partida: sigue bloqueada (Cloudflare y CORS).

## Lo que queda para quien lo construya

- El orden de las tareas, el formato exacto de los archivos por año y cómo se cargan con Vite.
- El aspecto de los selectores de años, con Material 3 y el estilo de la web.
- Cómo se conecta la segunda identidad con `src/online/firebase.js` y `repo.js`.
- Si hace falta tocar las reglas de Firebase, y sus pruebas.
- Pruebas que hay que cubrir:
  - el mazo con los filtros nuevos;
  - el cálculo del punto de inicio;
  - el envío automático a los 0 s;
  - la saga en los candidatos;
  - que `publico` no lleva ni `video` ni `inicio`;
  - que la pestaña de jugador no toca la identidad de la pantalla.
