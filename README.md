# xlnetsUtils

Extensión de Chrome y Edge con utilidades para la autenticación en XLNetS.

<img width="600" height="440" alt="Lista de usuarios de xlnetsUtils" src="docs/popup.png" />

## Características

- **Desactiva la autenticación WIA** en los entornos de desarrollo (DES) y pruebas (PRU), y salta la página informativa de XLNetS.
- **Lista de usuarios** con descripción opcional y entorno (DES, PRU o todos).
- **Inicio de sesión con un clic**: rellena usuario y contraseña tal cual, en mayúsculas o en minúsculas, y pulsa "Aceptar". Si la pestaña no tiene el formulario de login, te avisa.
- **Buscador** y **filtro por entorno**. Al abrir la extensión sobre una página de DES o PRU se filtra sola por ese entorno.
- **Favoritos** arriba y **orden** a tu gusto: arrastra los usuarios o usa Alt + flechas.
- **Editar** usuarios, **eliminar** con confirmación y aviso de **duplicados**.
- **Atajo de teclado**: `Alt+Shift+L` inicia sesión con el último usuario usado (y `Alt+Shift+U` abre la lista). Se pueden cambiar en `chrome://extensions/shortcuts`.
- **Contraseña maestra opcional**: cifra la lista (AES-GCM, clave derivada con PBKDF2) y se pide una vez por sesión del navegador.
- **Importar / exportar** en JSON, opcionalmente cifrado con contraseña. Al importar puedes **fusionar** (añade los nuevos y actualiza contraseñas) o **reemplazar** la lista.
- En **castellano y euskera** según el idioma del navegador, con **modo oscuro** automático.
- Sin dependencias externas: no carga nada de internet.

## Instalación

### Chrome

1. Descarga [xlnetsUtils.zip](https://github.com/jalvarez1983/xlnetsUtils/releases/latest/download/xlnetsUtils.zip) (última versión) y descomprímelo.
2. Abre Chrome y ve a `chrome://extensions/`.
3. Activa el "Modo de desarrollador" (arriba a la derecha).
4. Pulsa "Cargar extensión sin empaquetar" y elige la carpeta `xlnetsUtils` (la que contiene `manifest.json`).
5. En los detalles de la extensión, activa "Permitir en incógnito".
6. Ancla la extensión para tenerla siempre visible en la barra de herramientas.

### Edge

1. Descarga [xlnetsUtils.zip](https://github.com/jalvarez1983/xlnetsUtils/releases/latest/download/xlnetsUtils.zip) (última versión) y descomprímelo.
2. Abre Edge y ve a `edge://extensions/`.
3. Activa el "Modo para desarrolladores" (panel izquierdo).
4. Pulsa "Cargar desempaquetada" y elige la carpeta `xlnetsUtils` (la que contiene `manifest.json`).
5. En los detalles de la extensión, activa "Permitir en InPrivate".
6. Ancla la extensión para tenerla siempre visible en la barra de herramientas.

### Actualizar desde la versión 3.0

Sustituye la carpeta por la nueva y pulsa el botón de recargar de la extensión en `chrome://extensions/`. La primera vez que abras la lista, los usuarios guardados por la versión anterior se trasladan solos al nuevo almacenamiento.

## Uso

1. Pulsa el icono de la extensión (o `Alt+Shift+U`) para abrir la lista.
2. En la página de login de XLNetS, pulsa **Original**, **MAYÚS.** o **minús.** en el usuario que quieras.
3. **Añadir usuario** abre el formulario: usuario, contraseña, descripción y entorno. Pulsa Enter para guardar.
4. **Importar / Exportar** descarga la lista en JSON (cifrada si marcas la casilla) o carga una existente.
5. **Seguridad** activa, cambia o quita la contraseña maestra. El candado de la cabecera bloquea la lista al momento.
6. `/` o `Ctrl+F` llevan al buscador.

### Formato del JSON

La exportación sin cifrar es una lista, compatible con versiones anteriores:

```json
[{ "username": "usuario1", "password": "…", "alias": "Administrador", "env": "des", "favorite": true }]
```

`alias`, `env` (`"des"`, `"pru"` o `""` para todos) y `favorite` son opcionales: los ficheros antiguos con solo `username` y `password` se siguen importando.

## Seguridad y privacidad

- Los usuarios se guardan solo en tu navegador (`chrome.storage.local`). La extensión no envía datos a ningún sitio. Ver [PRIVACY.md](PRIVACY.md).
- Sin contraseña maestra, las contraseñas se guardan sin cifrar en el perfil del navegador. Con ella se guardan cifradas y la clave de la sesión solo vive en memoria hasta que cierras el navegador.
- La extensión solo actúa por su cuenta en `*.euskalsarea.eus` y `*.euskadi.eus`. En otras páginas solo rellena el login cuando tú pulsas un usuario o el atajo.

## Desarrollo

Requiere Node.js 20.19 o superior en la rama 20, o 22.13 o superior (lo que pide ESLint 10).

```bash
npm install
```

```bash
npm run check
```

`npm run check` ejecuta ESLint, Prettier, las pruebas unitarias y las pruebas end-to-end, que cargan la extensión real en Chromium con páginas de XLNetS simuladas (la primera vez puede hacer falta `npx playwright install chromium`).

| Qué                               | Dónde                                          |
| --------------------------------- | ---------------------------------------------- |
| Manifest, permisos y atajos       | `xlnetsUtils/manifest.json`                    |
| Ajustes automáticos de la página  | `xlnetsUtils/content.js`                       |
| Atajo de teclado (service worker) | `xlnetsUtils/background.js`, `lib/shortcut.js` |
| Interfaz                          | `xlnetsUtils/popup.*`                          |
| Almacenamiento y cifrado          | `xlnetsUtils/lib/storage.js`, `lib/crypto.js`  |
| Lógica de la lista (sin Chrome)   | `xlnetsUtils/lib/users.js`                     |
| Textos (castellano y euskera)     | `xlnetsUtils/_locales/<idioma>/messages.json`  |

### Publicar una versión

1. Sube `version` en `xlnetsUtils/manifest.json` (y en `package.json`) y añade la entrada en [CHANGELOG.md](CHANGELOG.md).
2. Crea y sube la etiqueta: `git tag v3.1.0 && git push origin v3.1.0`.
3. La GitHub Action **Release** genera `xlnetsUtils.zip` y lo publica; el enlace de descarga del README apunta siempre a la última.

Para publicarla en la Chrome Web Store o en Edge Add-ons (y que se actualice sola), ver [docs/PUBLICAR.md](docs/PUBLICAR.md).

## Contribuciones

Si quieres mejorar la extensión o tienes sugerencias, haz un fork y envía un pull request. Cualquier contribución es bienvenida.

## Licencia

[MIT](LICENSE)
