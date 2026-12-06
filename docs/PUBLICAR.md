# Publicar en la Chrome Web Store, Edge Add-ons y Firefox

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

## Firefox (firma automática)

Firefox solo instala extensiones firmadas por Mozilla. La Action **Release** firma el `.xpi` como extensión **no listada** (no aparece en el buscador de addons.mozilla.org) y publica un `updates.json` para que Firefox la actualice sola desde las releases de GitHub. Configuración, una sola vez:

1. Crea una cuenta en [addons.mozilla.org](https://addons.mozilla.org/developers/) (gratis).
2. Genera las credenciales de la API en [Gestionar claves de API](https://addons.mozilla.org/developers/addon/api/key/).
3. En GitHub: Settings → Secrets and variables → Actions → New repository secret, crea:
   - `AMO_JWT_ISSUER` con el "emisor JWT" (JWT issuer).
   - `AMO_JWT_SECRET` con el "secreto JWT" (JWT secret).
4. Crea la etiqueta de la versión. La primera firma de un complemento nuevo puede tardar unos minutos (revisión automática de Mozilla); la Action espera hasta 30 minutos.

Notas:

- El identificador del complemento es `xlnetsutils@jalvarez1983.github.io` (`browser_specific_settings` en el manifest). No lo cambies: Firefox lo usa para reconocer las actualizaciones.
- Mozilla no deja firmar dos veces la misma versión: si la firma falla después de subirse, sube la versión (por ejemplo 3.2.1) y crea otra etiqueta.
- Sin los secretos, la release sale igualmente, pero solo con el zip de Chrome y Edge.
- Si prefieres publicarla en el catálogo de addons.mozilla.org (listada), hay que quitar `update_url` del manifest y subirla desde el panel de desarrollador.

## Nuevas versiones

Sube la versión en el manifest, crea la etiqueta y sube el nuevo zip en cada panel. Los navegadores con la extensión instalada desde la tienda se actualizan solos.
