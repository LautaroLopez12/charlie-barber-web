# Charlie's Studio: web y agenda online

Web oficial de la barbería de Charlie (Corrientes, Argentina): página pública, reserva de turnos y panel del dueño.

## Tecnología
- HTML, CSS y JavaScript puros, sin framework, npm ni compilación.
- Supabase (base de datos y login), Brevo (mails, desde la base). Todo en planes gratis.
- GitHub Pages publica la rama `main`: todo lo que entra ahí sale en vivo.

## Abrir y probar
- `python3 -m http.server 8000` en la raíz (en Windows, `py -m http.server 8000`): web en `http://localhost:8000/`, panel en `/dueno/`.
- No hay tests automáticos: probar en el navegador, en celular y escritorio, y mirar la consola.
- Ojo: en local también se usa la base REAL. No crear, cambiar ni cancelar turnos de prueba sin avisar.

## Archivos principales
- `index.html`, `styles.css`, `script.js`: web pública. `turnos.js`: reserva. `resena.html` y `js/resenas.js`: reseñas.
- `dueno/`: panel de Charlie. `js/datos.js`: toda la conexión con Supabase.
- `js/contenido.js`: textos y fotos por defecto; lo que Charlie edita en "Mi página" los reemplaza.
- `supabase/schema.sql`: base completa. Si cambia, Lautaro lo corre a mano en Supabase. Guía: `docs/CONFIGURAR.md`.
- Al cambiar un CSS o JS, subir su `?v=` en los HTML que lo cargan.

## Estilo visual
- Oscuro y cálido: fondo `#0b0a09`, amarillo del logo `#e9c84a`, violeta `#9d6bff` solo como detalle. Usar las variables de `:root`.
- Playfair Display (títulos), Inter (texto), Questrial (etiquetas). Textos en español rioplatense, con voseo.

## No tocar sin permiso
- `config.js`, `js/vendor/`, `assets/logo.png`, `.nojekyll`, ni los permisos y la regla anti doble reserva de `schema.sql`.
- Nunca subir claves secretas (Brevo, `service_role`) ni datos de clientes: el repo es público.

## Reglas
- Respondeme en español y corto.
- Hacé solo lo que pido; otras mejoras, mencionalas en una línea.
- Usá la solución más simple y no agregues librerías sin necesidad.
- Editá solo la parte que cambia, sin reescribir archivos enteros.
- Probá el cambio antes de decir que está listo.
- No inventes precios, teléfonos ni direcciones.
- No borres ni publiques nada sin preguntarme.
