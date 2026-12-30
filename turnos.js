// Reserva de turnos de la web pública (usa js/datos.js)
(function () {
  const $ = id => document.getElementById(id);
  const chipsEl = $('serviceChips'), daysEl = $('days'), slotsEl = $('slots');
  const form = $('bookingForm'), errorEl = $('bookingError'), done = $('bookingDone');
  const DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const DIAS_A_MOSTRAR = 14;

  let info = null;
  const estado = { servicio: null, fecha: null, inicio: null, consumos: new Set() };
  let pedido = 0; // para descartar respuestas viejas si el cliente toca rápido

  const mostrarError = msg => { errorEl.textContent = msg || ''; errorEl.hidden = !msg; };

  function elegirServicio(id) {
    estado.servicio = info.servicios.find(s => s.id === id) || info.servicios[0];
    chipsEl.querySelectorAll('.chip').forEach(c => c.classList.toggle('active', +c.dataset.id === estado.servicio.id));
    cargarHorarios();
  }

  function armarServicios() {
    chipsEl.innerHTML = '';
    info.servicios.forEach(s => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.dataset.id = s.id;
      b.innerHTML = `${s.nombre} <small>${s.duracion_min} min · ${T.plata(s.precio)}</small>`;
      b.addEventListener('click', () => elegirServicio(s.id));
      chipsEl.appendChild(b);
    });
    // Los botones "Reservar" de la sección Servicios eligen el servicio por nombre
    document.querySelectorAll('[data-service]').forEach(a => a.addEventListener('click', () => {
      const s = info.servicios.find(x => x.nombre.toLowerCase() === a.dataset.service.toLowerCase());
      if (s) elegirServicio(s.id);
    }));
  }

  // Tarjetas de la sección Servicios, con los precios reales
  function armarTarjetas() {
    const cont = $('serviciosLista');
    if (!cont) return;
    const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const dur = m => m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}` : `${m} min`;
    cont.innerHTML = info.servicios.map(s => `<article class="card">
        <h3>${esc(s.nombre)}</h3>
        <p>${esc(s.descripcion || '')}</p>
        <div class="card-foot"><span>${dur(s.duracion_min)}</span><strong>${T.plata(s.precio)}</strong></div>
        <a href="#turnos" class="btn btn-line" data-servicio-id="${s.id}">Reservar</a>
      </article>`).join('');
    cont.querySelectorAll('[data-servicio-id]').forEach(a => a.addEventListener('click', () => elegirServicio(+a.dataset.servicioId)));
  }

  // Consumiciones opcionales: se eligen en una ventanita sin salir de la reserva.
  // Precio 0 = de regalo (una sola); con precio = se abona en el local.
  function armarConsumos() {
    const box = $('consumosBox'), lista = $('consumoLista'), modal = $('consumoModal');
    const todos = info.consumos || [];
    if (!box || !todos.length) return;
    const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const regalo = todos.filter(k => !Number(k.precio)), extra = todos.filter(k => Number(k.precio));
    const item = k => `<button type="button" class="consumo" data-id="${k.id}">
        ${k.foto ? `<img src="${esc(k.foto)}" alt="" loading="lazy">` : ''}
        <span class="consumo-txt"><b>${esc(k.nombre)}</b>${k.descripcion ? `<small>${esc(k.descripcion)}</small>` : ''}</span>
        <span class="consumo-precio ${Number(k.precio) ? '' : 'gratis'}">${Number(k.precio) ? '+' + T.plata(k.precio) : 'Gratis'}</span>
      </button>`;
    lista.innerHTML = (regalo.length ? `<p class="consumo-tit">De regalo <small>· elegí una, te la damos después del corte</small></p>${regalo.map(item).join('')}` : '')
      + (extra.length ? `<p class="consumo-tit">Para sumar <small>· se abona en el local</small></p>${extra.map(item).join('')}` : '');
    box.hidden = false;
    const resumen = () => {
      const el = $('consumoElegido'), sel = todos.filter(k => estado.consumos.has(k.id));
      el.hidden = !sel.length;
      el.textContent = sel.length ? 'Sumaste: ' + sel.map(k => k.nombre + (Number(k.precio) ? ` (+${T.plata(k.precio)})` : ' (regalo)')).join(', ') : '';
      $('verConsumos').textContent = sel.length ? 'Cambiar' : 'Ver opciones';
    };
    $('verConsumos').addEventListener('click', () => modal.showModal());
    $('consumoCerrar').addEventListener('click', () => modal.close());
    $('consumoListo').addEventListener('click', () => modal.close());
    modal.addEventListener('click', e => { if (e.target === modal) modal.close(); });
    modal.addEventListener('close', resumen);
    lista.querySelectorAll('.consumo').forEach(b => b.addEventListener('click', () => {
      const id = +b.dataset.id, k = todos.find(x => x.id === id);
      if (estado.consumos.has(id)) estado.consumos.delete(id);
      else {
        if (!Number(k.precio)) regalo.forEach(r => estado.consumos.delete(r.id));
        estado.consumos.add(id);
      }
      lista.querySelectorAll('.consumo').forEach(x => x.classList.toggle('active', estado.consumos.has(+x.dataset.id)));
    }));
  }

  function armarDias() {
    daysEl.innerHTML = '';
    let f = info.hoy, puestos = 0;
    for (let i = 0; i <= info.dias_adelante && puestos < DIAS_A_MOSTRAR; i++, f = T.sumarDias(f, 1)) {
      if (!info.dias_atencion.includes(T.dow(f))) continue;
      const fecha = f, d = new Date(`${f}T12:00:00Z`);
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'day'; b.dataset.fecha = fecha;
      b.innerHTML = `<small>${i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : DIAS_CORTOS[d.getUTCDay()]}</small><b>${d.getUTCDate()}</b><small>${MESES_CORTOS[d.getUTCMonth()]}</small>`;
      b.addEventListener('click', () => {
        daysEl.querySelectorAll('.day').forEach(x => x.classList.toggle('active', x === b));
        estado.fecha = fecha;
        cargarHorarios();
      });
      daysEl.appendChild(b);
      puestos++;
    }
  }

  async function cargarHorarios() {
    estado.inicio = null;
    if (!estado.servicio || !estado.fecha) return;
    const mio = ++pedido;
    slotsEl.innerHTML = '<span class="cargando">Buscando horarios libres…</span>';
    try {
      const libres = await Datos.libres(estado.fecha, estado.servicio.id);
      if (mio !== pedido) return;
      slotsEl.innerHTML = '';
      if (!libres.length) {
        slotsEl.innerHTML = '<span class="cargando">No quedan horarios libres este día. Probá con otro.</span>';
        return;
      }
      // Agrupados: Mañana (antes de las 12), Tarde (hasta las 19:30) y Noche
      const franja = ini => { const h = T.hm(ini); return h < '12:00' ? 'Mañana' : h < '19:30' ? 'Tarde' : 'Noche'; };
      let ultima = null;
      libres.forEach(ini => {
        if (franja(ini) !== ultima) {
          ultima = franja(ini);
          const t = document.createElement('span'); t.className = 'franja'; t.textContent = ultima;
          slotsEl.appendChild(t);
        }
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'slot'; b.textContent = T.hm(ini);
        b.addEventListener('click', () => {
          slotsEl.querySelectorAll('.slot').forEach(x => x.classList.toggle('active', x === b));
          estado.inicio = ini;
          mostrarError('');
        });
        slotsEl.appendChild(b);
      });
    } catch (e) {
      if (mio === pedido) slotsEl.innerHTML = `<span class="cargando">${Datos.mensaje(e)}</span>`;
    }
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    mostrarError('');
    if (!estado.inicio) {
      mostrarError('Elegí un horario.');
      slotsEl.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 300 });
      return;
    }
    const boton = form.querySelector('button[type=submit]');
    boton.disabled = true; boton.textContent = 'Reservando…';
    try {
      const r = await Datos.reservar({
        servicio_id: estado.servicio.id, inicio: estado.inicio,
        nombre: form.nombre.value, telefono: form.telefono.value, email: form.email.value.trim(),
        consumos: [...estado.consumos],
      });
      $('doneText').textContent = `${r.nombre.split(' ')[0]}, te esperamos el ${T.larga(T.ymd(r.inicio))} a las ${T.hm(r.inicio)} hs para ${r.servicio.toLowerCase()}.`;
      if (r.consumos && r.consumos.length) $('doneText').textContent += ` Sumaste: ${r.consumos.map(k => k.nombre + (Number(k.precio) ? ` (${T.plata(k.precio)}, se abona en el local)` : ' (de regalo)')).join(', ')}.`;
      $('doneMail').textContent = 'Te mandamos la confirmación a ' + form.email.value.trim() + '. Si no la ves, revisá spam.';
      if (r.sellos) {
        const sl = r.sellos;
        $('doneMail').textContent += sl.gratis_disponibles > 0 ? ' ¡Y ya tenés un corte gratis en tu tarjeta!' : ` Llevás ${sl.sellos} de ${sl.premio} sellos.`;
        if (window.mostrarSellos) window.mostrarSellos({ ...sl, nombre: r.nombre.split(' ')[0] });
        const sf = $('sellosForm');
        if (sf) { sf.telefono.value = form.telefono.value; sf.email.value = form.email.value.trim(); }
      }
      done.hidden = false;
      done.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (err) {
      mostrarError(Datos.mensaje(err));
      if (/HORARIO_OCUPADO/.test(err.message)) cargarHorarios();
    } finally {
      boton.disabled = false; boton.textContent = 'Confirmar turno';
    }
  });

  $('bookAgain').addEventListener('click', () => {
    done.hidden = true;
    cargarHorarios();
  });

  async function iniciar() {
    try {
      info = await Datos.info();
      if (!info.servicios.length) { chipsEl.innerHTML = '<span class="cargando">Pronto vas a poder reservar acá.</span>'; return; }
      armarServicios();
      armarTarjetas();
      armarDias();
      armarConsumos();
      const primerDia = daysEl.querySelector('.day');
      if (primerDia) { estado.fecha = primerDia.dataset.fecha; primerDia.classList.add('active'); }
      elegirServicio(info.servicios[0].id);
    } catch (e) {
      chipsEl.innerHTML = `<span class="cargando">${Datos.mensaje(e)}</span>`;
    }
  }
  iniciar();
})();
