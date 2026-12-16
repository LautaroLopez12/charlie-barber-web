// Capa de datos compartida por la web pública y el panel del dueño.
// Si config.js tiene los datos de Supabase usa la base real; si no, un MODO DEMO
// que guarda todo en el navegador (sirve para mostrarle a Charlie sin crear cuentas).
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
    turnos_sin_superposicion: 'Ese horario se pisa con otro turno.',
    HORARIO_OCUPADO: 'Ese horario se acaba de ocupar o ya no está disponible. Elegí otro.',
    TELEFONO_INVALIDO: 'Revisá el teléfono: poné el número con característica, por ejemplo 3794 123456.',
    EMAIL_INVALIDO: 'Revisá el mail, parece que tiene un error.',
    FALTA_NOMBRE: 'Poné tu nombre.',
    DEMASIADOS_TURNOS: 'Ya tenés varios turnos reservados. Si necesitás otro, escribinos por WhatsApp.',
    SERVICIO_INVALIDO: 'Ese servicio ya no está disponible.',
    SIN_ESPACIO: 'En la demo no entran más fotos. Con la base de datos real no hay este límite.',
    SIN_LIBRERIA: 'No se pudo cargar la conexión con la base de datos. Recargá la página (Ctrl + F5).',
    FOTO: 'No pude leer esa foto. Probá con otra (JPG o PNG).',
    NO_AUTORIZADO: 'Esta cuenta no tiene permiso para entrar al panel.',
    'Invalid login credentials': 'Mail o contraseña incorrectos.',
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
      demo: false,
      info: async () => ok(await sb.rpc('info_publica')),
      libres: async (fecha, servicio) =>
        ok(await sb.rpc('horarios_libres', { p_fecha: fecha, p_servicio: servicio })).map(r => r.inicio),
      misSellos: async (telefono, email) => ok(await sb.rpc('mis_sellos', { p_telefono: telefono, p_email: email })),
      reservar: async r => ok(await sb.rpc('reservar_turno', {
        p_servicio: r.servicio_id, p_inicio: r.inicio, p_nombre: r.nombre, p_telefono: r.telefono, p_email: r.email,
      })),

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

  // ---------- Modo demo (todo en el navegador) ----------
  function crearDemo() {
    const CLAVE = 'charlie-demo-v1';
    let db = null;
    try { db = JSON.parse(localStorage.getItem(CLAVE)); } catch (e) { db = null; }
    if (!db) db = semilla();
    const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(db)); } catch (e) { /* sin espacio */ } };
    const nuevoId = tabla => (db[tabla].reduce((m, x) => Math.max(m, x.id), 0) || 0) + 1;
    const pisa = (a1, b1, a2, b2) => a1 < b2 && a2 < b1;
    const espera = v => new Promise(r => setTimeout(() => r(v), 150));
    const copia = v => JSON.parse(JSON.stringify(v));

    function semilla() {
      const hoy = T.hoy();
      const base = {
        config: { id: 1, sellos_premio: 10, intervalo_min: 15, anticipacion_min: 60, dias_adelante: 30, max_turnos_por_cliente: 3,
          mail_remitente: '', mail_remitente_nombre: "Charlie's Studio", mail_aviso_dueno: '',
          mail_asunto: "Tu turno en Charlie's Studio: {fecha} a las {hora}",
          mail_texto: '¡Hola {nombre}!\n\nTu turno quedó reservado:\n\n{servicio}\n{fecha} a las {hora} hs\n\nTe esperamos en {direccion}.\nSi no podés venir, avisanos por WhatsApp así le damos el lugar a otro.\n\nCharlie\'s Studio',
          direccion: 'Belgrano 1937, Corrientes', whatsapp: '5493425418342' },
        servicios: [
          { id: 1, nombre: 'Corte + perfilado de cejas', descripcion: 'Corte a medida con lavado y cejas incluidas.', duracion_min: 45, precio: 18000, activo: true, orden: 1 },
          { id: 2, nombre: 'Corte + barba', descripcion: 'Corte completo y perfilado de barba con toalla caliente.', duracion_min: 60, precio: 20000, activo: true, orden: 2 },
          { id: 3, nombre: 'Perfilado de barba', descripcion: 'Contornos, máquina y navaja.', duracion_min: 20, precio: 8000, activo: true, orden: 3 },
        ],
        horarios: [], bloqueos: [], clientes: [], turnos: [],
        duenos: [{ email: 'charlie@ejemplo.com', nombre: 'Charlie', recibe_avisos: true }, { email: 'lautaro@ejemplo.com', nombre: 'Lautaro', recibe_avisos: false }],
      };
      base.config.plantillas_wa = [
        { nombre: 'Recordatorio', texto: "¡Hola {nombre}! Te recuerdo tu turno en Charlie's Studio el {fecha} a las {hora} hs. ¡Te espero!" },
        { nombre: 'Confirmar turno', texto: '¡Hola {nombre}! ¿Me confirmás que venís el {fecha} a las {hora} hs? Si no podés, avisame así le doy el lugar a otro.' },
        { nombre: 'Te extrañamos', texto: "¡Hola {nombre}! Hace rato que no pasás por Charlie's Studio. ¿Te reservo un turno? {sellos}" },
      ];
      let id = 1;
      for (let d = 1; d <= 6; d++) {
        base.horarios.push({ id: id++, dia: d, desde: '09:30', hasta: '12:00' }, { id: id++, dia: d, desde: '16:00', hasta: '21:00' });
      }
      const gente = [['Matías Antoniol', '3794112233', 'matias@ejemplo.com'], ['Agustín Romero Sosa', '3794223344', 'agus@ejemplo.com'],
        ['Nico Benítez', '3794334455', ''], ['Leo Fernández', '3794445566', 'leo@ejemplo.com'], ['Facu Gómez', '3794556677', 'facu@ejemplo.com']];
      gente.forEach((g, i) => base.clientes.push({ id: i + 1, nombre: g[0], telefono: g[1], email: g[2] || null, notas: null, origen: 'web', creado: new Date(Date.now() - (i + 2) * 864e5 * 9).toISOString() }));
      const plan = [[0, '09:30', 1, 1, 'web'], [0, '10:15', 2, 2, 'web'], [0, '11:15', 3, 3, 'negocio'], [0, '16:00', 4, 1, 'web'], [0, '17:30', 5, 2, 'web'],
        [1, '09:30', 2, 1, 'web'], [1, '16:45', 1, 2, 'negocio'], [2, '18:00', 3, 1, 'web'], [-1, '10:00', 4, 1, 'web'], [-1, '17:00', 5, 2, 'web']];
      plan.forEach(([dd, hm, cli, srv, origen], i) => {
        let f = T.sumarDias(hoy, dd);
        if (T.dow(f) === 0) f = T.sumarDias(f, 1);
        const s = base.servicios[srv - 1];
        const ini = T.fecha(f, hm);
        base.turnos.push({ id: i + 1, cliente_id: cli, servicio_id: s.id, servicio_nombre: s.nombre, nombre_cliente: base.clientes[cli - 1].nombre,
          inicio: ini.toISOString(), fin: new Date(+ini + s.duracion_min * 6e4).toISOString(), precio: s.precio,
          estado: dd < 0 ? 'asistio' : 'confirmado', origen, notas: null, creado: new Date(Date.now() - 36e5 * (i + 1)).toISOString() });
      });
      return base;
    }

    function ocupado(ini, fin, ignorarId) {
      return db.turnos.some(t => t.estado !== 'cancelado' && t.id !== ignorarId && pisa(+new Date(t.inicio), +new Date(t.fin), ini, fin))
        || db.bloqueos.some(b => pisa(+new Date(b.inicio), +new Date(b.fin), ini, fin));
    }
    function libres(fecha, servicioId) {
      const s = db.servicios.find(x => x.id === +servicioId && x.activo);
      if (!s) return [];
      const c = db.config, hoy = T.hoy();
      if (fecha < hoy || fecha > T.sumarDias(hoy, c.dias_adelante)) return [];
      const dur = s.duracion_min * 6e4, minimo = Date.now() + c.anticipacion_min * 6e4, res = [];
      db.horarios.filter(h => h.dia === T.dow(fecha)).forEach(h => {
        for (let t = +T.fecha(fecha, h.desde.slice(0, 5)); t + dur <= +T.fecha(fecha, h.hasta.slice(0, 5)); t += c.intervalo_min * 6e4) {
          if (t >= minimo && !db.turnos.some(x => x.estado !== 'cancelado' && pisa(+new Date(x.inicio), +new Date(x.fin), t, t + dur))
            && !db.bloqueos.some(b => pisa(+new Date(b.inicio), +new Date(b.fin), t, t + dur))) res.push(new Date(t).toISOString());
        }
      });
      return res.sort();
    }
    function crearTurno({ servicio_id, inicio, nombre, telefono, email, notas, cliente_id }, origen) {
      const s = db.servicios.find(x => x.id === +servicio_id);
      if (!s) throw falla('SERVICIO_INVALIDO');
      const tel = normalizarTelefono(telefono), mail = (email || '').trim().toLowerCase() || null;
      const nom = (nombre || '').trim().replace(/\s+/g, ' ');
      let cli = cliente_id ? db.clientes.find(c => c.id === +cliente_id) : null;
      if (!cli && tel) cli = db.clientes.find(c => c.telefono === tel);
      if (!cli && mail) cli = db.clientes.find(c => (c.email || '').toLowerCase() === mail && (!c.telefono || !tel));
      if (!cli) {
        if (!nom) throw falla('FALTA_NOMBRE');
        cli = { id: nuevoId('clientes'), nombre: nom, telefono: tel, email: mail, notas: null, origen: origen === 'web' ? 'web' : 'negocio', creado: new Date().toISOString() };
        db.clientes.push(cli);
      } else { cli.email = cli.email || mail; cli.telefono = cli.telefono || tel; }
      const ini = +new Date(inicio), fin = ini + s.duracion_min * 6e4;
      if (db.turnos.some(t => t.estado !== 'cancelado' && pisa(+new Date(t.inicio), +new Date(t.fin), ini, fin))) throw falla('HORARIO_OCUPADO');
      const t = { id: nuevoId('turnos'), cliente_id: cli.id, servicio_id: s.id, servicio_nombre: s.nombre, nombre_cliente: nom || cli.nombre,
        inicio: new Date(ini).toISOString(), fin: new Date(fin).toISOString(), precio: s.precio, estado: 'confirmado', origen, gratis: false, notas: notas || null, creado: new Date().toISOString() };
      db.turnos.push(t);
      if (origen === 'web') {
        const cuenta = {};
        db.turnos.filter(x => x.cliente_id === cli.id).forEach(x => { cuenta[x.nombre_cliente] = (cuenta[x.nombre_cliente] || 0) + 1; });
        cli.nombre = Object.keys(cuenta).sort((a, b) => cuenta[b] - cuenta[a] || a.localeCompare(b))[0];
      }
      guardar();
      return t;
    }
    const conCliente = t => ({ ...t, cliente: db.clientes.find(c => c.id === t.cliente_id) || null });
    // Igual que sellos_cliente() en la base de datos
    function sellosTotal(cliId) {
      const ts = db.turnos.filter(t => t.cliente_id === cliId && ['confirmado', 'asistio'].includes(t.estado));
      return Math.max(0, ts.filter(t => !t.gratis).length - (db.config.sellos_premio || 10) * ts.filter(t => t.gratis).length);
    }
    function sellosDe(cliId) {
      const p = db.config.sellos_premio || 10, n = sellosTotal(cliId);
      return { sellos: n % p, gratis_disponibles: Math.floor(n / p), premio: p };
    }
    const resumen = c => {
      const ts = db.turnos.filter(t => t.cliente_id === c.id);
      const vivos = ts.filter(t => t.estado !== 'cancelado').map(t => t.inicio).sort();
      return { ...c, turnos: ts.filter(t => ['confirmado', 'asistio'].includes(t.estado)).length, ultimo_turno: vivos[vivos.length - 1] || null, sellos_total: sellosTotal(c.id) };
    };

    return {
      demo: true,
      reiniciarDemo() { db = semilla(); guardar(); },
      info: async () => espera({
        servicios: db.servicios.filter(s => s.activo).sort((a, b) => a.orden - b.orden).map(({ id, nombre, descripcion, duracion_min, precio }) => ({ id, nombre, descripcion, duracion_min, precio })),
        dias_atencion: [...new Set(db.horarios.map(h => h.dia))], dias_adelante: db.config.dias_adelante, hoy: T.hoy(),
      }),
      libres: async (f, s) => espera(libres(f, s)),
      async reservar(r) {
        await espera();
        const tel = normalizarTelefono(r.telefono);
        if (!r.nombre || r.nombre.trim().length < 2) throw falla('FALTA_NOMBRE');
        if (!tel || tel.length < 8 || tel.length > 13) throw falla('TELEFONO_INVALIDO');
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email || '')) throw falla('EMAIL_INVALIDO');
        if (!libres(T.ymd(r.inicio), r.servicio_id).includes(new Date(r.inicio).toISOString())) throw falla('HORARIO_OCUPADO');
        const cli = db.clientes.find(c => c.telefono === tel);
        if (cli && db.turnos.filter(t => t.cliente_id === cli.id && t.estado === 'confirmado' && +new Date(t.inicio) > Date.now()).length >= db.config.max_turnos_por_cliente) throw falla('DEMASIADOS_TURNOS');
        const t = crearTurno(r, 'web');
        return { id: t.id, inicio: t.inicio, fin: t.fin, servicio: t.servicio_nombre, nombre: t.nombre_cliente, sellos: sellosDe(t.cliente_id) };
      },
      async misSellos(telefono, email) {
        await espera();
        const tel = normalizarTelefono(telefono), mail = String(email || '').trim().toLowerCase();
        const c = db.clientes.find(x => x.telefono === tel && (x.email || '').toLowerCase() === mail);
        if (!c) return null;
        const s = sellosDe(c.id);
        return { nombre: c.nombre.split(' ')[0], sellos: s.sellos, gratis: s.gratis_disponibles, premio: s.premio };
      },

      sesion: async () => (sessionStorage.getItem('charlie-demo-sesion') ? { demo: true } : null),
      entrar: async () => { sessionStorage.setItem('charlie-demo-sesion', '1'); },
      salir: async () => { sessionStorage.removeItem('charlie-demo-sesion'); },

      turnos: async (desde, hasta) => espera(copia(db.turnos.filter(t => t.inicio >= new Date(desde).toISOString() && t.inicio < new Date(hasta).toISOString())
        .sort((a, b) => a.inicio.localeCompare(b.inicio)).map(conCliente))),
      bloqueos: async (desde, hasta) => espera(copia(db.bloqueos.filter(b => b.inicio < new Date(hasta).toISOString() && b.fin > new Date(desde).toISOString()))),
      async actualizarTurno(id, cambios) {
        const t = db.turnos.find(x => x.id === id);
        if (cambios.estado && cambios.estado !== 'cancelado' && t.estado === 'cancelado' && ocupado(+new Date(t.inicio), +new Date(t.fin), t.id)) throw falla('HORARIO_OCUPADO');
        Object.assign(t, cambios); guardar(); return espera();
      },
      cargarTurno: async a => espera(crearTurno(a, 'negocio')),
      async crearBloqueo(b) { db.bloqueos.push({ id: nuevoId('bloqueos'), ...b, creado: new Date().toISOString() }); guardar(); return espera(); },
      async borrarBloqueo(id) { db.bloqueos = db.bloqueos.filter(b => b.id !== id); guardar(); return espera(); },

      async clientes(q) {
        const s = String(q || '').trim().toLowerCase(), dig = s.replace(/\D/g, '');
        return espera(copia(db.clientes.filter(c => !s || c.nombre.toLowerCase().includes(s) || (c.email || '').includes(s) || (dig && (c.telefono || '').includes(dig)))
          .map(resumen).sort((a, b) => a.nombre.localeCompare(b.nombre))));
      },
      cliente: async id => { const c = db.clientes.find(x => x.id === id); return espera(c ? copia(resumen(c)) : null); },
      historial: async id => espera(copia(db.turnos.filter(t => t.cliente_id === id).sort((a, b) => b.inicio.localeCompare(a.inicio)))),
      async guardarCliente(c) {
        const x = db.clientes.find(y => y.id === c.id);
        Object.assign(x, { nombre: c.nombre, telefono: normalizarTelefono(c.telefono), email: c.email || null, notas: c.notas || null }); guardar(); return espera();
      },
      clientesNuevosDesde: async desde => espera(db.clientes.filter(c => c.creado >= new Date(desde).toISOString() && c.origen !== 'importado').length),

      servicios: async () => espera(copia(db.servicios.sort((a, b) => a.orden - b.orden || a.id - b.id))),
      async guardarServicio(s) {
        const fila = { nombre: s.nombre, descripcion: s.descripcion || null, duracion_min: +s.duracion_min, precio: +s.precio, activo: !!s.activo, orden: +s.orden || 0 };
        if (s.id) Object.assign(db.servicios.find(x => x.id === s.id), fila); else db.servicios.push({ id: nuevoId('servicios'), ...fila });
        guardar(); return espera();
      },
      horarios: async () => espera(copia(db.horarios.sort((a, b) => a.dia - b.dia || a.desde.localeCompare(b.desde)))),
      async guardarHorarios(filas) { db.horarios = filas.map((f, i) => ({ id: i + 1, dia: f.dia, desde: f.desde, hasta: f.hasta })); guardar(); return espera(); },
      duenos: async () => espera(copia(db.duenos || [])),
      async guardarDueno(d) {
        db.duenos = db.duenos || [];
        const email = d.email.trim().toLowerCase(), x = db.duenos.find(y => y.email === email);
        const fila = { email, nombre: d.nombre || null, recibe_avisos: !!d.recibe_avisos };
        if (x) Object.assign(x, fila); else db.duenos.push(fila);
        guardar(); return espera();
      },
      async borrarDueno(email) { db.duenos = (db.duenos || []).filter(d => d.email !== email); guardar(); return espera(); },
      miEmail: async () => 'charlie@ejemplo.com',
      config: async () => espera(copia(db.config)),
      async guardarConfig(c) { Object.assign(db.config, c); guardar(); return espera(); },
      contenido: async () => espera(copia(db.contenido || {})),
      async guardarContenido(clave, valor) {
        db.contenido = db.contenido || {}; db.contenido[clave] = valor;
        try { localStorage.setItem(CLAVE, JSON.stringify(db)); } catch (e) { delete db.contenido[clave]; throw falla('SIN_ESPACIO'); }
        return espera();
      },
      // En la demo la foto queda chiquita dentro del navegador
      subirFoto: async file => (await achicarFoto(file, 700, 0.7)).dataUrl(),
      async importarClientes(filas) {
        const r = { nuevos: 0, actualizados: 0, salteados: 0 };
        filas.forEach(f => {
          const nom = (f.nombre || '').trim();
          let tel = normalizarTelefono(f.telefono); if (tel && tel.length < 6) tel = null;
          let mail = (f.email || '').trim().toLowerCase() || null;
          if (mail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) mail = null;
          if (!nom || (!tel && !mail)) { r.salteados++; return; }
          const ex = (tel && db.clientes.find(c => c.telefono === tel)) || (mail && db.clientes.find(c => (c.email || '').toLowerCase() === mail));
          if (ex) { ex.email = ex.email || mail; ex.telefono = ex.telefono || tel; ex.notas = ex.notas || f.notas || null; r.actualizados++; }
          else { db.clientes.push({ id: nuevoId('clientes'), nombre: nom, telefono: tel, email: mail, notas: f.notas || null, origen: 'importado', creado: new Date().toISOString() }); r.nuevos++; }
        });
        guardar(); return espera(r);
      },
    };
  }

  const cfg = window.CHARLIE || {};
  const configurado = !!(cfg.supabaseUrl && cfg.supabaseKey);
  window.T = T;
  if (configurado && !window.supabase) {
    // Hay base de datos configurada pero no cargó la librería: mejor avisar que caer en la demo
    const sinConexion = async () => { throw falla('SIN_LIBRERIA'); };
    window.Datos = new Proxy({ demo: false, mensaje, normalizarTelefono, sesion: async () => null }, {
      get: (o, k) => (k in o ? o[k] : sinConexion),
    });
  } else {
    window.Datos = Object.assign(configurado ? crearReal(cfg) : crearDemo(), { mensaje, normalizarTelefono });
  }
})();
