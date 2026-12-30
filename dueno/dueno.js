// Panel del dueño (agenda estilo AgendaPro). Usa js/datos.js
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DIAS_CORTOS = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
  const ESTADOS = { confirmado: 'Confirmado', asistio: 'Asistió', no_asistio: 'No vino', cancelado: 'Cancelado' };
  const ORDEN_DIAS = [1, 2, 3, 4, 5, 6, 0];
  // Qué pasó con el turno. Cancelar o "no vino" libera el horario y no suma sello.
  const MOTIVOS = { whatsapp: 'Canceló por WhatsApp', sobre_la_hora: 'Canceló sobre la hora', negocio: 'Lo cancelaste vos', no_vino: 'No vino', no_llego: 'No llegó a tiempo' };
  const ACCIONES = {
    asistio: { estado: 'asistio', motivo: null, txt: '✓ Vino', corto: '✓ Vino' },
    no_vino: { estado: 'no_asistio', motivo: 'no_vino', txt: 'No vino', corto: 'No vino' },
    no_llego: { estado: 'no_asistio', motivo: 'no_llego', txt: 'No llegó a tiempo', corto: 'Llegó tarde' },
    whatsapp: { estado: 'cancelado', motivo: 'whatsapp', txt: 'Canceló por WhatsApp', corto: 'Canceló por WA' },
    sobre_la_hora: { estado: 'cancelado', motivo: 'sobre_la_hora', txt: 'Canceló sobre la hora', corto: 'Sobre la hora' },
    negocio: { estado: 'cancelado', motivo: 'negocio', txt: 'Lo cancelo yo', corto: 'Lo cancelo yo' },
  };
  const MEDIOS = ['Efectivo', 'Transferencia', 'Mercado Pago', 'Débito', 'Crédito'];
  const etiqueta = t => (t.motivo && MOTIVOS[t.motivo]) || ESTADOS[t.estado];
  const accionDe = t => t.estado === 'asistio' ? 'asistio' : (t.motivo || null);
  const libera = t => t.estado === 'cancelado' || t.estado === 'no_asistio';

  const st = {
    vista: 'agenda', fecha: T.hoy(), dias: window.innerWidth < 700 ? 1 : 3,
    servicios: [], horarios: [], config: null,
  };

  // ---------- utilidades ----------
  let toastTimer;
  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2800);
  }
  const modal = $('modal');
  function abrir(html, alAbrir) {
    $('modalCuerpo').innerHTML = html;
    if (!modal.open) modal.showModal();
    $('modalCuerpo').querySelectorAll('[data-cerrar]').forEach(b => b.addEventListener('click', cerrar));
    if (alAbrir) alAbrir($('modalCuerpo'));
  }
  function cerrar() { modal.close(); }
  modal.addEventListener('click', e => { if (e.target === modal) cerrar(); });
  const cabecera = titulo => `<div class="modal-head"><h2>${titulo}</h2><button class="cerrar" data-cerrar aria-label="Cerrar">✕</button></div>`;
  async function conBoton(boton, fn) {
    const txt = boton.textContent; boton.disabled = true; boton.textContent = 'Guardando…';
    try { return await fn(); } catch (e) { toast(Datos.mensaje(e)); console.error(e); throw e; }
    finally { boton.disabled = false; boton.textContent = txt; }
  }
  const iniciales = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase();
  const wa = tel => tel ? `https://wa.me/549${tel}` : null;
  const telLindo = tel => tel ? (tel.length === 10 ? `${tel.slice(0, 4)} ${tel.slice(4)}` : tel) : '';
  const tramosDe = dow => st.horarios.filter(h => h.dia === dow).map(h => ({ desde: h.desde.slice(0, 5), hasta: h.hasta.slice(0, 5) })).sort((a, b) => a.desde.localeCompare(b.desde));
  const premio = () => (st.config && st.config.sellos_premio) || 10;
  const sellosTxt = total => { const p = premio(), g = Math.floor(total / p); return `${total % p} de ${p}` + (g ? ` · ${g} corte${g > 1 ? 's' : ''} gratis para usar` : ''); };
  const fechaCorta = ts => T.ymd(ts).split('-').reverse().join('/');
  const linkReservas = () => new URL('../#turnos', location.href).href;
  const extrasDe = t => (t.consumos || []).reduce((a, k) => a + Number(k.precio || 0), 0);
  const consumosTxt = t => (t.consumos || []).map(k => esc(k.nombre) + (Number(k.precio) ? ` +${T.plata(k.precio)}` : ' (regalo)')).join(', ');
  const cobroTxt = t => t.pagado != null ? `${T.plata(t.pagado)} · ${esc(t.medio_pago || 'sin medio')}` : '';
  // Antecedentes del cliente: lo que a Charlie le importa ver de un vistazo
  function alertaCliente(a) {
    if (!a) return '';
    const p = [];
    if (a.faltas) p.push(`${a.faltas} falta${a.faltas > 1 ? 's' : ''}`);
    if (a.cancelaciones_tarde) p.push(`${a.cancelaciones_tarde} sobre la hora`);
    if (a.llegadas_tarde) p.push(`${a.llegadas_tarde} tarde`);
    return p.length ? `<span class="alerta">⚠ ${p.join(' · ')}</span>` : '';
  }
  // Toca una acción: si ya estaba marcada, vuelve a "Confirmado"
  async function aplicarAccion(t, clave) {
    const a = ACCIONES[clave];
    const vuelve = accionDe(t) === clave;
    await Datos.actualizarTurno(t.id, vuelve ? { estado: 'confirmado', motivo: null } : { estado: a.estado, motivo: a.motivo });
    toast(vuelve ? 'Volvió a confirmado'
      : a.estado === 'asistio' ? 'Marcado como que vino ✓'
      : `${a.txt}. El horario quedó libre y no suma sello.`);
  }
  const durTexto = min => min >= 60 ? `${Math.floor(min / 60)} h ${min % 60 ? (min % 60) + ' min' : ''}`.trim() : `${min} min`;

  // ---------- login ----------
  async function iniciar() {
    const s = await Datos.sesion();
    if (s) entrarApp(); else $('login').hidden = false;
  }
  $('loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, b = f.querySelector('button');
    $('loginError').hidden = true; b.disabled = true; b.textContent = 'Entrando…';
    try { await Datos.entrar(f.email.value.trim(), f.password.value); entrarApp(); }
    catch (err) { $('loginError').textContent = Datos.mensaje(err); $('loginError').hidden = false; }
    finally { b.disabled = false; b.textContent = 'Entrar'; }
  });

  async function entrarApp() {
    $('login').hidden = true; $('app').hidden = false;
    try {
      [st.servicios, st.horarios, st.config] = await Promise.all([Datos.servicios(), Datos.horarios(), Datos.config()]);
    } catch (e) { toast(Datos.mensaje(e)); }
    marcarModo();
    ir(location.hash.slice(1) || 'agenda');
  }

  // ---------- navegación ----------
  const TITULOS = { inicio: 'Inicio', agenda: 'Mi agenda', clientes: 'Clientes', pagina: 'Mi página', menu: 'Menú' };
  function ir(vista) {
    if (!TITULOS[vista]) vista = 'agenda';
    st.vista = vista;
    history.replaceState(null, '', '#' + vista);
    document.querySelectorAll('.vista').forEach(v => { v.hidden = v.id !== 'v-' + vista; });
    document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.vista === vista));
    $('titulo').textContent = TITULOS[vista];
    $('fab').hidden = !['agenda', 'inicio', 'clientes'].includes(vista);
    ({ inicio: verInicio, agenda: verAgenda, clientes: verClientes, pagina: verPagina, menu: verMenu })[vista]();
  }
  document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => ir(b.dataset.vista)));

  // ---------- AGENDA ----------
  function marcarModo() { document.querySelectorAll('#modoVista button').forEach(b => b.classList.toggle('on', +b.dataset.dias === st.dias)); }
  document.querySelectorAll('#modoVista button').forEach(b => b.addEventListener('click', () => { st.dias = +b.dataset.dias; marcarModo(); verAgenda(); }));
  $('prev').addEventListener('click', () => { st.fecha = T.sumarDias(st.fecha, -Math.max(1, st.dias)); verAgenda(); });
  $('next').addEventListener('click', () => { st.fecha = T.sumarDias(st.fecha, Math.max(1, st.dias)); verAgenda(); });
  $('btnHoy').addEventListener('click', () => { st.fecha = T.hoy(); verAgenda(); });
  $('fechaSel').addEventListener('change', e => { if (e.target.value) { st.fecha = e.target.value; verAgenda(); } });

  let cargaAgenda = 0;
  async function verAgenda() {
    $('fechaSel').value = st.fecha;
    // En semana arrancamos el lunes
    const desdeF = st.dias === 7 ? T.sumarDias(st.fecha, -((T.dow(st.fecha) + 6) % 7)) : st.fecha;
    const hastaF = T.sumarDias(desdeF, Math.max(1, st.dias));
    const cuerpo = $('agendaCuerpo');
    const mio = ++cargaAgenda;
    if (!cuerpo.children.length) cuerpo.innerHTML = '<p class="vacio">Cargando…</p>';
    try {
      const desde = T.fecha(desdeF).toISOString(), hasta = T.fecha(hastaF).toISOString();
      const [turnos, bloqueos] = await Promise.all([Datos.turnos(desde, hasta), Datos.bloqueos(desde, hasta)]);
      if (mio !== cargaAgenda) return;
      st.turnosVista = turnos; st.bloqueosVista = bloqueos;
      if (st.dias === 0) await vistaControl(cuerpo, st.fecha, turnos, bloqueos, () => mio !== cargaAgenda);
      else if (st.dias === 1) vistaDia(cuerpo, st.fecha, turnos, bloqueos);
      else vistaGrilla(cuerpo, desdeF, st.dias, turnos, bloqueos);
    } catch (e) { cuerpo.innerHTML = `<p class="vacio">${esc(Datos.mensaje(e))}</p>`; }
  }

  function textoHorario(fecha) {
    const tr = tramosDe(T.dow(fecha));
    if (!tr.length) return { titulo: 'Este día no atendés', sub: 'Tocá para cambiar tu horario' };
    const desc = [];
    for (let i = 1; i < tr.length; i++) desc.push(`${tr[i - 1].hasta} – ${tr[i].desde}`);
    return {
      titulo: `Atendés de ${tr[0].desde} a ${tr[tr.length - 1].hasta}`,
      sub: (desc.length ? `Descanso ${desc.join(', ')} · ` : '') + 'Ver y cambiar tu horario',
    };
  }

  function vistaDia(cuerpo, fecha, turnos, bloqueos) {
    const d = new Date(`${fecha}T12:00:00Z`);
    const activos = turnos.filter(t => t.estado !== 'cancelado');
    const pendientes = turnos.filter(t => t.estado === 'confirmado' && +new Date(t.fin) <= Date.now());
    const h = textoHorario(fecha);
    const items = [
      ...bloqueos.map(b => ({ tipo: 'b', inicio: b.inicio, x: b })),
      ...turnos.map(t => ({ tipo: 't', inicio: t.inicio, x: t })),
    ].sort((a, b) => a.inicio.localeCompare(b.inicio));

    let ahora = '';
    if (fecha === T.hoy()) {
      const now = Date.now();
      const actual = activos.find(t => +new Date(t.inicio) <= now && now < +new Date(t.fin));
      const prox = activos.find(t => +new Date(t.inicio) > now);
      let resto = '';
      if (prox) { const m = Math.round((+new Date(prox.inicio) - now) / 6e4); resto = `próxima en ${m >= 60 ? Math.floor(m / 60) + ' h ' : ''}${m % 60} min`; }
      ahora = `<div class="ahora">${T.hm(now)} · ${actual ? 'atendiendo a ' + esc(actual.nombre_cliente.split(' ')[0]) : 'libre'}<span class="linea"></span><span class="resto">${resto}</span></div>`;
    }

    cuerpo.innerHTML = `
      <div class="dia-head">
        <div class="dia-cal"><small>${DIAS_CORTOS[d.getUTCDay()]}</small><b>${d.getUTCDate()}</b></div>
        <div><h2>${T.larga(fecha).replace(/^./, c => c.toUpperCase())}</h2><span class="muted small">${activos.length} reserva${activos.length === 1 ? '' : 's'}</span></div>
      </div>
      <button class="horario-card" id="irHorario"><span style="font-size:20px">🕘</span><div><b>${h.titulo}</b><span>${h.sub}</span></div><span class="flecha">›</span></button>
      <div class="rapidos">
        <button class="btn btn-line btn-sm" id="cerrarDia">⛔ Cerrar este día</button>
        <button class="btn btn-line btn-sm" id="bloquearRato">⏱ Bloquear un rato</button>
      </div>
      ${ahora}
      ${pendientes.length ? `<button class="btn btn-line cumplidos" id="marcarCumplidos">✓ Marcar como cumplidos los ${pendientes.length} turno${pendientes.length === 1 ? '' : 's'} que ya pasaron</button>` : ''}
      ${items.length ? items.map(i => i.tipo === 'b' ? itemBloqueo(i.x) : itemTurno(i.x)).join('') : '<p class="vacio">No hay turnos este día. Tocá + para cargar uno.</p>'}`;
    cuerpo.querySelector('#irHorario').addEventListener('click', () => { ir('menu'); abrirSub('horario'); });
    cuerpo.querySelector('#bloquearRato').addEventListener('click', () => formBloqueo(fecha));
    const cd = cuerpo.querySelector('#cerrarDia');
    cd.addEventListener('click', () => {
      if (!cd.dataset.seguro) { cd.dataset.seguro = '1'; cd.textContent = '¿Seguro? Tocá de nuevo'; return; }
      conBoton(cd, async () => {
        await Datos.crearBloqueo({ inicio: T.fecha(fecha).toISOString(), fin: T.fecha(T.sumarDias(fecha, 1)).toISOString(), motivo: 'Día cerrado' });
        toast(activos.length ? 'Día cerrado. Los turnos que ya estaban siguen en pie: avisales o cancelalos.' : 'Día cerrado: nadie puede reservar.'); verAgenda();
      });
    });
    const mc = cuerpo.querySelector('#marcarCumplidos');
    if (mc) mc.addEventListener('click', () => conBoton(mc, async () => {
      for (const t of pendientes) await Datos.actualizarTurno(t.id, { estado: 'asistio' });
      toast('Listo. Si alguien no vino, tocá su turno y marcá "No vino": se le descuenta el sello.'); verAgenda();
    }));
    enlazarItems(cuerpo);
  }
  function itemTurno(t) {
    return `<button class="item turno e-${t.estado}" data-turno="${t.id}">
      <div class="hora"><b>${T.hm(t.inicio)}</b>${T.hm(t.fin)}</div>
      <div><h3>${esc(t.nombre_cliente)}</h3><p>${esc(t.servicio_nombre)}</p>
        <div class="meta"><span class="estado ${t.estado}">${etiqueta(t)}</span>${t.pagado != null ? `<span class="origen pago">💵 ${cobroTxt(t)}</span>` : ''}<span class="origen ${t.origen}">${t.origen === 'web' ? '🌐 Web' : 'Cargado por vos'}</span>${t.gratis ? '<span class="origen gratis">🎁 Gratis</span>' : ''}</div></div>
    </button>`;
  }
  function itemBloqueo(b) {
    return `<button class="item bloqueo" data-bloqueo="${b.id}">
      <div class="hora"><b>${T.hm(b.inicio)}</b>${T.ymd(b.fin) !== T.ymd(b.inicio) ? 'hasta ' + T.ymd(b.fin).slice(8) + '/' + T.ymd(b.fin).slice(5, 7) : T.hm(b.fin)}</div>
      <div><h3>Bloqueado</h3><p>${esc(b.motivo || 'Sin motivo')}</p></div>
    </button>`;
  }
  function enlazarItems(cont) {
    cont.querySelectorAll('[data-turno]').forEach(el => el.addEventListener('click', e => { e.stopPropagation(); detalleTurno(st.turnosVista.find(t => t.id === +el.dataset.turno)); }));
    cont.querySelectorAll('[data-bloqueo]').forEach(el => el.addEventListener('click', e => { e.stopPropagation(); detalleBloqueo(st.bloqueosVista.find(b => b.id === +el.dataset.bloqueo)); }));
  }

  function vistaGrilla(cuerpo, desdeF, n, turnos, bloqueos) {
    const fechas = Array.from({ length: n }, (_, i) => T.sumarDias(desdeF, i));
    // Rango de horas: el horario de atención de esos días, con margen
    let min = 9 * 60, max = 21 * 60;
    const tr = fechas.flatMap(f => tramosDe(T.dow(f)));
    if (tr.length) { min = Math.min(...tr.map(t => T.minutos(t.desde))); max = Math.max(...tr.map(t => T.minutos(t.hasta))); }
    turnos.concat(bloqueos).forEach(x => {
      if (T.ymd(x.inicio) >= desdeF) { min = Math.min(min, T.minutos(T.hm(x.inicio))); }
      if (T.ymd(x.fin) === T.ymd(x.inicio)) max = Math.max(max, T.minutos(T.hm(x.fin)));
    });
    min = Math.floor(min / 60) * 60; max = Math.min(24 * 60, Math.ceil(max / 60) * 60);
    const PX = 1.15, alto = (max - min) * PX;
    const y = m => (m - min) * PX;
    const hoy = T.hoy();

    let html = `<div class="grilla" style="--cols:${n};--hora-px:${60 * PX}px"><div class="cab"></div>`;
    fechas.forEach(f => {
      const d = new Date(`${f}T12:00:00Z`);
      html += `<div class="cab ${f === hoy ? 'hoy' : ''}"><button data-ir-dia="${f}">${DIAS_CORTOS[d.getUTCDay()]}<b>${d.getUTCDate()}</b></button></div>`;
    });
    html += `<div class="horas" style="height:${alto}px">`;
    for (let m = min + 60; m < max; m += 60) html += `<span style="top:${y(m)}px">${T.aHm(m).slice(0, 2)}</span>`;
    html += '</div>';
    fechas.forEach(f => {
      html += `<div class="col" data-fecha="${f}" style="height:${alto}px">`;
      // Sombreado de horas cerradas
      let cursor = min;
      tramosDe(T.dow(f)).forEach(t => {
        const a = T.minutos(t.desde);
        if (a > cursor) html += `<div class="cerrado" style="top:${y(cursor)}px;height:${(a - cursor) * PX}px"></div>`;
        cursor = Math.max(cursor, T.minutos(t.hasta));
      });
      if (cursor < max) html += `<div class="cerrado" style="top:${y(cursor)}px;height:${(max - cursor) * PX}px"></div>`;
      const ini0 = +T.fecha(f), fin0 = +T.fecha(T.sumarDias(f, 1));
      const enDia = x => +new Date(x.inicio) < fin0 && +new Date(x.fin) > ini0;
      const pos = x => {
        const a = Math.max(+new Date(x.inicio), ini0), b = Math.min(+new Date(x.fin), fin0);
        const ma = Math.max(min, (a - ini0) / 6e4), mb = Math.min(max, (b - ini0) / 6e4);
        return `top:${y(ma)}px;height:${Math.max(16, (mb - ma) * PX - 2)}px`;
      };
      bloqueos.filter(enDia).forEach(b => { html += `<button class="ev bloq" data-bloqueo="${b.id}" style="${pos(b)}"><b>Bloqueado</b>${esc(b.motivo || '')}</button>`; });
      turnos.filter(enDia).forEach(t => { html += `<button class="ev e-${t.estado}" data-turno="${t.id}" style="${pos(t)}"><b>${esc(t.nombre_cliente)}</b>${T.hm(t.inicio)} · ${esc(t.servicio_nombre)}</button>`; });
      if (f === hoy) {
        const m = T.minutos(T.hm(Date.now()));
        if (m >= min && m <= max) html += `<div class="linea-ahora" style="top:${y(m)}px"></div>`;
      }
      html += '</div>';
    });
    html += '</div><p class="muted small" style="margin-top:8px">Tocá un hueco para cargar un turno a esa hora. Tocá un día para verlo en detalle.</p>';
    cuerpo.innerHTML = html;
    enlazarItems(cuerpo);
    cuerpo.querySelectorAll('[data-ir-dia]').forEach(b => b.addEventListener('click', () => { st.fecha = b.dataset.irDia; st.dias = 1; marcarModo(); verAgenda(); }));
    cuerpo.querySelectorAll('.col').forEach(col => col.addEventListener('click', e => {
      if (e.target !== col && !e.target.classList.contains('cerrado')) return;
      const r = col.getBoundingClientRect();
      const m = Math.round((min + (e.clientY - r.top) / PX) / 15) * 15;
      formTurno({ fecha: col.dataset.fecha, hora: T.aHm(Math.max(min, Math.min(m, max - 15))) });
    }));
  }

  // ---------- CONTROL DE HORARIOS (tablita del día) ----------
  async function vistaControl(cuerpo, fecha, turnos, bloqueos, viejo) {
    const ant = {};
    try { (await Datos.antecedentes([...new Set(turnos.map(t => t.cliente_id).filter(Boolean))])).forEach(a => { ant[a.id] = a; }); } catch (e) { /* sin antecedentes */ }
    if (viejo()) return;
    const ini0 = +T.fecha(fecha), fin0 = +T.fecha(T.sumarDias(fecha, 1));
    const aMin = ts => Math.max(0, Math.min(1440, Math.round((+new Date(ts) - ini0) / 6e4)));
    // Huecos libres dentro del horario de atención
    const ocupado = turnos.filter(t => !libera(t)).concat(bloqueos).map(x => [aMin(x.inicio), aMin(x.fin)]).sort((a, b) => a[0] - b[0]);
    const filas = [];
    tramosDe(T.dow(fecha)).forEach(tr => {
      let cur = T.minutos(tr.desde); const fin = T.minutos(tr.hasta);
      ocupado.forEach(([a, b]) => { if (b <= cur || a >= fin) return; if (a > cur) filas.push({ tipo: 'libre', m: cur, a: cur, b: a }); cur = Math.max(cur, b); });
      if (cur < fin) filas.push({ tipo: 'libre', m: cur, a: cur, b: fin });
    });
    turnos.forEach(t => filas.push({ tipo: 't', m: aMin(t.inicio), x: t }));
    bloqueos.filter(b => +new Date(b.inicio) < fin0 && +new Date(b.fin) > ini0).forEach(b => filas.push({ tipo: 'b', m: aMin(b.inicio), x: b }));
    filas.sort((p, q) => p.m - q.m || (p.tipo === 'libre') - (q.tipo === 'libre'));

    const val = turnos.filter(t => !libera(t));
    const vinieron = turnos.filter(t => t.estado === 'asistio');
    const cobrado = turnos.reduce((s, t) => s + Number(t.pagado || 0), 0);
    const porCobrar = vinieron.filter(t => t.pagado == null).reduce((s, t) => s + Number(t.precio || 0), 0);
    const porMedio = {};
    turnos.filter(t => t.pagado != null).forEach(t => { const k = t.medio_pago || 'Sin medio'; porMedio[k] = (porMedio[k] || 0) + Number(t.pagado); });
    const d = new Date(`${fecha}T12:00:00Z`);

    const filaTurno = t => {
      const a = accionDe(t);
      const btn = k => `<button data-acc="${k}" class="${a === k ? 'on' : ''} ${ACCIONES[k].estado === 'asistio' ? 'ok' : 'mal'}">${ACCIONES[k].corto}</button>`;
      return `<div class="ctl-fila e-${t.estado}" data-id="${t.id}">
        <div class="ctl-hora"><b>${T.hm(t.inicio)}</b>${T.hm(t.fin)}</div>
        <div class="ctl-info">
          <button class="ctl-nombre" data-ver>${esc(t.nombre_cliente)}</button> ${alertaCliente(ant[t.cliente_id])}
          <span>${esc(t.servicio_nombre)} · ${t.gratis ? '🎁 gratis' : T.plata(t.precio)}</span>
          ${(t.consumos || []).length ? `<span class="consumo-chip">☕ ${consumosTxt(t)}</span>` : ''}
          <span class="estado ${t.estado}">${etiqueta(t)}</span>
        </div>
        <div class="ctl-acc">
          <div class="ctl-grupo">${btn('asistio')}${btn('no_vino')}${btn('no_llego')}</div>
          <div class="ctl-grupo">${btn('whatsapp')}${btn('sobre_la_hora')}${btn('negocio')}</div>
          <div class="ctl-grupo">
            ${t.estado === 'cancelado' && t.pagado == null ? '' : `<button data-cobrar class="${t.pagado != null ? 'pagado' : ''}">${t.pagado != null ? '💵 ' + cobroTxt(t) : '💵 Cobrar'}</button>`}
            ${libera(t) ? '' : '<button data-mover>↔ Mover</button>'}
          </div>
        </div>
      </div>`;
    };

    cuerpo.innerHTML = `
      <div class="dia-head">
        <div class="dia-cal"><small>${DIAS_CORTOS[d.getUTCDay()]}</small><b>${d.getUTCDate()}</b></div>
        <div><h2>Control de horarios</h2><span class="muted small">${T.larga(fecha).replace(/^./, c => c.toUpperCase())}</span></div>
      </div>
      <div class="ctl-resumen">
        <div><span>Turnos</span><b>${val.length}</b></div>
        <div><span>Vinieron</span><b class="verde">${vinieron.length}</b></div>
        <div><span>No vinieron</span><b class="rojo">${turnos.filter(t => t.estado === 'no_asistio').length}</b></div>
        <div><span>Cancelados</span><b class="rojo">${turnos.filter(t => t.estado === 'cancelado').length}</b></div>
        <div><span>Cobrado</span><b class="oro">${T.plata(cobrado)}</b></div>
        <div><span>Por cobrar</span><b>${T.plata(porCobrar)}</b></div>
      </div>
      ${Object.keys(porMedio).length ? `<p class="muted small ctl-medios">${Object.entries(porMedio).map(([k, v]) => `${esc(k)}: <b>${T.plata(v)}</b>`).join(' · ')}</p>` : ''}
      <div class="ctl-tabla">
        ${filas.length ? filas.map(f => f.tipo === 't' ? filaTurno(f.x)
          : f.tipo === 'b' ? `<div class="ctl-fila bloq"><div class="ctl-hora"><b>${T.hm(f.x.inicio)}</b>${T.hm(f.x.fin)}</div><div class="ctl-info"><b>Bloqueado</b><span>${esc(f.x.motivo || '')}</span></div></div>`
          : `<button class="ctl-fila libre" data-libre="${T.aHm(f.a)}"><div class="ctl-hora"><b>${T.aHm(f.a)}</b>${T.aHm(f.b)}</div><div class="ctl-info"><b>Libre · ${durTexto(f.b - f.a)}</b><span>Tocá para cargar un turno</span></div></button>`).join('')
          : '<p class="vacio">Este día no atendés y no hay turnos.</p>'}
      </div>
      <p class="muted small" style="margin-top:8px">Tocá una opción para marcarla; tocala de nuevo para deshacer. Cancelar o "no vino" libera el horario y no suma sello.</p>`;

    cuerpo.querySelectorAll('[data-libre]').forEach(b => b.addEventListener('click', () => formTurno({ fecha, hora: b.dataset.libre })));
    cuerpo.querySelectorAll('.ctl-fila[data-id]').forEach(fila => {
      const t = turnos.find(x => x.id === +fila.dataset.id);
      fila.querySelector('[data-ver]').addEventListener('click', () => detalleTurno(t));
      fila.querySelectorAll('[data-acc]').forEach(b => b.addEventListener('click', async () => {
        fila.querySelectorAll('button').forEach(x => { x.disabled = true; });
        try { await aplicarAccion(t, b.dataset.acc); } catch (e) { toast(Datos.mensaje(e)); }
        verAgenda();
      }));
      const cb = fila.querySelector('[data-cobrar]');
      if (cb) cb.addEventListener('click', () => formCobro(t));
      const mv = fila.querySelector('[data-mover]');
      if (mv) mv.addEventListener('click', () => formMover(t));
    });
  }

  // Registrar el pago de un turno
  function formCobro(t) {
    const medio = t.medio_pago || 'Efectivo';
    abrir(`${cabecera('Cobrar · ' + esc(t.nombre_cliente))}
      <p class="muted">${esc(t.servicio_nombre)} · ${T.larga(T.ymd(t.inicio))} ${T.hm(t.inicio)} · precio ${T.plata(t.precio)}${extrasDe(t) ? ` + consumiciones ${T.plata(extrasDe(t))}` : ''}</p>
      <label>¿Cuánto pagó?<input id="cbMonto" type="number" inputmode="decimal" min="0" step="100" value="${t.pagado ?? Number(t.precio || 0) + extrasDe(t)}"></label>
      <label>¿Cómo pagó?</label>
      <div class="estados medios">${MEDIOS.map(x => `<button data-medio="${x}" class="${medio === x ? 'on' : ''}">${x}</button>`).join('')}</div>
      <div class="acciones" style="margin-top:14px">
        <button class="btn btn-gold" id="cbOk">Guardar cobro</button>
        ${t.pagado != null ? '<button class="btn btn-line" id="cbQuitar">Quitar cobro</button>' : ''}
      </div>`, m => {
      let elegido = medio;
      m.querySelectorAll('[data-medio]').forEach(b => b.addEventListener('click', () => {
        elegido = b.dataset.medio; m.querySelectorAll('[data-medio]').forEach(x => x.classList.toggle('on', x === b));
      }));
      m.querySelector('#cbOk').addEventListener('click', e => conBoton(e.target, async () => {
        const monto = Number(m.querySelector('#cbMonto').value);
        if (!(monto >= 0) || m.querySelector('#cbMonto').value === '') { toast('Poné cuánto pagó'); return; }
        // Si pagó, vino: se marca como cumplido
        await Datos.actualizarTurno(t.id, { pagado: monto, medio_pago: elegido, ...(t.estado === 'confirmado' ? { estado: 'asistio' } : {}) });
        cerrar(); toast(`Cobrado ${T.plata(monto)} en ${elegido}`); refrescar();
      }));
      const q = m.querySelector('#cbQuitar');
      if (q) q.addEventListener('click', e => conBoton(e.target, async () => {
        await Datos.actualizarTurno(t.id, { pagado: null, medio_pago: null }); cerrar(); toast('Cobro quitado'); refrescar();
      }));
    });
  }

  // Mover un turno a otro día u horario (mantiene la duración)
  function formMover(t) {
    const dur = Math.round((+new Date(t.fin) - +new Date(t.inicio)) / 6e4);
    abrir(`${cabecera('Mover turno · ' + esc(t.nombre_cliente))}
      <p class="muted">${esc(t.servicio_nombre)} (${durTexto(dur)}). Ahora: ${T.larga(T.ymd(t.inicio))} ${T.hm(t.inicio)}.</p>
      <div class="fila"><label>Nuevo día<input type="date" id="mvDia" value="${T.ymd(t.inicio)}"></label>
      <label>Nueva hora<input type="time" id="mvHora" step="300" value="${T.hm(t.inicio)}"></label></div>
      <p class="ayuda" id="mvAyuda"></p>
      <button class="btn btn-gold" id="mvOk">Mover turno</button>`, m => {
      const ayuda = () => {
        const h = m.querySelector('#mvHora').value;
        m.querySelector('#mvAyuda').textContent = h ? `Va a quedar de ${h} a ${T.aHm(T.minutos(h) + dur)}.` : '';
      };
      m.querySelector('#mvHora').addEventListener('input', ayuda); ayuda();
      m.querySelector('#mvOk').addEventListener('click', e => conBoton(e.target, async () => {
        const dia = m.querySelector('#mvDia').value, hora = m.querySelector('#mvHora').value;
        if (!dia || !hora) { toast('Elegí día y hora'); return; }
        const ini = T.fecha(dia, hora), fin = new Date(+ini + dur * 6e4);
        await Datos.actualizarTurno(t.id, { inicio: ini.toISOString(), fin: fin.toISOString() });
        const tel = t.cliente && t.cliente.telefono;
        const txt = `¡Hola ${t.nombre_cliente.split(' ')[0]}! Te cambié el turno de Charlie's Studio para el ${T.larga(dia)} a las ${hora} hs. Cualquier cosa avisame.`;
        abrir(`${cabecera('Turno movido')}
          <p>Quedó el <b>${T.larga(dia)}</b> de <b>${hora}</b> a <b>${T.aHm(T.minutos(hora) + dur)}</b>. El recordatorio se manda de nuevo para el horario nuevo.</p>
          ${tel ? `<a class="btn btn-gold" target="_blank" rel="noopener" href="${wa(tel)}?text=${encodeURIComponent(txt)}">Avisarle por WhatsApp</a>` : ''}
          <button class="btn btn-line" data-cerrar>Listo</button>`);
        refrescar();
      }));
    });
  }

  // ---------- Detalle de turno ----------
  function detalleTurno(t) {
    if (!t) return;
    const c = t.cliente || {};
    const tel = c.telefono, mail = c.email;
    abrir(`${cabecera(esc(t.nombre_cliente))}
      <div class="datos">
        <div><span>Servicio</span><b>${esc(t.servicio_nombre)}</b></div>
        <div><span>Día</span><b>${T.larga(T.ymd(t.inicio))}</b></div>
        <div><span>Horario</span><b>${T.hm(t.inicio)} a ${T.hm(t.fin)}</b></div>
        <div><span>Precio</span><b>${T.plata(t.precio)}</b></div>
        ${(t.consumos || []).length ? `<div><span>Consumición</span><b>${consumosTxt(t)}</b></div>` : ''}
        <div><span>Celular</span><b>${tel ? esc(telLindo(tel)) : '—'}</b></div>
        <div><span>Mail</span><b>${mail ? esc(mail) : '—'}</b></div>
        <div><span>Origen</span><b>${t.origen === 'web' ? 'Reservó por la web' : 'Lo cargaste vos'}</b></div>
        <div><span>Estado</span><b class="estado ${t.estado}">${etiqueta(t)}</b></div>
        <div><span>Cobro</span><b>${t.pagado != null ? cobroTxt(t) : 'Sin cobrar'}</b></div>
        ${c.id ? '<div><span>Tarjeta de sellos</span><b id="dtSellos">…</b></div><div><span>Antecedentes</span><b id="dtAnt">…</b></div>' : ''}
      </div>
      <div id="dtGratis"></div>
      <div class="acciones">
        ${tel ? '<button class="btn btn-gold btn-sm" id="dtWa">WhatsApp</button>' : ''}
        ${c.id ? `<button class="btn btn-line btn-sm" id="verCli">Ver cliente</button>` : ''}
      </div>
      <label>¿Qué pasó con el turno?</label>
      <div class="estados">${Object.keys(ACCIONES).map(k => `<button data-acc="${k}" class="${accionDe(t) === k ? 'on' : ''}">${ACCIONES[k].txt}</button>`).join('')}</div>
      <div class="acciones">
        <button class="btn btn-line btn-sm" id="dtCobrar">💵 ${t.pagado != null ? 'Cambiar cobro' : 'Cobrar'}</button>
        ${libera(t) ? '' : '<button class="btn btn-line btn-sm" id="dtMover">↔ Mover</button>'}
        ${t.estado !== 'confirmado' ? '<button class="btn btn-line btn-sm" data-estado="confirmado">Volver a confirmado</button>' : ''}
      </div>
      <label>Notas<textarea id="notasTurno" placeholder="Ej: quiere probar un fade bajo">${esc(t.notas || '')}</textarea></label>
      <div class="acciones">
        <button class="btn btn-line" id="guardarNotas">Guardar notas</button>
      </div>`, m => {
      m.querySelectorAll('[data-estado]').forEach(b => b.addEventListener('click', () => conBoton(b, async () => {
        await Datos.actualizarTurno(t.id, { estado: b.dataset.estado, motivo: null }); cerrar(); toast('Listo, turno actualizado'); refrescar();
      })));
      m.querySelectorAll('[data-acc]').forEach(b => b.addEventListener('click', () => conBoton(b, async () => {
        await aplicarAccion(t, b.dataset.acc); cerrar(); refrescar();
      })));
      m.querySelector('#dtCobrar').addEventListener('click', () => formCobro(t));
      const dmv = m.querySelector('#dtMover');
      if (dmv) dmv.addEventListener('click', () => formMover(t));
      m.querySelector('#guardarNotas').addEventListener('click', e => conBoton(e.target, async () => {
        await Datos.actualizarTurno(t.id, { notas: m.querySelector('#notasTurno').value.trim() || null }); toast('Notas guardadas'); t.notas = m.querySelector('#notasTurno').value;
      }));
      const vc = m.querySelector('#verCli');
      if (vc) vc.addEventListener('click', () => detalleCliente(c.id));
      const dw = m.querySelector('#dtWa');
      if (dw) dw.addEventListener('click', () => elegirWhatsapp(tel, { cliente_id: c.id, nombre: t.nombre_cliente, servicio: t.servicio_nombre, fecha: T.larga(T.ymd(t.inicio)), hora: T.hm(t.inicio) }));
      if (c.id) Datos.cliente(c.id).then(cr => {
        if (!cr || !m.isConnected) return;
        m.querySelector('#dtSellos').textContent = sellosTxt(cr.sellos_total);
        m.querySelector('#dtAnt').innerHTML = alertaCliente(cr) || `<span class="verde">Cumplidor · ${cr.visitas} corte${cr.visitas == 1 ? '' : 's'}</span>`;
        const puede = t.gratis || (Math.floor(cr.sellos_total / premio()) > 0 && t.estado !== 'cancelado');
        if (!puede) return;
        const z = m.querySelector('#dtGratis');
        z.innerHTML = t.gratis
          ? '<button class="btn btn-line" style="width:100%" id="togGratis">Este corte es gratis · Tocá para volver a cobrarlo</button>'
          : '<button class="btn btn-violet" style="width:100%" id="togGratis">🎁 Usar su corte gratis en este turno</button>';
        z.querySelector('#togGratis').addEventListener('click', e => conBoton(e.target, async () => {
          const serv = st.servicios.find(s => s.id === t.servicio_id);
          await Datos.actualizarTurno(t.id, t.gratis ? { gratis: false, precio: serv ? serv.precio : t.precio } : { gratis: true, precio: 0 });
          cerrar(); toast(t.gratis ? 'Listo, se vuelve a cobrar' : 'Corte gratis aplicado. La tarjeta arranca de nuevo.'); refrescar();
        }));
      }).catch(() => {});
    });
  }

  function detalleBloqueo(b) {
    abrir(`${cabecera('Horario bloqueado')}
      <div class="datos">
        <div><span>Desde</span><b>${T.larga(T.ymd(b.inicio))} ${T.hm(b.inicio)}</b></div>
        <div><span>Hasta</span><b>${T.larga(T.ymd(b.fin))} ${T.hm(b.fin)}</b></div>
        <div><span>Motivo</span><b>${esc(b.motivo || '—')}</b></div>
      </div>
      <button class="btn btn-danger" id="borrarB">Quitar bloqueo</button>`, m => {
      m.querySelector('#borrarB').addEventListener('click', e => conBoton(e.target, async () => { await Datos.borrarBloqueo(b.id); cerrar(); toast('Bloqueo quitado'); refrescar(); }));
    });
  }

  function refrescar() { if (st.vista === 'agenda') verAgenda(); else if (st.vista === 'inicio') verInicio(); else if (st.vista === 'clientes') verClientes(); }

  // ---------- + (nuevo turno / bloqueo) ----------
  $('fab').addEventListener('click', () => {
    abrir(`${cabecera('¿Qué querés agregar?')}
      <div class="opciones">
        <button class="opcion" id="opT"><i>✂</i><div><b>Nuevo turno</b><span>Para alguien que te escribió o vino al local</span></div></button>
        <button class="opcion" id="opB"><i>⛔</i><div><b>Bloquear horario</b><span>Un trámite, vacaciones o un día que no abrís</span></div></button>
      </div>`, m => {
      m.querySelector('#opT').addEventListener('click', () => formTurno({ fecha: st.vista === 'agenda' ? st.fecha : T.hoy() }));
      m.querySelector('#opB').addEventListener('click', () => formBloqueo(st.vista === 'agenda' ? st.fecha : T.hoy()));
    });
  });

  function formTurno({ fecha, hora, cliente }) {
    const activos = st.servicios.filter(s => s.activo);
    let elegido = cliente || null;
    abrir(`${cabecera('Nuevo turno')}
      <div id="zonaCliente"></div>
      <label>Servicio<select id="ftServ">${activos.map(s => `<option value="${s.id}">${esc(s.nombre)} · ${durTexto(s.duracion_min)} · ${T.plata(s.precio)}</option>`).join('')}</select></label>
      <div class="fila">
        <label>Día<input type="date" id="ftFecha" value="${fecha}"></label>
        <label>Hora<select id="ftHora"></select></label>
      </div>
      <label id="ftOtraW" hidden>Otro horario<input type="time" id="ftOtra" step="300" value="${hora || ''}"></label>
      <label>Notas (opcional)<input id="ftNotas" placeholder="Ej: viene con el hijo"></label>
      <p class="error" id="ftError" hidden></p>
      <button class="btn btn-gold" id="ftGuardar">Guardar turno</button>`, m => {
      const zona = m.querySelector('#zonaCliente');
      function pintarCliente() {
        if (elegido) {
          zona.innerHTML = `<label>Cliente</label><div class="elegido"><div class="avatar">${iniciales(elegido.nombre)}</div><div><b>${esc(elegido.nombre)}</b><span>${esc(telLindo(elegido.telefono))} ${esc(elegido.email || '')}</span></div><button class="link-btn" id="cambiarCli">Cambiar</button></div>`;
          zona.querySelector('#cambiarCli').addEventListener('click', () => { elegido = null; pintarCliente(); });
          return;
        }
        zona.innerHTML = `<label>Cliente<input id="ftBuscar" placeholder="Buscá un cliente o escribí el nombre de uno nuevo" autocomplete="off"></label>
          <div class="resultados" id="ftRes"></div>
          <div class="fila"><label>Celular<input id="ftTel" type="tel" inputmode="tel" placeholder="3794 123456"></label><label>Mail (opcional)<input id="ftMail" type="email" placeholder="para mandarle la confirmación"></label></div>`;
        let timer;
        zona.querySelector('#ftBuscar').addEventListener('input', e => {
          clearTimeout(timer);
          const q = e.target.value.trim();
          timer = setTimeout(async () => {
            const res = zona.querySelector('#ftRes');
            if (q.length < 2) { res.innerHTML = ''; return; }
            const lista = (await Datos.clientes(q)).slice(0, 8);
            res.innerHTML = lista.map(c => `<button data-id="${c.id}">${esc(c.nombre)}<span>${esc(telLindo(c.telefono))}</span></button>`).join('');
            res.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { elegido = lista.find(c => c.id === +b.dataset.id); pintarCliente(); }));
          }, 250);
        });
      }
      pintarCliente();

      const selHora = m.querySelector('#ftHora');
      async function cargarHoras() {
        selHora.innerHTML = '<option>Buscando…</option>';
        let libres = [];
        try { libres = await Datos.libres(m.querySelector('#ftFecha').value, +m.querySelector('#ftServ').value); } catch (e) { /* sigue con "otro" */ }
        const horas = libres.map(T.hm);
        selHora.innerHTML = horas.map(h => `<option ${h === hora ? 'selected' : ''}>${h}</option>`).join('') + '<option value="otro">Otro horario…</option>';
        if (hora && !horas.includes(hora)) selHora.value = 'otro';
        m.querySelector('#ftOtraW').hidden = selHora.value !== 'otro';
      }
      selHora.addEventListener('change', () => { m.querySelector('#ftOtraW').hidden = selHora.value !== 'otro'; });
      m.querySelector('#ftFecha').addEventListener('change', cargarHoras);
      m.querySelector('#ftServ').addEventListener('change', cargarHoras);
      cargarHoras();

      m.querySelector('#ftGuardar').addEventListener('click', async e => {
        const err = m.querySelector('#ftError'); err.hidden = true;
        const h = selHora.value === 'otro' ? m.querySelector('#ftOtra').value : selHora.value;
        const datos = { servicio_id: +m.querySelector('#ftServ').value, inicio: T.fecha(m.querySelector('#ftFecha').value, h).toISOString(), notas: m.querySelector('#ftNotas').value.trim() };
        if (elegido) datos.cliente_id = elegido.id;
        else {
          datos.nombre = (m.querySelector('#ftBuscar').value || '').trim();
          datos.telefono = m.querySelector('#ftTel').value; datos.email = m.querySelector('#ftMail').value.trim();
          if (!datos.nombre) { err.textContent = 'Poné el nombre del cliente.'; err.hidden = false; return; }
        }
        if (!/^\d\d:\d\d$/.test(h || '')) { err.textContent = 'Elegí un horario.'; err.hidden = false; return; }
        try {
          await conBoton(e.target, () => Datos.cargarTurno(datos));
          cerrar(); toast('Turno guardado');
          st.fecha = m.querySelector('#ftFecha').value; if (st.vista !== 'agenda') ir('agenda'); else verAgenda();
        } catch (x) { err.textContent = Datos.mensaje(x); err.hidden = false; }
      });
    });
  }

  function formBloqueo(fecha) {
    abrir(`${cabecera('Bloquear horario')}
      <label class="check"><input type="checkbox" id="fbTodo"> Todo el día (o varios días)</label>
      <div class="fila"><label>Desde el día<input type="date" id="fbF1" value="${fecha}"></label><label id="fbH1w">Hora<input type="time" id="fbH1" value="12:00" step="300"></label></div>
      <div class="fila"><label>Hasta el día<input type="date" id="fbF2" value="${fecha}"></label><label id="fbH2w">Hora<input type="time" id="fbH2" value="13:00" step="300"></label></div>
      <label>Motivo (solo lo ves vos)<input id="fbMotivo" placeholder="Ej: trámite, vacaciones"></label>
      <p class="error" id="fbError" hidden></p>
      <button class="btn btn-gold" id="fbGuardar">Bloquear</button>`, m => {
      const todo = m.querySelector('#fbTodo');
      todo.addEventListener('change', () => { m.querySelector('#fbH1w').hidden = m.querySelector('#fbH2w').hidden = todo.checked; });
      m.querySelector('#fbF1').addEventListener('change', e => { if (m.querySelector('#fbF2').value < e.target.value) m.querySelector('#fbF2').value = e.target.value; });
      m.querySelector('#fbGuardar').addEventListener('click', async e => {
        const f1 = m.querySelector('#fbF1').value, f2 = m.querySelector('#fbF2').value;
        const inicio = todo.checked ? T.fecha(f1) : T.fecha(f1, m.querySelector('#fbH1').value);
        const fin = todo.checked ? T.fecha(T.sumarDias(f2, 1)) : T.fecha(f2, m.querySelector('#fbH2').value);
        const err = m.querySelector('#fbError');
        if (!(fin > inicio)) { err.textContent = 'El final tiene que ser después del inicio.'; err.hidden = false; return; }
        await conBoton(e.target, () => Datos.crearBloqueo({ inicio: inicio.toISOString(), fin: fin.toISOString(), motivo: m.querySelector('#fbMotivo').value.trim() || null }));
        cerrar(); toast('Horario bloqueado. Los turnos que ya estaban siguen en pie.'); refrescar();
      });
    });
  }

  // ---------- INICIO (resumen) ----------
  async function verInicio() {
    const v = $('v-inicio');
    v.innerHTML = '<p class="vacio">Cargando…</p>';
    const hoy = T.hoy();
    const mesIni = hoy.slice(0, 8) + '01';
    const [a, mm] = hoy.slice(0, 7).split('-').map(Number);
    const mesFin = mm === 12 ? `${a + 1}-01-01` : `${a}-${String(mm + 1).padStart(2, '0')}-01`;
    const ayer21 = T.fecha(T.sumarDias(hoy, -1), '21:00');
    try {
      const [mes, recientes, nuevos] = await Promise.all([
        Datos.turnos(T.fecha(mesIni).toISOString(), T.fecha(mesFin).toISOString()),
        Datos.turnos(T.fecha(T.sumarDias(hoy, -1)).toISOString(), T.fecha(T.sumarDias(hoy, 62)).toISOString()),
        Datos.clientesNuevosDesde(T.fecha(mesIni).toISOString()),
      ]);
      // Cuentas exactas, sacadas turno por turno de la agenda:
      // "válidos" = confirmados + los que vinieron (sin cancelados ni faltas)
      const suma = (l, f) => l.reduce((s, t) => s + Number(f(t) || 0), 0);
      const validos = mes.filter(t => !libera(t));
      const vinieron = mes.filter(t => t.estado === 'asistio');
      const futuros = validos.filter(t => t.estado === 'confirmado' && +new Date(t.inicio) > Date.now());
      const sinMarcar = validos.filter(t => t.estado === 'confirmado' && +new Date(t.inicio) <= Date.now());
      const pagados = mes.filter(t => t.pagado != null);
      const cobrado = suma(pagados, t => t.pagado);
      const porCobrar = suma(vinieron.filter(t => t.pagado == null), t => t.precio);
      const reservado = suma(futuros, t => t.precio);
      const porMedio = {};
      pagados.forEach(t => { const k = t.medio_pago || 'Sin medio'; porMedio[k] = (porMedio[k] || 0) + Number(t.pagado); });
      const faltas = mes.filter(t => t.estado === 'no_asistio').length;
      const cancel = mes.filter(t => t.estado === 'cancelado');
      const deHoy = recientes.filter(t => T.ymd(t.inicio) === hoy && !libera(t));
      const proximos = deHoy.filter(t => +new Date(t.fin) > Date.now());
      const noche = recientes.filter(t => t.origen === 'web' && !libera(t) && new Date(t.creado) >= ayer21);
      const web = validos.filter(t => t.origen === 'web').length, neg = validos.length - web;
      const pct = n => validos.length ? (n / validos.length * 100) : 0;
      const pctTxt = n => validos.length ? ` (${Math.round(pct(n))}%)` : '';
      const nombreMes = T.MESES[mm - 1];

      v.innerHTML = `<div class="cards">
        <div class="card"><div class="card-tit"><i>☾</i>Mientras dormías</div>
          <div class="kpis"><div><div class="grande">${noche.length}</div><span class="muted small">reservas nuevas</span></div>
          <div><div class="grande">${T.plata(noche.reduce((s, t) => s + Number(t.precio), 0))}</div><span class="muted small">reservado</span></div></div>
          <p class="muted small" style="margin-top:10px">Desde las 21 hs de ayer</p></div>

        <div class="card"><div class="card-tit"><i class="oro">✂</i>Hoy · ${deHoy.length} turno${deHoy.length === 1 ? '' : 's'}</div>
          ${proximos.length ? proximos.slice(0, 5).map(t => `<div class="proximo"><span>${T.hm(t.inicio)} · ${esc(t.nombre_cliente)}</span><span class="muted">${esc(t.servicio_nombre)}</span></div>`).join('') : '<p class="muted">No quedan turnos por hoy.</p>'}
        </div>

        <div class="card"><div class="card-tit"><i class="oro">★</i>Resumen de ${nombreMes}</div>
          <div class="kpis">
            <div class="kpi"><span>Turnos</span><b>${validos.length}</b></div>
            <div class="kpi"><span>Vinieron</span><b>${vinieron.length}</b></div>
            <div class="kpi"><span>Cobrado</span><b class="oro">${T.plata(cobrado)}</b></div>
            <div class="kpi"><span>Ticket promedio</span><b>${T.plata(pagados.length ? cobrado / pagados.length : 0)}</b></div>
            <div class="kpi"><span>Por cobrar</span><b>${T.plata(porCobrar)}</b></div>
            <div class="kpi"><span>Reservado a futuro</span><b>${T.plata(reservado)}</b></div>
            <div class="kpi"><span>Clientes nuevos</span><b>${nuevos}</b></div>
            <div class="kpi"><span>Faltas / cancelados</span><b>${faltas} / ${cancel.length}</b></div>
          </div>
          ${Object.keys(porMedio).length ? `<p class="muted small" style="margin-top:10px">Cobrado por medio: ${Object.entries(porMedio).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${esc(k)} <b>${T.plata(v)}</b>`).join(' · ')}</p>` : ''}
          ${sinMarcar.length ? `<p class="muted small">Hay ${sinMarcar.length} turno${sinMarcar.length === 1 ? '' : 's'} que ya pasaron sin marcar (vino / no vino).</p>` : ''}
          <p class="muted small">Cobrado = lo que registraste en "Cobrar". Por cobrar = los que vinieron y todavía no anotaste el pago. ${(n => n ? `${n} cancelaci${n === 1 ? 'ón fue' : 'ones fueron'} sobre la hora.` : '')(cancel.filter(t => t.motivo === 'sobre_la_hora').length)}</p></div>

        <div class="card"><div class="card-tit"><i>◔</i>Origen de reservas · ${nombreMes}</div>
          <div class="barra"><i style="width:${pct(web)}%;background:var(--gold)"></i><i style="width:${pct(neg)}%;background:var(--violet)"></i></div>
          <div class="ley"><span style="--c:var(--gold)">Página de reservas</span><b>${web}${pctTxt(web)}</b></div>
          <div class="ley"><span style="--c:var(--violet)">Cargadas por vos</span><b>${neg}${pctTxt(neg)}</b></div>
          <p class="muted small" style="margin-top:8px">Sobre los ${validos.length} turnos del mes (sin cancelados ni faltas).</p>
        </div>
      </div>`;
    } catch (e) { v.innerHTML = `<p class="vacio">${esc(Datos.mensaje(e))}</p>`; }
  }

  // ---------- CLIENTES ----------
  let busqTimer;
  $('buscarCliente').addEventListener('input', () => { clearTimeout(busqTimer); busqTimer = setTimeout(verClientes, 250); });
  const diasDesde = ts => Math.floor((Date.now() - +new Date(ts)) / 864e5);
  $('btnExtranamos').addEventListener('click', () => { st.extranamos = !st.extranamos; verClientes(); });
  async function verClientes() {
    const q = $('buscarCliente').value;
    $('btnExtranamos').classList.toggle('on', !!st.extranamos);
    $('btnExtranamos').textContent = `💈 No vienen hace +${(st.config && st.config.dias_sin_venir) || 14} días`;
    if (st.extranamos) return verExtranamos(q);
    try {
      const lista = await Datos.clientes(q);
      $('clientesCuenta').textContent = `${lista.length} cliente${lista.length === 1 ? '' : 's'}${q ? ' encontrados' : ''}`;
      const mostrar = lista.slice(0, 300);
      $('listaClientes').innerHTML = mostrar.map(c => `<button class="cli" data-id="${c.id}"><div class="avatar">${iniciales(c.nombre)}</div>
        <div><b>${esc(c.nombre)}</b><span>${esc(telLindo(c.telefono) || c.email || 'Sin contacto')}</span>${alertaCliente(c)}</div>
        <div class="der">${c.visitas} corte${c.visitas == 1 ? '' : 's'}<br>${c.ultima_visita ? 'vino el ' + T.ymd(c.ultima_visita).split('-').reverse().slice(0, 2).join('/') : c.proximo_turno ? 'tiene turno' : ''}</div></button>`).join('')
        + (lista.length > mostrar.length ? '<p class="muted small">Mostrando 300. Buscá para encontrar al resto.</p>' : '')
        || '<p class="vacio">Todavía no hay clientes. Se agregan solos cuando reservan, o podés importar los de AgendaPro.</p>';
      $('listaClientes').querySelectorAll('.cli').forEach(b => b.addEventListener('click', () => detalleCliente(+b.dataset.id)));
    } catch (e) { $('listaClientes').innerHTML = `<p class="vacio">${esc(Datos.mensaje(e))}</p>`; }
  }

  // Lista "Te extrañamos": clientes que vinieron alguna vez y no vuelven hace rato
  async function verExtranamos(q) {
    const cfg = st.config || {};
    const dias = cfg.dias_sin_venir || 14;
    try {
      const lista = (await Datos.clientes(q))
        .filter(c => c.ultima_visita && !c.proximo_turno && diasDesde(c.ultima_visita) >= dias && c.telefono)
        .sort((a, b) => +new Date(a.ultima_visita) - +new Date(b.ultima_visita));
      $('clientesCuenta').textContent = `${lista.length} cliente${lista.length === 1 ? '' : 's'} que no vienen hace más de ${dias} días y no tienen turno`;
      const texto = c => String(cfg.texto_extranamos || '').replace(/\{nombre\}/g, c.nombre.split(' ')[0])
        .replace(/\{dias\}/g, diasDesde(c.ultima_visita)).replace(/\{link\}/g, linkReservas());
      $('listaClientes').innerHTML = `<details class="bloque ext-cfg"><summary>✎ Cambiar el mensaje o los días</summary>
          <p class="ayuda">Podés usar <code>{nombre}</code> <code>{dias}</code> <code>{link}</code> (el link para reservar).</p>
          <label>Mensaje<textarea id="extTexto">${esc(cfg.texto_extranamos || '')}</textarea></label>
          <label>Mostrar a los que no vienen hace más de (días)<input type="number" id="extDias" min="3" max="365" value="${dias}"></label>
          <button class="btn btn-gold btn-sm" id="extGuardar">Guardar</button></details>`
        + (lista.map(c => `<div class="cli ext"><div class="avatar">${iniciales(c.nombre)}</div>
          <button class="ext-info" data-id="${c.id}"><b>${esc(c.nombre)}</b><span>Hace ${diasDesde(c.ultima_visita)} días · ${c.visitas} corte${c.visitas == 1 ? '' : 's'}</span>${alertaCliente(c)}</button>
          <a class="btn btn-gold btn-sm der" target="_blank" rel="noopener" href="${wa(c.telefono)}?text=${encodeURIComponent(texto(c))}">WhatsApp</a></div>`).join('')
        || '<p class="vacio">¡Nadie! Todos tus clientes vinieron hace poco o ya tienen turno.</p>');
      $('listaClientes').querySelectorAll('.ext-info').forEach(b => b.addEventListener('click', () => detalleCliente(+b.dataset.id)));
      $('extGuardar').addEventListener('click', e => guardarConfig(e.target, {
        texto_extranamos: $('extTexto').value, dias_sin_venir: Math.max(3, Math.min(365, +$('extDias').value || 14)),
      }).then(verClientes));
    } catch (e) { $('listaClientes').innerHTML = `<p class="vacio">${esc(Datos.mensaje(e))}</p>`; }
  }

  async function detalleCliente(id) {
    const c = await Datos.cliente(id);
    if (!c) return;
    const hist = await Datos.historial(id);
    const medios = {};
    hist.filter(t => t.pagado != null).forEach(t => { const k = t.medio_pago || 'Sin medio'; medios[k] = (medios[k] || 0) + 1; });
    const malos = (c.faltas || 0) + (c.llegadas_tarde || 0) + (c.cancelaciones_tarde || 0);
    const cumple = c.visitas + malos ? Math.round(c.visitas / (c.visitas + malos) * 100) : null;
    abrir(`${cabecera(esc(c.nombre))}
      <div class="acciones">
        ${c.telefono ? '<button class="btn btn-gold btn-sm" id="dcWa">WhatsApp</button>' : ''}
        <button class="btn btn-violet btn-sm" id="dcTurno">Darle un turno</button>
      </div>
      <div class="ficha">
        <div class="grande"><b>${c.visitas}</b><span>corte${c.visitas == 1 ? '' : 's'}</span></div>
        <div><b class="${c.cancelaciones ? 'rojo' : ''}">${c.cancelaciones}</b><span>cancelaciones${c.cancelaciones_tarde ? ` (${c.cancelaciones_tarde} sobre la hora)` : ''}</span></div>
        <div><b class="${c.faltas ? 'rojo' : ''}">${c.faltas}</b><span>no vino</span></div>
        <div><b class="${c.llegadas_tarde ? 'rojo' : ''}">${c.llegadas_tarde}</b><span>llegó tarde</span></div>
      </div>
      <div class="datos">
        ${cumple != null ? `<div><span>Cumplidor</span><b class="${cumple >= 90 ? 'verde' : cumple < 70 ? 'rojo' : ''}">${cumple}% de las veces</b></div>` : ''}
        <div><span>Última visita</span><b>${c.ultima_visita ? `${fechaCorta(c.ultima_visita)} (hace ${diasDesde(c.ultima_visita)} días)` : '—'}</b></div>
        <div><span>Próximo turno</span><b>${c.proximo_turno ? `${fechaCorta(c.proximo_turno)} ${T.hm(c.proximo_turno)}` : '—'}</b></div>
        <div><span>Total pagado</span><b>${T.plata(c.total_pagado || 0)}</b></div>
        <div><span>Cómo paga</span><b>${Object.keys(medios).length ? Object.entries(medios).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${esc(k)} (${n})`).join(', ') : '—'}</b></div>
        <div><span>Tarjeta de sellos</span><b>${sellosTxt(c.sellos_total || 0)}</b></div>
      </div>
      <label>Nombre<input id="dcNom" value="${esc(c.nombre)}"></label>
      <div class="fila"><label>Celular<input id="dcTel" value="${esc(c.telefono || '')}" inputmode="tel"></label><label>Mail<input id="dcMail" value="${esc(c.email || '')}" type="email"></label></div>
      <label>Notas<textarea id="dcNotas" placeholder="Ej: le gusta el fade bajo, alérgico a tal producto">${esc(c.notas || '')}</textarea></label>
      <button class="btn btn-line" id="dcGuardar">Guardar cambios</button>
      <label>Historial · ${hist.length} turno${hist.length === 1 ? '' : 's'}</label>
      <div class="historial">${hist.length ? hist.map(t => `<div><span>${fechaCorta(t.inicio)} ${T.hm(t.inicio)} · ${esc(t.servicio_nombre)}${t.pagado != null ? `<small class="muted"> · ${cobroTxt(t)}</small>` : ''}</span><span class="estado ${t.estado}">${etiqueta(t)}</span></div>`).join('') : '<p class="muted small">Sin turnos todavía.</p>'}</div>
      <p class="muted small">Cliente desde ${T.ymd(c.creado).split('-').reverse().join('/')} · ${{ web: 'se registró en la web', negocio: 'lo cargaste vos', importado: 'importado de AgendaPro' }[c.origen]}</p>`, m => {
      m.querySelector('#dcTurno').addEventListener('click', () => formTurno({ fecha: T.hoy(), cliente: c }));
      const dcw = m.querySelector('#dcWa');
      if (dcw) dcw.addEventListener('click', () => elegirWhatsapp(c.telefono, { cliente_id: c.id, nombre: c.nombre }));
      m.querySelector('#dcGuardar').addEventListener('click', e => conBoton(e.target, async () => {
        await Datos.guardarCliente({ id, nombre: m.querySelector('#dcNom').value.trim() || c.nombre, telefono: m.querySelector('#dcTel').value, email: m.querySelector('#dcMail').value.trim(), notas: m.querySelector('#dcNotas').value.trim() });
        toast('Cliente guardado'); if (st.vista === 'clientes') verClientes();
      }));
    });
  }

  // ---------- Importar clientes (Excel o CSV de AgendaPro) ----------
  $('btnImportar').addEventListener('click', () => {
    abrir(`${cabecera('Importar clientes')}
      <p class="muted">Subí el archivo que bajaste de AgendaPro (Clientes → Base de clientes → Acciones → Descargar). Sirve Excel o CSV. Si un cliente ya existe (mismo celular o mail) no se duplica.</p>
      <input type="file" id="archivo" accept=".xlsx,.xls,.csv,text/csv">
      <div id="impPrev"></div>`, m => {
      m.querySelector('#archivo').addEventListener('change', async e => {
        const f = e.target.files[0]; if (!f) return;
        const prev = m.querySelector('#impPrev');
        prev.innerHTML = '<p class="muted">Leyendo archivo…</p>';
        try {
          const filas = await leerPlanilla(f);
          const { filas: clientes, mapa } = mapearColumnas(filas);
          if (!clientes.length) { prev.innerHTML = '<p class="error">No encontré columnas de nombre, celular o mail. Pasale el archivo a Lautaro.</p>'; return; }
          prev.innerHTML = `<p>Encontré <b>${clientes.length}</b> clientes. Columnas que voy a usar: ${Object.entries(mapa).map(([k, v]) => `<b>${esc(v)}</b> → ${k}`).join(', ')}</p>
            <div class="tabla-prev"><table><tr><th>Nombre</th><th>Celular</th><th>Mail</th></tr>${clientes.slice(0, 5).map(c => `<tr><td>${esc(c.nombre)}</td><td>${esc(c.telefono)}</td><td>${esc(c.email)}</td></tr>`).join('')}</table></div>
            <button class="btn btn-gold" id="confirmarImp" style="margin-top:12px;width:100%">Importar ${clientes.length} clientes</button>`;
          prev.querySelector('#confirmarImp').addEventListener('click', ev => conBoton(ev.target, async () => {
            const r = await Datos.importarClientes(clientes);
            prev.innerHTML = `<p>¡Listo! <b>${r.nuevos}</b> nuevos, <b>${r.actualizados}</b> ya estaban (se completaron datos), <b>${r.salteados}</b> sin nombre o contacto.</p>`;
            verClientes();
          }));
        } catch (x) { console.error(x); prev.innerHTML = '<p class="error">No pude leer el archivo. Probá guardarlo como CSV.</p>'; }
      });
    });
  });

  function cargarScript(src) {
    return new Promise((ok, mal) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = mal; document.head.appendChild(s); });
  }
  async function leerPlanilla(f) {
    if (/\.csv$/i.test(f.name) || f.type === 'text/csv') return leerCsv(await f.text());
    if (!window.XLSX) await cargarScript('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js');
    const wb = XLSX.read(await f.arrayBuffer(), { type: 'array', raw: false });
    return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false });
  }
  // CSV simple: acepta coma o punto y coma, y comillas
  function leerCsv(texto) {
    texto = texto.replace(/^\uFEFF/, '');
    const primera = texto.split(/\r?\n/)[0] || '';
    const sep = (primera.match(/;/g) || []).length > (primera.match(/,/g) || []).length ? ';' : ',';
    const filas = []; let fila = [], campo = '', comillas = false;
    for (let i = 0; i < texto.length; i++) {
      const ch = texto[i];
      if (comillas) {
        if (ch === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
        else if (ch === '"') comillas = false;
        else campo += ch;
      } else if (ch === '"') comillas = true;
      else if (ch === sep) { fila.push(campo); campo = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && texto[i + 1] === '\n') i++;
        fila.push(campo); filas.push(fila); fila = []; campo = '';
      } else campo += ch;
    }
    if (campo || fila.length) { fila.push(campo); filas.push(fila); }
    const [cab, ...resto] = filas.filter(r => r.some(c => c.trim()));
    return (resto || []).map(r => Object.fromEntries(cab.map((c, i) => [c.trim(), r[i] ?? ''])));
  }
  // Adivina qué columna es qué, por el nombre del encabezado
  function mapearColumnas(filas) {
    if (!filas.length) return { filas: [], mapa: {} };
    const sinTilde = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    const cols = Object.keys(filas[0]);
    const buscar = (...pistas) => cols.find(c => pistas.some(p => sinTilde(c).includes(p)));
    const mapa = {};
    const cNombre = buscar('nombre completo') || buscar('nombre', 'name', 'cliente');
    const cApellido = buscar('apellido', 'last name');
    const cTel = buscar('celular', 'movil', 'telefono', 'phone', 'whatsapp', 'tel');
    const cMail = buscar('mail', 'correo');
    const cNotas = buscar('nota', 'comentario', 'observ');
    if (cNombre) mapa.nombre = cNombre + (cApellido && cApellido !== cNombre ? ' + ' + cApellido : '');
    if (cTel) mapa.celular = cTel;
    if (cMail) mapa.mail = cMail;
    if (cNotas) mapa.notas = cNotas;
    if (!cNombre || (!cTel && !cMail)) return { filas: [], mapa };
    const out = filas.map(f => ({
      nombre: [f[cNombre], cApellido && cApellido !== cNombre ? f[cApellido] : ''].map(x => String(x || '').trim()).filter(Boolean).join(' '),
      telefono: cTel ? String(f[cTel] || '') : '', email: cMail ? String(f[cMail] || '').trim() : '', notas: cNotas ? String(f[cNotas] || '') : '',
    })).filter(c => c.nombre);
    return { filas: out, mapa };
  }


  // ---------- MI PÁGINA (lo que ven los clientes) ----------
  async function verPagina() {
    const v = $('v-pagina');
    v.innerHTML = '<p class="vacio">Cargando…</p>';
    let guardado;
    try { guardado = await Datos.contenido(); } catch (e) { v.innerHTML = `<p class="vacio">${esc(Datos.mensaje(e))}</p>`; return; }
    const c = { ...CONTENIDO_BASE, ...guardado };
    let galeria = Array.isArray(c.galeria) ? [...c.galeria] : [];
    const campo = (clave, etiqueta, tipo = 'input', ayuda = '') => tipo === 'area'
      ? `<label>${etiqueta}<textarea data-clave="${clave}">${esc(c[clave])}</textarea>${ayuda ? `<span class="ayuda">${ayuda}</span>` : ''}</label>`
      : `<label>${etiqueta}<input data-clave="${clave}" value="${esc(c[clave])}">${ayuda ? `<span class="ayuda">${ayuda}</span>` : ''}</label>`;
    const foto = (clave, etiqueta, redonda) => `<div class="foto-edit ${redonda ? 'redonda' : ''}"><img src="${esc(Contenido.urlSegura(c[clave]))}" alt="" data-prev="${clave}">
      <div><b>${etiqueta}</b><br><span class="btn btn-line btn-sm subir" style="margin-top:8px">Cambiar foto<input type="file" accept="image/*" data-foto="${clave}"></span></div></div>`;

    v.innerHTML = `
      <div class="bloque ver-pagina"><div><b>Esto es lo que ven tus clientes</b><br><span class="ayuda">Lo que pongas entre *asteriscos* sale en dorado. Los servicios y precios se cambian en Menú.</span></div>
        <a class="btn btn-gold btn-sm" href="../" target="_blank" rel="noopener">Ver mi página</a></div>
      <div class="bloque" data-seccion><h2>Portada</h2>
        ${campo('hero_titulo', 'Título grande')}
        ${campo('hero_texto', 'Texto de abajo', 'area')}
        ${campo('hero_pill', 'Cartelito de arriba', 'input', 'Ej: tus estrellas en Google')}
        <button class="btn btn-gold" data-guardar>Guardar portada</button></div>
      <div class="bloque" data-seccion><h2>Sobre vos</h2>
        ${foto('foto_charlie', 'Tu foto')}
        ${campo('sobre_titulo', 'Título')}
        ${campo('sobre_texto', 'Tu historia', 'area')}
        ${campo('sobre_puntos', 'Puntos destacados', 'area', 'Uno por renglón')}
        ${foto('foto_leroy', 'Foto de Leroy', true)}
        ${campo('leroy_texto', 'Texto de Leroy', 'area')}
        <button class="btn btn-gold" data-guardar>Guardar</button></div>
      <div class="bloque"><h2>Galería</h2>
        <p class="ayuda">Tus trabajos. Las flechas cambian el orden.</p>
        <div class="galeria-edit" id="galEdit"></div>
        <span class="btn btn-violet subir">+ Agregar fotos<input type="file" accept="image/*" multiple id="galSubir"></span></div>
      <div class="bloque" data-seccion><h2>Contacto</h2>
        ${campo('direccion', 'Dirección')}
        ${campo('horario_corto', 'Horario (corto, va en la portada)')}
        ${campo('horario_largo', 'Horario (completo, va en contacto)', 'area')}
        ${campo('instagram', 'Instagram', 'input', 'Solo el usuario, sin @')}
        <button class="btn btn-gold" data-guardar>Guardar contacto</button></div>`;

    v.querySelectorAll('[data-guardar]').forEach(b => b.addEventListener('click', () => conBoton(b, async () => {
      for (const el of b.closest('[data-seccion]').querySelectorAll('[data-clave]')) {
        const val = el.value.trim();
        if (val !== String(c[el.dataset.clave] ?? '')) { await Datos.guardarContenido(el.dataset.clave, val); c[el.dataset.clave] = val; }
      }
      toast('Listo, ya se ve en tu página');
    })));

    v.querySelectorAll('[data-foto]').forEach(inp => inp.addEventListener('change', async () => {
      const f = inp.files[0]; if (!f) return;
      const caja = inp.parentElement; caja.firstChild.textContent = 'Subiendo…';
      try {
        const url = await Datos.subirFoto(f);
        await Datos.guardarContenido(inp.dataset.foto, url);
        v.querySelector(`[data-prev="${inp.dataset.foto}"]`).src = url;
        toast('Foto cambiada');
      } catch (e) { toast(Datos.mensaje(e)); }
      caja.firstChild.textContent = 'Cambiar foto'; inp.value = '';
    }));

    const gal = v.querySelector('#galEdit');
    const guardarGaleria = async () => { await Datos.guardarContenido('galeria', galeria); };
    function pintarGaleria() {
      gal.innerHTML = galeria.map((u, i) => `<figure><img src="${esc(Contenido.urlSegura(u))}" alt="">
        <button class="quitar" data-i="${i}" aria-label="Quitar">✕</button>
        <div class="mover">${i > 0 ? `<button data-izq="${i}" aria-label="Antes">‹</button>` : ''}${i < galeria.length - 1 ? `<button data-der="${i}" aria-label="Después">›</button>` : ''}</div></figure>`).join('')
        || '<p class="muted small">No hay fotos. Agregá algunas.</p>';
      const cambiar = async fn => { const antes = [...galeria]; fn(); pintarGaleria(); try { await guardarGaleria(); } catch (e) { galeria = antes; pintarGaleria(); toast(Datos.mensaje(e)); } };
      gal.querySelectorAll('.quitar').forEach(b => b.addEventListener('click', () => {
        if (!b.dataset.seguro) { b.dataset.seguro = '1'; b.textContent = '?'; b.title = 'Tocá de nuevo para quitarla'; return; }
        cambiar(() => galeria.splice(+b.dataset.i, 1));
      }));
      gal.querySelectorAll('[data-izq]').forEach(b => b.addEventListener('click', () => cambiar(() => { const i = +b.dataset.izq; [galeria[i - 1], galeria[i]] = [galeria[i], galeria[i - 1]]; })));
      gal.querySelectorAll('[data-der]').forEach(b => b.addEventListener('click', () => cambiar(() => { const i = +b.dataset.der; [galeria[i + 1], galeria[i]] = [galeria[i], galeria[i + 1]]; })));
    }
    pintarGaleria();
    const subir = v.querySelector('#galSubir');
    subir.addEventListener('change', async () => {
      const archivos = [...subir.files]; if (!archivos.length) return;
      const caja = subir.parentElement;
      try {
        for (let i = 0; i < archivos.length; i++) {
          caja.firstChild.textContent = `Subiendo ${i + 1} de ${archivos.length}…`;
          const nueva = [await Datos.subirFoto(archivos[i]), ...galeria];
          await Datos.guardarContenido('galeria', nueva);
          galeria = nueva;
          pintarGaleria();
        }
        toast('Fotos agregadas');
      } catch (e) { toast(Datos.mensaje(e)); }
      caja.firstChild.textContent = '+ Agregar fotos'; subir.value = '';
    });
  }

  // ---------- MENÚ (como el de AgendaPro) ----------
  const MENU = [
    ['Catálogo', [
      ['servicios', 'Servicios y precios', 'Lo que ofrecés, cuánto dura y cuánto sale'],
      ['consumos', 'Consumiciones', 'Café, bebidas y extras que el cliente suma al reservar'],
    ]],
    ['Equipo', [
      ['horario', 'Mi horario', 'Tus días y horas de atención'],
      ['usuarios', 'Usuarios y permisos', 'Quién puede entrar a este panel'],
      ['correos', 'Correos al equipo', 'Quién recibe avisos de reservas por mail'],
    ]],
    ['Tu negocio', [
      ['atencion', 'Datos de atención', 'Dirección y WhatsApp del local'],
      ['pagina', 'Mi página', 'Textos y fotos que ven tus clientes'],
      ['reserva', 'Reserva online', 'Anticipación, intervalos, límites y tarjeta de sellos'],
    ]],
    ['Pagos', [['pagos', 'Medios de pago', 'Los que aceptás (se muestran en la web)']]],
    ['Clientes', [['resenas', 'Reseñas', 'Lo que opinan tus clientes y cuáles se muestran en la web']]],
    ['Mensajes', [
      ['mail', 'Mails al cliente', 'Confirmación al reservar y recordatorio antes del turno'],
      ['whatsapp', 'Plantillas de WhatsApp', 'Mensajes listos para mandar'],
    ]],
    ['Cuenta', [['cuenta', 'Cerrar sesión', 'Salir del panel en este dispositivo']]],
  ];
  const tituloSub = sub => MENU.flatMap(g => g[1]).find(i => i[0] === sub)?.[1] || 'Menú';

  function verMenu() {
    const v = $('v-menu');
    $('titulo').textContent = 'Menú';
    v.innerHTML = MENU.map(([grupo, items]) => `<p class="menu-grupo">${grupo}</p>
      <div class="menu-lista">${items.map(([id, t, d]) => `<button class="menu-item" data-sub="${id}"><div><b>${t}</b><span>${d}</span></div><span class="flecha">›</span></button>`).join('')}</div>`).join('');
    v.querySelectorAll('[data-sub]').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.sub === 'pagina') return ir('pagina');
      abrirSub(b.dataset.sub);
    }));
  }

  function abrirSub(sub) {
    const v = $('v-menu');
    $('titulo').textContent = tituloSub(sub);
    v.innerHTML = `<button class="volver" id="volverMenu">‹ Menú</button><div id="subCuerpo"></div>`;
    v.querySelector('#volverMenu').addEventListener('click', verMenu);
    window.scrollTo(0, 0);
    const cuerpo = v.querySelector('#subCuerpo');
    ({ servicios: subServicios, horario: subHorario, usuarios: subUsuarios, correos: subCorreos, atencion: subAtencion,
      reserva: subReserva, consumos: subConsumos, pagos: subPagos, mail: subMail, whatsapp: subWhatsapp, resenas: subResenas, cuenta: subCuenta })[sub](cuerpo);
  }

  async function guardarConfig(boton, cambios) {
    await conBoton(boton, async () => { await Datos.guardarConfig(cambios); Object.assign(st.config, cambios); toast('Guardado'); });
  }

  // Turnos que entran en un tramo con turnos fijos de "paso" minutos
  const turnosEn = (desde, hasta, paso) => {
    const r = []; const a = T.minutos(desde), b = T.minutos(hasta);
    for (let m = a; m + paso <= b; m += paso) r.push(T.aHm(m));
    return r;
  };
  function subHorario(v) {
    const c = st.config;
    const fijo = c.evitar_huecos === false;
    const paso0 = fijo ? c.intervalo_min : 45;
    const abiertos = new Set(st.horarios.map(h => h.dia));
    const tr0 = tramosDe([...abiertos][0] ?? 1);
    v.innerHTML = `<div class="bloque rapido">
      <h3 class="sub-tit" style="margin-top:0">Forma rápida</h3>
      <p class="ayuda">Elegí los días, de qué hora a qué hora trabajás y cada cuánto es un turno. La agenda se arma sola en turnos de esa duración. Un servicio más largo ocupa también el turno siguiente.</p>
      <div class="dias-chips">${ORDEN_DIAS.map(d => `<button type="button" data-d="${d}" class="${abiertos.has(d) ? 'on' : ''}">${T.DIAS[d].slice(0, 3).replace(/^./, x => x.toUpperCase())}</button>`).join('')}</div>
      <div class="fila"><label>De<input type="time" id="rpDe" step="300" value="${tr0[0] ? tr0[0].desde : '09:00'}"></label><label>A<input type="time" id="rpA" step="300" value="${tr0.length ? tr0[tr0.length - 1].hasta : '21:00'}"></label></div>
      <div class="fila"><label>Descanso desde (opcional)<input type="time" id="rpDd" step="300" value="${tr0.length > 1 ? tr0[0].hasta : ''}"></label><label>Hasta<input type="time" id="rpDh" step="300" value="${tr0.length > 1 ? tr0[1].desde : ''}"></label></div>
      <label>Cada turno dura (min)<input type="number" id="rpPaso" min="10" max="120" step="5" value="${paso0}"></label>
      <p class="ayuda" id="rpPrev"></p>
      <button class="btn btn-gold" id="rpAplicar">Aplicar y guardar</button>
    </div>
    <div class="bloque">
      <h3 class="sub-tit" style="margin-top:0">Forma detallada (minuto a minuto)</h3>
      <p class="ayuda">Para ajustar cada día por separado. Si un día tiene dos tramos, lo del medio es tu descanso. Un día sin tramos queda cerrado. Para un día puntual (feriado, trámite) usá "Bloquear horario" desde el + de la agenda.</p>
      <div id="ajHorarios"></div>
      <button class="btn btn-gold" id="guardarHor">Guardar horario</button></div>`;
    pintarHorarios();
    const q = id => v.querySelector(id).value;
    const tramosRapidos = () => {
      const de = q('#rpDe'), a = q('#rpA'), dd = q('#rpDd'), dh = q('#rpDh');
      if (!de || !a || a <= de) return null;
      if (dd && dh && dd > de && dh < a && dh > dd) return [{ desde: de, hasta: dd }, { desde: dh, hasta: a }];
      return [{ desde: de, hasta: a }];
    };
    const prev = () => {
      const tr = tramosRapidos(), paso = +q('#rpPaso');
      if (!tr || !(paso >= 10)) { v.querySelector('#rpPrev').textContent = 'Revisá los horarios.'; return; }
      const t = tr.flatMap(x => turnosEn(x.desde, x.hasta, paso));
      const sobra = tr.map(x => (T.minutos(x.hasta) - T.minutos(x.desde)) % paso).filter(Boolean);
      v.querySelector('#rpPrev').innerHTML = `<b>${t.length} turnos por día:</b> ${t.join(' · ')}`
        + (sobra.length ? `<br>Ojo: sobran ${sobra.join(' y ')} min al final que no llegan a un turno.` : '');
    };
    v.querySelectorAll('.rapido input').forEach(i => i.addEventListener('input', prev));
    v.querySelectorAll('.dias-chips button').forEach(b => b.addEventListener('click', () => b.classList.toggle('on')));
    prev();
    v.querySelector('#rpAplicar').addEventListener('click', e => {
      const tr = tramosRapidos(), paso = +q('#rpPaso');
      const dias = [...v.querySelectorAll('.dias-chips button.on')].map(b => +b.dataset.d);
      if (!tr) return toast('Revisá los horarios: el "A" tiene que ser después del "De".');
      if (!(paso >= 10 && paso <= 120)) return toast('Poné cuánto dura cada turno.');
      if (!dias.length) return toast('Elegí al menos un día.');
      // Los días elegidos toman el horario nuevo; los demás quedan como estaban
      const filas = st.horarios.filter(h => !dias.includes(h.dia)).map(h => ({ dia: h.dia, desde: h.desde.slice(0, 5), hasta: h.hasta.slice(0, 5) }))
        .concat(dias.flatMap(d => tr.map(x => ({ dia: d, ...x }))));
      conBoton(e.target, async () => {
        await Datos.guardarHorarios(filas);
        await Datos.guardarConfig({ intervalo_min: paso, evitar_huecos: false }); Object.assign(st.config, { intervalo_min: paso, evitar_huecos: false });
        st.horarios = await Datos.horarios(); pintarHorarios(); toast(`Listo: turnos de ${paso} min`);
      });
    });
    v.querySelector('#guardarHor').addEventListener('click', e => {
      const filas = []; let malo = false;
      v.querySelectorAll('.dia-fila').forEach(df => df.querySelectorAll('.tramo').forEach(t => {
        const desde = t.querySelector('.d').value, hasta = t.querySelector('.h').value;
        if (!desde || !hasta) return;
        if (hasta <= desde) malo = true;
        filas.push({ dia: +df.dataset.dia, desde, hasta });
      }));
      if (malo) return toast('Revisá los horarios: el "hasta" tiene que ser después del "desde".');
      conBoton(e.target, async () => { await Datos.guardarHorarios(filas); st.horarios = await Datos.horarios(); toast('Horario guardado'); });
    });
  }

  // Consumiciones: precio 0 = de regalo (el cliente elige una); con precio = se abona en el local
  async function subConsumos(v) {
    v.innerHTML = '<p class="vacio">Cargando…</p>';
    let lista;
    try { lista = await Datos.consumos(); } catch (e) { v.innerHTML = `<p class="vacio">${esc(Datos.mensaje(e))}</p>`; return; }
    function pintar() {
      v.innerHTML = `<div class="bloque">
        <p class="ayuda">Aparecen al reservar, debajo de los horarios ("¿Querés tomar algo? Ver opciones"). Con precio 0 es <b>de regalo</b> y el cliente elige una sola; con precio, se suma y <b>se abona en el local</b>. Lo que eligió lo ves en el turno. Si no hay ninguna activa, la opción no aparece.</p>
        <div style="display:grid;gap:8px">${lista.map((k, i) => `<div class="serv cons" data-i="${i}">
          <div class="cons-foto">${k.foto ? `<img src="${esc(k.foto)}" alt="">` : '<span>Sin foto</span>'}<input type="file" accept="image/*" class="f" hidden></div>
          <input class="n" value="${esc(k.nombre)}" placeholder="Nombre (ej: Café)">
          <input class="d" value="${esc(k.descripcion || '')}" placeholder="Detalle (opcional)">
          <label>Precio (0 = regalo)<input class="p" type="number" min="0" step="500" value="${Number(k.precio)}"></label>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><label class="check"><input type="checkbox" class="a" ${k.activo ? 'checked' : ''}> Activa</label>
            <button class="btn btn-line btn-sm g">Guardar</button>${k.id ? '<button class="btn btn-danger btn-sm b">Borrar</button>' : ''}</div>
        </div>`).join('') || '<p class="muted small">Todavía no cargaste ninguna.</p>'}</div>
        <button class="link-btn" id="nuevoCons">+ Agregar consumición</button></div>`;
      v.querySelector('#nuevoCons').addEventListener('click', () => { lista.push({ id: null, nombre: '', precio: 0, activo: true }); pintar(); });
      v.querySelectorAll('.cons').forEach(row => {
        const k = lista[+row.dataset.i];
        const leer = () => Object.assign(k, { nombre: row.querySelector('.n').value.trim(), descripcion: row.querySelector('.d').value.trim(), precio: +row.querySelector('.p').value || 0, activo: row.querySelector('.a').checked });
        const f = row.querySelector('.f');
        row.querySelector('.cons-foto').addEventListener('click', e => { if (e.target !== f) f.click(); });
        f.addEventListener('change', async () => {
          if (!f.files[0]) return;
          leer(); toast('Subiendo foto…');
          try { k.foto = await Datos.subirFoto(f.files[0]); pintar(); toast('Foto lista. Tocá Guardar.'); } catch (e) { toast(Datos.mensaje(e)); }
        });
        row.querySelector('.g').addEventListener('click', e => {
          leer();
          if (!k.nombre) return toast('Poné un nombre.');
          conBoton(e.target, async () => { await Datos.guardarConsumo(k); lista = await Datos.consumos(); pintar(); toast('Guardada'); });
        });
        const b = row.querySelector('.b');
        if (b) b.addEventListener('click', () => {
          if (!b.dataset.seguro) { b.dataset.seguro = '1'; b.textContent = '¿Seguro?'; return; }
          conBoton(b, async () => { await Datos.borrarConsumo(k.id); lista = await Datos.consumos(); pintar(); toast('Borrada. Los turnos que ya la tenían la siguen mostrando.'); });
        });
      });
    }
    pintar();
  }

  function subServicios(v) {
    v.innerHTML = `<div class="bloque">
      <p class="ayuda">Si destildás "Activo", el servicio deja de aparecer en la web. Los precios se ven en la página y se usan en el resumen del mes.</p>
      <div id="ajServicios" style="display:grid;gap:8px"></div>
      <button class="link-btn" id="nuevoServ">+ Agregar servicio</button></div>`;
    pintarServicios();
    v.querySelector('#nuevoServ').addEventListener('click', () => { st.servicios.push({ id: null, nombre: '', duracion_min: 30, precio: 0, activo: true, orden: st.servicios.length + 1 }); pintarServicios(); });
  }

  async function subUsuarios(v) {
    const [lista, yo] = await Promise.all([Datos.duenos(), Datos.miEmail()]);
    v.innerHTML = `<div class="bloque">
      <p class="ayuda">Estas personas pueden entrar al panel y cambiar todo. Para sumar a alguien: agregá su mail acá y después creale la contraseña en Supabase (Authentication → Add user), como dice la guía.</p>
      <div class="lista">${lista.map(d => `<div class="cli"><div class="avatar">${iniciales(d.nombre || d.email)}</div>
        <div><b>${esc(d.nombre || d.email.split('@')[0])}${d.email === yo ? ' (vos)' : ''}</b><span>${esc(d.email)}</span></div>
        ${d.email === yo ? '' : `<button class="x der" data-borrar="${esc(d.email)}" aria-label="Quitar">✕</button>`}</div>`).join('')}</div>
      <div class="fila"><label>Nombre<input id="nuNom" placeholder="Ej: Lautaro"></label><label>Mail<input id="nuMail" type="email" placeholder="mail@gmail.com"></label></div>
      <button class="btn btn-gold" id="nuAgregar">Agregar usuario</button></div>`;
    v.querySelectorAll('[data-borrar]').forEach(b => b.addEventListener('click', () => {
      if (!b.dataset.seguro) { b.dataset.seguro = '1'; b.textContent = '?'; toast('Tocá de nuevo para quitarle el acceso'); return; }
      conBoton(b, async () => { await Datos.borrarDueno(b.dataset.borrar); toast('Acceso quitado'); subUsuarios(v); });
    }));
    v.querySelector('#nuAgregar').addEventListener('click', e => {
      const email = v.querySelector('#nuMail').value.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast('Revisá el mail.');
      conBoton(e.target, async () => { await Datos.guardarDueno({ email, nombre: v.querySelector('#nuNom').value.trim(), recibe_avisos: false }); toast('Usuario agregado'); subUsuarios(v); });
    });
  }

  async function subCorreos(v) {
    const lista = await Datos.duenos();
    v.innerHTML = `<div class="bloque">
      <p class="ayuda">Cada vez que alguien reserva por la web, les llega un mail a los que tengan esto prendido. Apagalo para quien solo quiera entrar al panel sin recibir avisos.</p>
      ${lista.map(d => `<label class="interruptor"><span><b>${esc(d.nombre || d.email.split('@')[0])}</b><small>${esc(d.email)}</small></span>
        <input type="checkbox" data-email="${esc(d.email)}" ${d.recibe_avisos ? 'checked' : ''}><i></i></label>`).join('')}
      ${st.config.mail_remitente ? '' : '<p class="ayuda">Ojo: los mails todavía no salen porque falta configurar Brevo (ver la guía).</p>'}</div>`;
    v.querySelectorAll('[data-email]').forEach(ch => ch.addEventListener('change', async () => {
      const d = lista.find(x => x.email === ch.dataset.email);
      try { await Datos.guardarDueno({ ...d, recibe_avisos: ch.checked }); d.recibe_avisos = ch.checked; toast(ch.checked ? 'Va a recibir los avisos' : 'Ya no le llegan avisos'); }
      catch (e) { ch.checked = !ch.checked; toast(Datos.mensaje(e)); }
    }));
  }

  async function subAtencion(v) {
    const c = st.config;
    v.innerHTML = `<div class="bloque">
      <label>Dirección<input id="cfDir" value="${esc(c.direccion || '')}"></label>
      <label>WhatsApp del local<input id="cfWa" value="${esc(c.whatsapp || '')}" inputmode="tel"><span class="ayuda">Con código de país, ej: 5493794123456</span></label>
      <button class="btn btn-gold" id="guardarAt">Guardar</button></div>`;
    v.querySelector('#guardarAt').addEventListener('click', async e => {
      const direccion = v.querySelector('#cfDir').value.trim();
      await guardarConfig(e.target, { direccion, whatsapp: v.querySelector('#cfWa').value.replace(/\D/g, '') });
      try { await Datos.guardarContenido('direccion', direccion); } catch (x) { /* la web conserva la anterior */ }
    });
  }

  function subReserva(v) {
    const c = st.config;
    v.innerHTML = `<div class="bloque">
      <label>Cómo se ofrecen los horarios<select id="cfModo">
        <option value="fijo" ${c.evitar_huecos === false ? 'selected' : ''}>Turnos fijos (ej: cada 45 min desde que abrís)</option>
        <option value="libre" ${c.evitar_huecos !== false ? 'selected' : ''}>Libre: cada 15 min, se acomoda a cada servicio</option></select></label>
      <div class="fila"><label id="cfIntLbl">Cada turno dura (min)<input type="number" id="cfInt" min="5" max="120" step="5" value="${c.intervalo_min ?? 45}"></label>
      <label>Reservar con al menos (min) de anticipación<input type="number" id="cfAnt" min="0" step="15" value="${c.anticipacion_min ?? 60}"></label></div>
      <div class="fila"><label>Se puede reservar hasta (días)<input type="number" id="cfDias" min="1" max="120" value="${c.dias_adelante ?? 30}"></label>
      <label>Máximo de turnos futuros por cliente<input type="number" id="cfMax" min="1" max="20" value="${c.max_turnos_por_cliente ?? 3}"></label></div>
      <label>Cortes para uno gratis (tarjeta de sellos)<input type="number" id="cfPremio" min="2" max="50" value="${c.sellos_premio ?? 10}"></label>
      <p class="ayuda" id="cfModoAyuda"></p>
      <p class="ayuda">Por ahora los cambios y cancelaciones los hacés vos desde la agenda (el cliente te avisa por WhatsApp).</p>
      <button class="btn btn-gold" id="guardarRes">Guardar</button></div>`;
    const num = id => +v.querySelector(id).value;
    const modo = () => {
      const fijo = v.querySelector('#cfModo').value === 'fijo';
      v.querySelector('#cfIntLbl').hidden = !fijo;
      v.querySelector('#cfModoAyuda').textContent = fijo
        ? 'Los horarios salen cada turno desde que abrís (9:00, 9:45, 10:30…). Un servicio más largo ocupa también el turno siguiente.'
        : 'Los horarios salen cada 15 min y se acomodan a lo que dura cada servicio, sin dejar huecos sueltos.';
    };
    v.querySelector('#cfModo').addEventListener('change', modo); modo();
    v.querySelector('#guardarRes').addEventListener('click', e => {
      const fijo = v.querySelector('#cfModo').value === 'fijo';
      guardarConfig(e.target, {
        intervalo_min: fijo ? num('#cfInt') : 15, evitar_huecos: !fijo,
        anticipacion_min: num('#cfAnt'), dias_adelante: num('#cfDias'), max_turnos_por_cliente: num('#cfMax'), sellos_premio: num('#cfPremio'),
      });
    });
  }

  async function subPagos(v) {
    const c = { ...CONTENIDO_BASE, ...(await Datos.contenido()) };
    const actuales = String(c.medios_pago || '').split('\n').map(x => x.trim()).filter(Boolean);
    const comunes = ['Efectivo', 'Transferencia', 'Mercado Pago', 'Tarjeta de débito', 'Tarjeta de crédito'];
    const extra = actuales.filter(x => !comunes.includes(x));
    v.innerHTML = `<div class="bloque">
      <p class="ayuda">Los que marques aparecen en la web, en la sección de contacto.</p>
      ${comunes.map(m => `<label class="check"><input type="checkbox" value="${m}" ${actuales.includes(m) ? 'checked' : ''}> ${m}</label>`).join('')}
      <label>Otros o datos extra (uno por renglón)<textarea id="pgExtra" placeholder="Ej: Alias: charlie.studio">${esc(extra.join('\n'))}</textarea></label>
      <button class="btn btn-gold" id="guardarPg">Guardar</button></div>`;
    v.querySelector('#guardarPg').addEventListener('click', e => conBoton(e.target, async () => {
      const elegidos = [...v.querySelectorAll('.check input:checked')].map(x => x.value);
      const otros = v.querySelector('#pgExtra').value.split('\n').map(x => x.trim()).filter(Boolean);
      await Datos.guardarContenido('medios_pago', [...elegidos, ...otros].join('\n'));
      toast('Listo, ya se ve en tu página');
    }));
  }

  function subMail(v) {
    const c = st.config;
    v.innerHTML = `<div class="bloque">
      <p class="ayuda">Se manda solo cuando alguien reserva (y cuando cargás un turno a alguien con mail). Podés usar <code>{nombre}</code> <code>{servicio}</code> <code>{fecha}</code> <code>{hora}</code> <code>{direccion}</code> <code>{sellos}</code>.</p>
      <label>Asunto<input id="cfAsunto" value="${esc(c.mail_asunto || '')}"></label>
      <label>Texto<textarea id="cfTexto" style="min-height:200px">${esc(c.mail_texto || '')}</textarea></label>
      <details><summary class="ayuda">Datos técnicos del envío</summary>
        <div class="fila" style="margin-top:8px"><label>Mail remitente (verificado en Brevo)<input id="cfRem" type="email" value="${esc(c.mail_remitente || '')}"></label><label>Nombre del remitente<input id="cfRemNom" value="${esc(c.mail_remitente_nombre || '')}"></label></div>
      </details>
      <h3 class="sub-tit">Recordatorio antes del turno</h3>
      <label>Mandar el recordatorio<select id="cfRecH">${[[0, 'No mandar'], [2, '2 horas antes'], [3, '3 horas antes'], [6, '6 horas antes'], [12, '12 horas antes'], [24, '1 día antes']].map(([h, t]) => `<option value="${h}" ${+c.recordatorio_horas === h ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label>Asunto del recordatorio<input id="cfRecAsunto" value="${esc(c.recordatorio_asunto || '')}"></label>
      <label>Texto del recordatorio<textarea id="cfRecTexto" style="min-height:180px">${esc(c.recordatorio_texto || '')}</textarea></label>
      <p class="ayuda">Se manda solo, una vez por turno. Si alguien reserva con menos tiempo que eso, no se le manda (ya recibió la confirmación). Si movés el turno, se manda de nuevo para el horario nuevo.</p>
      <button class="btn btn-gold" id="guardarMail">Guardar mails</button></div>`;
    v.querySelector('#guardarMail').addEventListener('click', e => guardarConfig(e.target, {
      mail_asunto: v.querySelector('#cfAsunto').value, mail_texto: v.querySelector('#cfTexto').value,
      recordatorio_horas: +v.querySelector('#cfRecH').value, recordatorio_asunto: v.querySelector('#cfRecAsunto').value, recordatorio_texto: v.querySelector('#cfRecTexto').value,
      mail_remitente: v.querySelector('#cfRem').value.trim() || null, mail_remitente_nombre: v.querySelector('#cfRemNom').value.trim() || "Charlie's Studio",
    }));
  }

  // Reseñas: resumen, cuáles van a la página y cuándo se piden
  async function subResenas(v) {
    v.innerHTML = '<p class="vacio">Cargando…</p>';
    let lista;
    try { lista = await Datos.resenas(); } catch (e) { v.innerHTML = `<p class="vacio">${esc(Datos.mensaje(e))}</p>`; return; }
    const c = st.config;
    const auto = r => r.destacada == null && r.estrellas >= 4 && (r.comentario || '').length >= 8;
    const enPagina = r => !r.oculta && r.comentario && (r.destacada === true || auto(r));
    const visibles = lista.filter(r => !r.oculta);
    const prom = visibles.length ? visibles.reduce((a, r) => a + r.estrellas, 0) / visibles.length : 0;
    const estrellas = n => '★'.repeat(n) + `<span class="apagada">${'★'.repeat(5 - n)}</span>`;
    let filtro = 'todas';
    function pintar() {
      const mostrar = filtro === 'pagina' ? lista.filter(enPagina) : filtro === 'bajas' ? lista.filter(r => r.estrellas <= 3) : lista;
      v.innerHTML = `<div class="bloque res-top">
          <div class="res-prom"><b>${prom ? prom.toFixed(1).replace('.', ',') : '—'}</b><span class="res-est">${estrellas(Math.round(prom))}</span><span>${visibles.length} reseña${visibles.length === 1 ? '' : 's'}</span></div>
          <div class="res-barras">${[5, 4, 3, 2, 1].map(n => { const k = visibles.filter(r => r.estrellas === n).length; return `<div><span>${n}★</span><i><em style="width:${visibles.length ? k / visibles.length * 100 : 0}%"></em></i><b>${k}</b></div>`; }).join('')}</div>
        </div>
        <div class="segmented res-filtro">${[['todas', 'Todas'], ['pagina', 'En la página'], ['bajas', '3★ o menos']].map(([k, t]) => `<button data-f="${k}" class="${filtro === k ? 'on' : ''}">${t}</button>`).join('')}</div>
        <div class="res-lista">${mostrar.map(r => `<div class="res ${r.oculta ? 'oculta' : ''}" data-id="${r.id}">
            <div class="res-cab"><span class="res-est">${estrellas(r.estrellas)}</span><span class="muted small">${fechaCorta(r.creado)}</span></div>
            <b>${esc(r.nombre)}</b> <span class="muted small">· ${esc(r.servicio || '')}</span>
            ${r.comentario ? `<p>“${esc(r.comentario)}”</p>` : '<p class="muted small">Sin comentario</p>'}
            <div class="res-acc">
              ${r.comentario && !r.oculta ? (enPagina(r)
                ? `<button class="btn btn-line btn-sm" data-dest="no">✓ En la página${auto(r) ? ' (automático)' : ''} · Sacar</button>`
                : '<button class="btn btn-violet btn-sm" data-dest="si">Mostrar en la página</button>') : ''}
              <button class="btn btn-line btn-sm" data-ocultar>${r.oculta ? 'Volver a contar' : 'Ocultar'}</button>
            </div></div>`).join('') || '<p class="vacio">Todavía no hay reseñas. Se piden solas por mail después de cada corte.</p>'}</div>
        <details class="bloque"><summary class="ayuda" style="cursor:pointer">⚙ Cómo y cuándo se piden</summary>
          <label>Mandar el pedido de reseña<select id="rsMin">${[[0, 'No pedir'], [10, '10 min después del turno'], [20, '20 min después'], [30, '30 min después'], [60, '1 hora después'], [180, '3 horas después']].map(([m, t]) => `<option value="${m}" ${+c.resena_minutos === m ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          <p class="ayuda">Solo a los turnos marcados "Vino" o cobrados, y una vez por turno. Si lo marcás más tarde, se manda en ese momento.</p>
          <label>Link de tus reseñas de Google<input id="rsGoogle" placeholder="https://g.page/r/.../review" value="${esc(c.google_resenas_url || '')}"></label>
          <p class="ayuda">Google no deja cargar reseñas desde otra página. Por eso, a quien pone 4 o 5 estrellas le aparece un botón para dejarla también en Google. El link lo sacás de tu Perfil de Google → "Pedir reseñas".</p>
          <label>Asunto del mail<input id="rsAsunto" value="${esc(c.resena_asunto || '')}"></label>
          <label>Texto del mail<textarea id="rsTexto" style="min-height:160px">${esc(c.resena_texto || '')}</textarea></label>
          <p class="ayuda">Podés usar <code>{nombre}</code> <code>{servicio}</code> <code>{fecha}</code> y <code>{link}</code> (el link para puntuar; no lo borres).</p>
          <label>Dirección de tu página<input id="rsSitio" value="${esc(c.sitio_url || '')}"></label>
          <button class="btn btn-gold" id="rsGuardar">Guardar</button>
        </details>`;
      v.querySelectorAll('[data-f]').forEach(b => b.addEventListener('click', () => { filtro = b.dataset.f; pintar(); }));
      v.querySelectorAll('.res[data-id]').forEach(el => {
        const r = lista.find(x => x.id === +el.dataset.id);
        const d = el.querySelector('[data-dest]');
        if (d) d.addEventListener('click', () => conBoton(d, async () => {
          r.destacada = d.dataset.dest === 'si'; await Datos.guardarResena(r.id, { destacada: r.destacada });
          toast(r.destacada ? 'Listo, se muestra en tu página' : 'Listo, ya no se muestra'); pintar();
        }));
        const o = el.querySelector('[data-ocultar]');
        o.addEventListener('click', () => conBoton(o, async () => {
          r.oculta = !r.oculta; await Datos.guardarResena(r.id, { oculta: r.oculta });
          toast(r.oculta ? 'Oculta: no cuenta en el promedio ni se muestra' : 'Vuelve a contar'); subResenas(v);
        }));
      });
      v.querySelector('#rsGuardar').addEventListener('click', e => {
        const texto = v.querySelector('#rsTexto').value;
        if (!texto.includes('{link}')) { toast('El texto tiene que tener {link}, si no el cliente no puede puntuar'); return; }
        guardarConfig(e.target, {
          resena_minutos: +v.querySelector('#rsMin').value, google_resenas_url: v.querySelector('#rsGoogle').value.trim() || null,
          resena_asunto: v.querySelector('#rsAsunto').value, resena_texto: texto,
          sitio_url: v.querySelector('#rsSitio').value.trim() || c.sitio_url,
        });
      });
    }
    pintar();
  }

  function subWhatsapp(v) {
    let pl = (st.config.plantillas_wa || []).map(x => ({ ...x }));
    function pintar() {
      v.innerHTML = `<div class="bloque">
        <p class="ayuda">Aparecen al tocar WhatsApp en un turno o en un cliente. Podés usar <code>{nombre}</code> <code>{servicio}</code> <code>{fecha}</code> <code>{hora}</code> <code>{sellos}</code>.</p>
        ${pl.map((x, i) => `<div class="plantilla" data-i="${i}"><div class="fila-x"><input class="pn" value="${esc(x.nombre)}" placeholder="Nombre"><button class="x" data-quitar="${i}" aria-label="Quitar">✕</button></div>
          <textarea class="pt">${esc(x.texto)}</textarea></div>`).join('')}
        <button class="link-btn" id="plNueva">+ Agregar plantilla</button>
        <button class="btn btn-gold" id="plGuardar">Guardar plantillas</button></div>`;
      const leer = () => { v.querySelectorAll('.plantilla').forEach(el => { pl[+el.dataset.i] = { nombre: el.querySelector('.pn').value.trim(), texto: el.querySelector('.pt').value.trim() }; }); };
      v.querySelectorAll('[data-quitar]').forEach(b => b.addEventListener('click', () => { leer(); pl.splice(+b.dataset.quitar, 1); pintar(); }));
      v.querySelector('#plNueva').addEventListener('click', () => { leer(); pl.push({ nombre: '', texto: '' }); pintar(); });
      v.querySelector('#plGuardar').addEventListener('click', e => { leer(); guardarConfig(e.target, { plantillas_wa: pl.filter(x => x.nombre && x.texto) }); });
    }
    pintar();
  }

  function subCuenta(v) {
    v.innerHTML = `<div class="bloque">
      <button class="btn btn-danger" id="salir">Cerrar sesión</button>
      </div>`;
    v.querySelector('#salir').addEventListener('click', async () => { await Datos.salir(); location.reload(); });
  }

  // Elegir plantilla de WhatsApp y abrir el chat
  async function elegirWhatsapp(tel, datos) {
    let sellos = '';
    if (datos.cliente_id) {
      try { const cr = await Datos.cliente(datos.cliente_id); const p = premio(), n = cr.sellos_total || 0; sellos = n >= p ? '¡Tenés un corte gratis esperándote!' : `Llevás ${n % p} de ${p} sellos.`; } catch (e) { /* sin sellos */ }
    }
    const llenar = t => t.replace(/\{nombre\}/g, (datos.nombre || '').split(' ')[0]).replace(/\{servicio\}/g, datos.servicio || '')
      .replace(/\{fecha\}/g, datos.fecha || '').replace(/\{hora\}/g, datos.hora || '').replace(/\{sellos\}/g, sellos).replace(/\s+$/, '');
    const pl = (st.config.plantillas_wa || []).filter(x => datos.fecha || !/\{(fecha|hora|servicio)\}/.test(x.texto));
    abrir(`${cabecera('Mandar WhatsApp')}
      <div class="opciones">${pl.map((x, i) => `<a class="opcion" target="_blank" rel="noopener" href="${wa(tel)}?text=${encodeURIComponent(llenar(x.texto))}" data-i="${i}"><i>💬</i><div><b>${esc(x.nombre)}</b><span>${esc(llenar(x.texto)).slice(0, 90)}…</span></div></a>`).join('')}
        <a class="opcion" target="_blank" rel="noopener" href="${wa(tel)}"><i>✎</i><div><b>Mensaje en blanco</b><span>Escribís lo que quieras</span></div></a></div>
      <p class="ayuda">Las plantillas se cambian en Menú → Plantillas de WhatsApp.</p>`, m => {
      m.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setTimeout(cerrar, 300)));
    });
  }

  function pintarHorarios() {

    const cont = $('ajHorarios');
    cont.innerHTML = ORDEN_DIAS.map(d => `<div class="dia-fila" data-dia="${d}"><b>${T.DIAS[d].replace(/^./, x => x.toUpperCase())}</b>
      <div class="tramos">${tramosDe(d).map(filaTramo).join('') || '<span class="muted small cerrado-txt" style="padding-top:9px">Cerrado</span>'}
      <button class="link-btn mas">+ Agregar horario</button></div></div>`).join('');
    cont.querySelectorAll('.mas').forEach(b => b.addEventListener('click', () => {
      const tr = b.parentElement; tr.querySelector('.cerrado-txt')?.remove();
      b.insertAdjacentHTML('beforebegin', filaTramo({ desde: '16:00', hasta: '21:00' })); enlazarX(tr);
    }));
    cont.querySelectorAll('.tramos').forEach(enlazarX);
  }
  const filaTramo = t => `<div class="tramo"><input type="time" class="d" value="${t.desde}" step="300"><span class="muted">a</span><input type="time" class="h" value="${t.hasta}" step="300"><button class="x" aria-label="Quitar">✕</button></div>`;
  function enlazarX(tr) { tr.querySelectorAll('.x').forEach(x => { x.onclick = () => x.parentElement.remove(); }); }
  function pintarServicios() {
    const cont = $('ajServicios');
    cont.innerHTML = st.servicios.map((s, i) => `<div class="serv" data-i="${i}">
      <input class="n" value="${esc(s.nombre)}" placeholder="Nombre">
      <label>Minutos<input class="dm" type="number" min="5" step="5" value="${s.duracion_min}"></label>
      <label>Precio<input class="p" type="number" min="0" step="500" value="${Number(s.precio)}"></label>
      <div style="display:flex;gap:8px;align-items:center;padding-top:18px"><label class="check"><input type="checkbox" class="a" ${s.activo ? 'checked' : ''}> Activo</label><button class="btn btn-line btn-sm g">Guardar</button></div>
    </div>`).join('');
    cont.querySelectorAll('.serv').forEach(row => row.querySelector('.g').addEventListener('click', e => {
      const s = st.servicios[+row.dataset.i];
      const nuevo = { ...s, nombre: row.querySelector('.n').value.trim(), duracion_min: +row.querySelector('.dm').value, precio: +row.querySelector('.p').value, activo: row.querySelector('.a').checked };
      if (!nuevo.nombre || !(nuevo.duracion_min >= 5)) return toast('Poné nombre y duración.');
      conBoton(e.target, async () => { await Datos.guardarServicio(nuevo); st.servicios = await Datos.servicios(); pintarServicios(); toast('Servicio guardado'); });
    }));
  }

  // Refrescar la agenda cada minuto (para ver reservas nuevas y la línea de "ahora")
  setInterval(() => { if (!$('app').hidden && !modal.open && st.vista === 'agenda') verAgenda(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('app').hidden && !modal.open) refrescar(); });

  iniciar();
})();
