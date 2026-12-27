# Guía: dejar Firebase listo para las salas online

Esta guía cuenta cómo preparar Firebase para que funcionen **Crear sala** y **Unirse**. Lleva unos 15 minutos. "Jugar aquí" funciona sin nada de esto.

Lo que necesitas:
- una cuenta de Google;
- Node instalado y `npm install` hecho en el proyecto;
- Java 21 instalado, que solo hace falta para las pruebas con el emulador.

Todo cabe en el plan gratuito, **Spark**. No hace falta tarjeta.

---

## 1. Crear el proyecto

1. Entra en <https://console.firebase.google.com> y pulsa **Crear un proyecto**.
2. Ponle un nombre, por ejemplo `hits-teams`. Firebase te propondrá un **ID de proyecto**, como `hits-teams-1a2b3`. Apúntalo, porque se usa más abajo.
3. Google Analytics: **desactívalo**, no hace falta.
4. Pulsa **Crear proyecto** y espera a que termine.

## 2. Activar Realtime Database

1. En el menú de la izquierda: **Compilación → Realtime Database → Crear base de datos**.
2. Ubicación: **Bélgica (europe-west1)**.
3. Reglas de seguridad: elige **Empezar en modo bloqueado**. Las reglas buenas se suben en el paso 6.
4. Cuando esté creada, copia la URL que aparece arriba, que tiene esta forma:
   `https://TU-ID-default-rtdb.europe-west1.firebasedatabase.app`

## 3. Activar el inicio de sesión anónimo

Los jugadores entran sin registrarse. Firebase les da un identificador anónimo que se conserva en ese navegador.

1. **Compilación → Authentication → Comenzar**.
2. Pestaña **Método de acceso → Anónimo → Habilitar → Guardar**.

## 4. Autorizar el dominio de GitHub Pages

1. En **Authentication → Configuración → Dominios autorizados**, pulsa **Agregar dominio**.
2. Añade `guillepr2407.github.io`.

`localhost` ya viene autorizado, y es el que se usa al probar con `npm run dev`.

## 5. Registrar la app web y copiar la configuración

1. Pulsa el engranaje ⚙ junto a "Descripción general del proyecto" y entra en **Configuración del proyecto**.
2. En **Tus apps**, pulsa el icono **`</>`** (Web).
3. Ponle un apodo (`hits-teams-web`). **No** marques Firebase Hosting, porque la web se publica en GitHub Pages. Pulsa **Registrar app**.
4. Firebase te enseña un bloque `const firebaseConfig = { ... }`. Copia esos valores en **`src/online/config.js`**, sustituyendo los de relleno:

   ```js
   export const firebaseConfig = {
     apiKey: '...',
     authDomain: 'TU-ID.firebaseapp.com',
     databaseURL: 'https://TU-ID-default-rtdb.europe-west1.firebasedatabase.app',
     projectId: 'TU-ID',
     appId: '...',
   };
   ```

   Si Firebase no muestra `databaseURL`, usa la URL que copiaste en el paso 2.

   > Esta configuración **es pública por diseño**: va dentro de la web y cualquiera puede verla. Lo que protege los datos son las reglas de `database.rules.json`, que se suben en el paso siguiente. No hace falta ocultarla.

5. En **`.firebaserc`**, cambia el proyecto por defecto por tu ID:

   ```json
   { "projects": { "default": "TU-ID" } }
   ```

   Las pruebas siguen usando el proyecto ficticio `demo-hits-teams`, porque está fijado en el script `test:db`. Cambiar el proyecto por defecto no les afecta.

## 6. Subir las reglas de seguridad

Desde la carpeta del proyecto:

```bash
npx firebase login                       # abre el navegador; entra con tu cuenta de Google
npx firebase deploy --only database      # sube database.rules.json a tu proyecto
```

Debe terminar con `Deploy complete!`. Para comprobarlo, en la consola entra en **Realtime Database → pestaña Reglas**: verás las mismas reglas que hay en `database.rules.json`.

**Cada vez que cambien las reglas** (por ejemplo, en la fase 2), hay que repetir este `deploy`.

Antes de subirlas puedes probarlas en local con el emulador:

```bash
npm run test:db
```

Si da error de Java, abre una terminal nueva después de instalarlo, o añade `C:\Program Files\Eclipse Adoptium\jdk-21...\bin` al PATH.

## 7. GitHub Pages con Actions (solo una vez)

En GitHub, entra en el repositorio **hits-teams**, luego en **Settings → Pages → Build and deployment → Source** y elige **GitHub Actions**.

A partir de entonces, cada push a `main` pasa las pruebas, compila y publica en <https://guillepr2407.github.io/hits-teams/>.

## 8. Probarlo

1. Haz commit de `src/online/config.js` y `.firebaserc` y súbelo a `main`, o prueba antes en local con `npm run dev -- --host`.
2. En el portátil, abre la web y pulsa **Crear sala**.
3. Con el móvil, entra con el código o el enlace y pon un nombre.
4. Recarga el móvil: debe entrar directamente, conservando el nombre.

> Al probar en local desde el móvil por la IP del portátil (`http://192.168.x.x:5173`), **crear** la sala falla, porque el navegador exige https para generar el token del mando. Crea la sala desde el propio portátil (`localhost`) y únete con el móvil.

## Para probar sin proyecto real

`npm run dev:emulador` arranca la web contra los emuladores locales. Antes, en otra terminal:

```bash
npx firebase emulators:start --only database,auth --project demo-hits-teams
```

Así solo funciona en este ordenador, porque los emuladores escuchan en `127.0.0.1`.

## Límites del plan gratuito (Spark)

- **100 conexiones simultáneas** a la base de datos: de sobra para varias salas de amigos a la vez.
- **1 GB** de datos guardados y **10 GB al mes** de descarga.
- Las salas caducan a las 24 h. Las reglas permiten reutilizar sus códigos, y la limpieza automática de salas viejas llega con la tarea 14 de la fase 1.

## Si algo falla

| Síntoma | Causa probable |
|---|---|
| `auth/operation-not-allowed` en la consola del navegador | El acceso anónimo no está habilitado (paso 3) |
| `auth/unauthorized-domain` | Falta `guillepr2407.github.io` en dominios autorizados (paso 4) |
| `PERMISSION_DENIED` al crear o unirse | Las reglas no se han subido (paso 6), o `databaseURL` apunta a otra base de datos |
| La sala se queda en "Abriendo la sala…" | `databaseURL` mal copiada (revisa la región `europe-west1`) |
| La web de GitHub Pages no se actualiza | Pages no está en "GitHub Actions" (paso 7), o la acción ha fallado (pestaña **Actions**) |
