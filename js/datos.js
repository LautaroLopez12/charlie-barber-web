// Capa de datos compartida por la web pública y el panel del dueño.
// Se conecta a Supabase con los datos de config.js.
(function () {
  const TZ = 'America/Argentina/Buenos_Aires';
  const OFFSET = '-03:00'; // Argentina no tiene horario de verano

  // ---------- Fechas (siempre en hora de Argentina) ----------
  const fmtYmd = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
  const fmtHm = new Intl.DateTimeFormat('es-AR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const T = {
    TZ, DIAS, MESES,
    ymd: d => fmtYmd.format(new Date(d)),                       // '2026-12-15'
    hm: d => fmtHm.format(new Date(d)),                         // '09:30'
    hoy: () => fmtYmd.format(new Date()),
    fecha: (ymd, hm = '00:00') => new Date(`${ymd}T${hm}:00${OFFSET}`),
    sumarDias(ymd, n) { const d = new Date(`${ymd}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); },
    dow: ymd => new Date(`${ymd}T12:00:00Z`).getUTCDay(),
    larga(ymd) { const d = new Date(`${ymd}T12:00:00Z`); return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`; },
    minutos: hm => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; },
    aHm: min => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`,
    plata: n => '$' + Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: 0 }),
  };

  // Igual que normalizar_telefono() en la base de datos
  function normalizarTelefono(t) {
    const d = String(t || '').replace(/\D/g, '');
    let r = d;
    if (d.startsWith('549') && d.length >= 12) r = d.slice(3);
    else if (d.startsWith('54') && d.length >= 11) r = d.slice(2);
    else if (d.startsWith('0')) r = d.slice(1);
    return r || null;
  }

  const MENSAJES = {
    turnos_sin_superposicion: 'Ese horario se pisa con otro turno. Elegí otro o mové primero el otro turno.',
    HORARIO_OCUPADO: 'Ese horario se acaba de ocupar o ya no está disponible. Elegí otro.',
    TELEFONO_INVALIDO: 'Revisá el teléfono: poné el número con característica, por ejemplo 3794 123456.',
    EMAIL_INVALIDO: 'Revisá el mail, parece que tiene un error.',
    FALTA_NOMBRE: 'Poné tu nombre.',
    DEMASIADOS_TURNOS: 'Ya tenés varios turnos reservados. Si necesitás otro, escribinos por WhatsApp.',
    SERVICIO_INVALIDO: 'Ese servicio ya no está disponible.',
    SIN_LIBRERIA: 'No se pudo cargar la conexión con la base de datos. Recargá la página (Ctrl + F5).',
    FOTO: 'No pude leer esa foto. Probá con otra (JPG o PNG).',
    NO_AUTORIZADO: 'Esta cuenta no tiene permiso para entrar al panel.',
    'Invalid login credentials': 'Mail o contraseña incorrectos.',
    'Email not confirmed': 'Ese usuario todavía no está confirmado. En Supabase → Authentication → Users, confirmalo (o crealo de nuevo tildando "Auto Confirm User").',
    RESENA_INVALIDA: 'Este link de reseña no es válido o el turno todavía no se marcó como hecho.',
    RESENA_ESTRELLAS: 'Elegí de 1 a 5 estrellas.',
    UN_SOLO_REGALO: 'Podés elegir una sola consumición de regalo.',
  };
  function mensaje(err) {
    const m = (err && (err.message || err.error_description)) || String(err);
    for (const k in MENSAJES) if (m.includes(k)) return MENSAJES[k];
    if (/fetch|network/i.test(m)) return 'No hay conexión. Probá de nuevo en un rato.';
    return 'Algo salió mal. Probá de nuevo o escribinos por WhatsApp.';
  }
  function falla(code) { const e = new Error(code); e.code = code; return e; }

  // Achica una foto antes de subirla (las del celu pesan mucho)
  function achicarFoto(file, lado, calidad) {
    return new Promise((ok, mal) => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, lado / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src);
        c.toBlob(b => (b ? ok({ blob: b, dataUrl: () => c.toDataURL('image/jpeg', calidad) }) : mal(new Error('FOTO'))), 'image/jpeg', calidad);
      };
      img.onerror = () => mal(new Error('FOTO'));
      img.src = URL.createObjectURL(file);
    });
  }

  // ---------- Base real (Supabase) ----------
  function crearReal(cfg) {
    const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey);
    const ok = ({ data, error }) => { if (error) throw error; return data; };
    const limpiarBusqueda = q => String(q || '').replace(/[,()*%\\]/g, ' ').trim();

    return {
      info: async () => ok(await sb.rpc('info_publica')),
      libres: async (fecha, servicio) =>
        ok(await sb.rpc('horarios_libres', { p_fecha: fecha, p_servicio: servicio })).map(r => r.inicio),
      misSellos: async (telefono, email) => ok(await sb.rpc('mis_sellos', { p_telefono: telefono, p_email: email })),
      reservar: async r => ok(await sb.rpc('reservar_turno', {
        p_servicio: r.servicio_id, p_inicio: r.inicio, p_nombre: r.nombre, p_telefono: r.telefono, p_email: r.email,
        p_consumos: r.consumos && r.consumos.length ? r.consumos : null,
      })),

      // Reseñas (página pública)
      resenasDestacadas: async () => ok(await sb.rpc('resenas_destacadas')),
      turnoResena: async token => ok(await sb.rpc('turno_para_resena', { p_token: token })),
      dejarResena: async (token, estrellas, comentario) =>
        ok(await sb.rpc('dejar_resena', { p_token: token, p_estrellas: estrellas, p_comentario: comentario })),
      // Reseñas (panel)
      resenas: async () => ok(await sb.from('resenas').select('*').order('creado', { ascending: false }).range(0, 999)),
      guardarResena: async (id, cambios) => ok(await sb.from('resenas').update(cambios).eq('id', id)),

      async sesion() { const { data } = await sb.auth.getSession(); return data.session; },
      async entrar(email, password) {
        ok(await sb.auth.signInWithPassword({ email, password }));
        if (!ok(await sb.rpc('es_dueno'))) { await sb.auth.signOut(); throw falla('NO_AUTORIZADO'); }
      },
      salir: () => sb.auth.signOut(),

      turnos: async (desde, hasta) => ok(await sb.from('turnos')
        .select('*, cliente:clientes(id,nombre,telefono,email)')
        .gte('inicio', desde).lt('inicio', hasta).order('inicio')),
      bloqueos: async (desde, hasta) => ok(await sb.from('bloqueos').select('*')
        .lt('inicio', hasta).gt('fin', desde).order('inicio')),
      actualizarTurno: async (id, cambios) => ok(await sb.from('turnos').update(cambios).eq('id', id)),
      cargarTurno: async a => ok(await sb.rpc('cargar_turno', {
        p_servicio: a.servicio_id, p_inicio: a.inicio, p_cliente_id: a.cliente_id || null,
        p_nombre: a.nombre || null, p_telefono: a.telefono || null, p_email: a.email || null, p_notas: a.notas || null,
      })),
      crearBloqueo: async b => ok(await sb.from('bloqueos').insert(b)),
      borrarBloqueo: async id => ok(await sb.from('bloqueos').delete().eq('id', id)),

      async clientes(q) {
        let query = sb.from('clientes_resumen').select('*').order('nombre').range(0, 4999);
        const s = limpiarBusqueda(q);
        if (s) query = query.or(`nombre.ilike.*${s}*,telefono.ilike.*${s.replace(/\D/g, '') || s}*,email.ilike.*${s}*`);
        return ok(await query);
      },
      cliente: async id => ok(await sb.from('clientes_resumen').select('*').eq('id', id).maybeSingle()),
      // Faltas y cancelaciones de varios clientes juntos (para la tabla de Control)
      antecedentes: async ids => ids.length ? ok(await sb.from('clientes_resumen')
        .select('id,visitas,cancelaciones,cancelaciones_tarde,faltas,llegadas_tarde').in('id', ids)) : [],
      historial: async id => ok(await sb.from('turnos').select('*').eq('cliente_id', id).order('inicio', { ascending: false })),
      guardarCliente: async c => ok(await sb.from('clientes').update({
        nombre: c.nombre, telefono: normalizarTelefono(c.telefono), email: c.email || null, notas: c.notas || null,
      }).eq('id', c.id)),
      clientesNuevosDesde: async desde => {
        const { count, error } = await sb.from('clientes').select('id', { count: 'exact', head: true }).gte('creado', desde).neq('origen', 'importado');
        if (error) throw error; return count;
      },

      servicios: async () => ok(await sb.from('servicios').select('*').order('orden').order('id')),
      async guardarServicio(s) {
        const fila = { nombre: s.nombre, descripcion: s.descripcion || null, duracion_min: +s.duracion_min, precio: +s.precio, activo: !!s.activo, orden: +s.orden || 0 };
        if (s.id) return ok(await sb.from('servicios').update(fila).eq('id', s.id));
        return ok(await sb.from('servicios').insert(fila));
      },
      consumos: async () => ok(await sb.from('consumos').select('*').order('precio').order('orden').order('id')),
      async guardarConsumo(k) {
        const fila = { nombre: k.nombre, descripcion: k.descripcion || null, precio: +k.precio || 0, foto: k.foto || null, activo: !!k.activo };
        if (k.id) return ok(await sb.from('consumos').update(fila).eq('id', k.id));
        return ok(await sb.from('consumos').insert(fila));
      },
      borrarConsumo: async id => ok(await sb.from('consumos').delete().eq('id', id)),
      horarios: async () => ok(await sb.from('horarios').select('*').order('dia').order('desde')),
      async guardarHorarios(filas) {
        ok(await sb.from('horarios').delete().gte('id', 0));
        if (filas.length) ok(await sb.from('horarios').insert(filas.map(f => ({ dia: f.dia, desde: f.desde, hasta: f.hasta }))));
      },
      duenos: async () => ok(await sb.from('duenos').select('*').order('email')),
      guardarDueno: async d => ok(await sb.from('duenos').upsert({ email: d.email.trim().toLowerCase(), nombre: d.nombre || null, recibe_avisos: !!d.recibe_avisos })),
      borrarDueno: async email => ok(await sb.from('duenos').delete().eq('email', email)),
      async miEmail() { const { data } = await sb.auth.getUser(); return data.user ? data.user.email.toLowerCase() : null; },
      config: async () => ok(await sb.from('config').select('*').eq('id', 1).single()),
      guardarConfig: async c => { const { id, ...resto } = c; return ok(await sb.from('config').update(resto).eq('id', 1)); },
      async contenido() {
        const filas = ok(await sb.from('contenido').select('clave,valor'));
        return Object.fromEntries(filas.map(f => [f.clave, f.valor]));
      },
      guardarContenido: async (clave, valor) => ok(await sb.from('contenido').upsert({ clave, valor, actualizado: new Date().toISOString() })),
      async subirFoto(file) {
        const { blob } = await achicarFoto(file, 1600, 0.82);
        const ruta = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
        ok(await sb.storage.from('fotos').upload(ruta, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }));
        return sb.storage.from('fotos').getPublicUrl(ruta).data.publicUrl;
      },
      async importarClientes(filas) {
        const total = { nuevos: 0, actualizados: 0, salteados: 0 };
        for (let i = 0; i < filas.length; i += 200) {
          const r = ok(await sb.rpc('importar_clientes', { p_filas: filas.slice(i, i + 200) }));
          for (const k in total) total[k] += r[k];
        }
        return total;
      },
    };
  }

  const cfg = window.CHARLIE || {};
  window.T = T;
  if (cfg.supabaseUrl && cfg.supabaseKey && window.supabase) {
    window.Datos = Object.assign(crearReal(cfg), { mensaje, normalizarTelefono });
  } else {
    // Falta la configuración o no cargó la librería: todo responde con un error claro
    const sinConexion = async () => { throw falla('SIN_LIBRERIA'); };
    window.Datos = new Proxy({ mensaje, normalizarTelefono, sesion: async () => null }, {
      get: (o, k) => (k in o ? o[k] : sinConexion),
    });
  }
})();
