# Cómo poner en marcha la agenda real

La web necesita dos cuentas gratis: **Supabase** (la base de datos, ya creada y conectada en `config.js`) y **Brevo** (los mails). Si `config.js` está vacío, la web muestra un error de conexión.

## 1. Supabase (base de datos y login de Charlie)

1. Entrá a <https://supabase.com> y tocá **Start your project**. Podés entrar con tu cuenta de GitHub.
2. **New project**. Nombre: `charlie-studio`. Región: **South America (São Paulo)**. Inventá una contraseña de base de datos y guardala (no la vas a usar seguido).
3. Cuando termine de crearse, andá a **SQL Editor → New query**, pegá todo el archivo [`supabase/schema.sql`](../supabase/schema.sql) y tocá **Run**. Tiene que decir *Success*. Esto también crea la carpeta `fotos` donde se guardan las fotos que Charlie sube desde **Mi página**.
4. Crear el usuario de Charlie: **Authentication → Users → Add user → Create new user**. Poné el mail y una contraseña para Charlie, y tildá **Auto Confirm User**.
5. Darle permiso de dueño: volvé al **SQL Editor** y corré (con su mail):
   ```sql
   insert into duenos (email, nombre, recibe_avisos) values ('mail-de-charlie@gmail.com', 'Charlie', true);
   insert into duenos (email, nombre, recibe_avisos) values ('tu-mail@gmail.com', 'Lautaro', false);
   ```
   La segunda línea es para vos: entrás como admin a todo, pero sin recibir los avisos de cada reserva. Se cambia cuando quieras en **Menú → Correos al equipo**. Más adelante, para sumar a otra persona: **Menú → Usuarios y permisos** y le creás la contraseña como en el paso 4.
6. Cerrar el registro público: **Authentication → Sign In / Providers** y apagá **Allow new users to sign up**. (Los clientes no necesitan cuenta; solo Charlie entra con contraseña.)
7. Copiá los datos de conexión: **Project Settings → API Keys**. Necesitás la **Project URL** y la **Publishable key** (o *anon key*). Pegalos en `config.js`, o pasámelos y los pongo yo. Son públicos, no pasa nada si quedan en GitHub.

## 2. Brevo (mails de confirmación)

1. Creá una cuenta gratis en <https://www.brevo.com> (300 mails por día gratis).
2. **Senders, Domains & Dedicated IPs → Senders → Add a sender**: poné el mail desde el que van a salir los avisos (por ejemplo el Gmail de la barbería). Te llega un mail para verificarlo.
3. **SMTP & API → API Keys → Generate a new API key**. Copiala (empieza con `xkeysib-`).
4. En el **SQL Editor de Supabase** corré, con tus datos:
   ```sql
   select vault.create_secret('xkeysib-LA-CLAVE-QUE-COPIASTE', 'brevo_api_key');
   update config set mail_remitente = 'el-mail-verificado@gmail.com';
   ```
   La clave queda guardada encriptada en la base, nunca en la web.

Cuando Charlie compre el dominio `.com.ar`, conviene verificarlo en Brevo (Senders, Domains → Domains) y mandar desde `turnos@sudominio.com.ar`, así los mails no caen en spam.

### Recordatorio automático (6 horas antes)

El `schema.sql` deja programada una tarea que corre cada 10 minutos y manda el recordatorio por mail (usa el mismo Brevo). Para comprobar que quedó activa, en el SQL Editor:

```sql
select jobname, schedule from cron.job;
```

Tiene que aparecer `recordatorios-turnos`. Si no aparece, en Supabase andá a **Integrations → Cron → Enable** y volvé a correr el `schema.sql`. Las horas y el texto se cambian desde el panel: **Menú → Mails al cliente**.

### Reseñas

A los 10 minutos de terminado un turno marcado "Vino" (o cobrado), al cliente le llega un mail para puntuar de 1 a 5 estrellas (página `resena.html`). Las de 4-5 estrellas con comentario salen solas en la página principal como "Reseñas destacadas"; Charlie elige en **Menú → Reseñas**. Google no permite cargar reseñas desde afuera, así que a quien pone 4 o 5 estrellas le aparece un botón para dejarla también en Google: pegá el link de reseñas del Perfil de Google en Menú → Reseñas → Cómo y cuándo se piden. Cuando haya dominio propio, cambiá ahí también la "Dirección de tu página".

## 3. Probar

1. Abrí la web, reservá un turno con tu mail. Te tiene que llegar la confirmación.
2. Entrá a `/dueno/` con el usuario de Charlie: el turno aparece en la agenda.
3. Si el mail no llega: en Supabase, **SQL Editor** → `select * from net._http_response order by id desc limit 5;` muestra qué respondió Brevo.

## Límites del plan gratis (de sobra para la barbería)

- Supabase: 500 MB de base de datos (alcanza para cientos de miles de turnos). Si el proyecto pasa **7 días sin ningún uso** se pausa y se reactiva desde el panel de Supabase; con reservas todos los días no pasa.
- Brevo: 300 mails por día.
- Muchas personas reservando a la vez no es problema. Si dos eligen el mismo horario en el mismo segundo, la base de datos deja pasar solo a una y a la otra le pide elegir otro horario.

## Importar los clientes de AgendaPro

En AgendaPro (versión web): **Clientes → Base de clientes → Reestablecer → Acciones → Descargar este listado de clientes**. Después, en el panel: **Clientes → Importar** y subís ese archivo. Detecta solas las columnas de nombre, celular y mail, y no duplica a nadie que ya exista.

## Tarjeta de sellos

Se calcula sola con los turnos, nadie la carga a mano:

- Cada turno reservado (o cargado por Charlie) suma un sello.
- Si Charlie lo marca como **No vino** o **Cancelado**, ese sello se descuenta.
- Al llegar a 10 (se cambia en Ajustes), en el turno siguiente aparece el botón **Usar su corte gratis**: ese turno queda en $0 y la tarjeta vuelve a empezar.
- El cliente ve su tarjeta en la web (sección Club) poniendo su celular y su mail, y también en el mail de confirmación (`{sellos}` en el texto). No la puede modificar.
- En la agenda del día, el botón **Marcar como cumplidos** pone "Asistió" a todos los turnos que ya pasaron; después Charlie solo corrige al que no vino.

## Dominio propio (.com.ar)

Cuando Charlie compre el dominio en NIC Argentina: en GitHub, **Settings → Pages → Custom domain**, poné el dominio y seguí los pasos de DNS que indica GitHub. La web no necesita cambios porque usa rutas relativas. Después agregá el dominio nuevo en Supabase (**Authentication → URL Configuration → Site URL**).
