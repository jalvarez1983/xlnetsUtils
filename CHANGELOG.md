# Cambios

## 3.2.0

- **Firefox** (128 o superior) con el mismo código: el manifest declara el fondo como service worker (Chrome, Edge) y como script (Firefox), con identificador de Firefox y actualizaciones automáticas desde las releases de GitHub.
- La extensión usa la API `browser` en Firefox y `chrome` en Chrome y Edge (`lib/browser.js`).
- En Firefox, Importar / Exportar se abre en una pestaña, porque el selector de ficheros cierra el popup.
- Aviso en el popup, con botón para concederlo, si falta el acceso a los dominios de XLNetS (Firefox permite retirarlo).
- Release: firma el `.xpi` con Mozilla (no listado) y publica `updates.json`. CI: valida con `web-ext lint` y deja el `.xpi` sin firmar como artefacto.
- Documentada la versión mínima real de Node.js para desarrollar (20.19 / 22.13).
- Pruebas end-to-end más estables: esperan a que el popup se pinte tras recargarlo.

## 3.1.0

### Seguridad y permisos

- Los ajustes automáticos de la página de login (desactivar WIA y saltar la página informativa) se hacen con un content script limitado a `*.euskalsarea.eus` y `*.euskadi.eus`, en lugar de inyectar código en cada pestaña cada vez que cambiaba.
- Permisos reducidos a `activeTab`, `scripting` y `storage`. Se han quitado el acceso a todas las webs y a `file://`, `tabs`, `notifications` y `unlimitedStorage`.
- Los usuarios se guardan en `chrome.storage.local` (se migran solos desde el `localStorage` de la versión 3.0).
- Contraseña maestra opcional que cifra la lista (AES-GCM + PBKDF2).
- Exportación cifrada opcional.
- El campo de contraseña ya no se muestra en claro (botón para mostrarla).
- El dominio de la cookie de WIA se calcula a partir de la página en lugar de estar escrito a mano.

### Errores corregidos

- El popup podía cerrarse antes de rellenar el login. Ahora se cierra después, y solo si ha funcionado.
- Aviso si la pestaña no tiene el formulario de login (antes no pasaba nada).
- Al rellenar el login se lanzan los eventos `input` y `change`.
- Importar ya no sustituye la lista sin preguntar: se puede fusionar o reemplazar.
- Aviso de usuario duplicado (mismo nombre y entorno).
- Los espacios entre botones (clases de Bootstrap 5 sobre Bootstrap 4) no funcionaban.

### Novedades

- Buscador, filtro por entorno (DES/PRU) y detección del entorno de la pestaña.
- Descripción y entorno por usuario; editar usuarios.
- Favoritos y orden con arrastrar y soltar (o Alt + flechas).
- Enter para añadir; `/` o `Ctrl+F` para buscar.
- Atajos de teclado: `Alt+Shift+L` (último usuario) y `Alt+Shift+U` (abrir la lista).
- Castellano y euskera; modo oscuro automático.
- Iconos en 16, 32, 48 y 128 px.

### Mantenimiento

- Sin Bootstrap, jQuery, Popper, Font Awesome ni CDN externos (unos 150 KB menos, y funciona aunque la red bloquee los CDN).
- ESLint, Prettier, pruebas unitarias y end-to-end con Playwright.
- GitHub Actions: CI en cada PR (con el zip como artefacto) y release automática al crear una etiqueta.
