# Publicar en la Chrome Web Store y en Edge Add-ons

Publicar la extensión como **no listada** (solo la encuentra quien tiene el enlace) evita el modo desarrollador y hace que se actualice sola. Estos pasos los tiene que hacer la persona propietaria de la cuenta.

## Preparar el paquete

1. Crea la release como indica el README (`git tag vX.Y.Z && git push origin vX.Y.Z`).
2. Descarga `xlnetsUtils.zip` de la release. Las tiendas aceptan el zip tal cual.

## Chrome Web Store

1. Regístrate en el [panel de desarrollador de la Chrome Web Store](https://chrome.google.com/webstore/devconsole) (pago único de registro).
2. "Nuevo elemento" → sube `xlnetsUtils.zip`.
3. Ficha: descripción, icono de 128 px (`xlnetsUtils/images/icon128.png`) y al menos una captura de 1280×800 o 640×400.
4. Privacidad:
   - Propósito único: "Facilitar el inicio de sesión en XLNetS en los entornos de desarrollo y pruebas".
   - Justifica cada permiso: `activeTab` y `scripting` (rellenar el login en la pestaña activa al pulsar un usuario), `storage` (guardar la lista de usuarios) y acceso a `*.euskalsarea.eus` / `*.euskadi.eus` (desactivar WIA y el atajo de teclado).
   - Datos: marca "Información de autenticación", que se guarda solo en el dispositivo y no se transmite.
   - Política de privacidad: enlace a [PRIVACY.md](../PRIVACY.md) en GitHub.
5. Visibilidad: **No listado**. Envía a revisión.

## Edge Add-ons

1. Regístrate en el [Partner Center de Microsoft Edge](https://partner.microsoft.com/dashboard/microsoftedge/overview) (gratis).
2. "Crear extensión" → sube el mismo `xlnetsUtils.zip`.
3. Rellena la ficha y la privacidad con la misma información.
4. Visibilidad: **Oculta**. Envía a revisión.

## Nuevas versiones

Sube la versión en el manifest, crea la etiqueta y sube el nuevo zip en cada panel. Los navegadores con la extensión instalada desde la tienda se actualizan solos.
