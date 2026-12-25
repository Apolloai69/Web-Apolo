# Web-Apolo

Web de Apolo Marketing y CRM de tarjetas NFC/QR. HTML, CSS y JavaScript sin framework ni compilación. Textos y comentarios en español.

## Dónde está lo que se publica
- Vercel publica **solo `web-agencia-3/`** (proyecto `mi-web`, dominio apolomarketingyredes.com). Los archivos de la raíz son una copia antigua: no los edites.
- Fusionar en `main` publica en producción. Trabaja en una rama; Vercel crea una vista previa por rama.
- No pongas espacios en nombres de carpetas: Vercel no los admite en rutas de funciones.

## Mapa de `web-agencia-3/`
- `index.html`, `blog.html`, `articulo.html`, `legal.html`: web pública. Artículos en `js/articles.js`.
- `crm/`: panel privado, sin enlace visible. Solo hay un «Para empleados» tenue al final del menú móvil, y debe seguir así.
- `api/`: funciones de Vercel. `_lib.js` tiene Redis, sesiones y utilidades.
- `vercel.json`: `/r/<código>` va a `api/go` y una tarea diaria llama a `api/stats`.

## Reglas
- `/r/<código>` está impreso en tarjetas y QR: no cambies esa ruta ni borres códigos.
- El repositorio es público. Claves y datos de clientes, solo en variables de Vercel o en Redis.
- SerpApi va en plan gratuito: respeta el tope `SERPAPI_MONTHLY`. No propongas activar la facturación de Google Cloud.
- La analítica es la de Vercel, sin cookies. Añadir Meta Pixel o Google Analytics exige aviso de cookies y cambiar `legal.html`.
- El compromiso de 50 leads sale en `index.html` y `legal.html`: si cambia, cambia en los dos.
- Estética: fondo oscuro morado, la misma en la web y en el CRM.

## Comprobar
- En local: `python3 -m http.server 8000 --directory web-agencia-3` (sin `api/`).
- Sintaxis: `for f in web-agencia-3/api/*.js web-agencia-3/crm/*.js; do node --check "$f"; done`
- Mira cada cambio visual a 390 px y en escritorio.
