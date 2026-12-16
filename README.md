# Charlie's Studio · web y agenda online

Web de la barbería de Charlie con turnos online reales y panel para el dueño.

- `index.html`, `styles.css`, `script.js`: la web pública.
- `turnos.js`: la reserva de turnos (servicio, día, horario libre, datos del cliente).
- `dueno/`: el panel de Charlie (agenda día / 3 días / semana, bloqueos, estados, cargar turnos, clientes, importar de AgendaPro, **Mi página** para cambiar textos y fotos de la web, ajustes y resumen del mes). Se entra con el botón **Ingresar** del menú o en `/dueno/`.
- `js/datos.js`: conexión con la base de datos (Supabase).
- `js/vendor/`: la librería de Supabase, servida desde el repo.
- `js/contenido.js`: textos y fotos por defecto de la web, y cómo se aplican los que Charlie edita.
- `config.js`: los datos de Supabase.
- `supabase/schema.sql`: la base de datos completa (tablas, reglas anti doble reserva, permisos y mail de confirmación).

Para ponerla en marcha de verdad: [docs/CONFIGURAR.md](docs/CONFIGURAR.md).

Se publica con GitHub Pages desde la rama `main`.
