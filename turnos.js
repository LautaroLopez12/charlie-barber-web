// Reserva de turnos de la web pública (usa js/datos.js)
(function () {
  const $ = id => document.getElementById(id);
  const chipsEl = $('serviceChips'), daysEl = $('days'), slotsEl = $('slots');
  const form = $('bookingForm'), errorEl = $('bookingError'), done = $('bookingDone');
  const DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const DIAS_A_MOSTRAR = 14;

  let info = null;
  const estado = { servicio: null, fecha: null, inicio: null };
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
      libres.forEach(ini => {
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
      });
      $('doneText').textContent = `${r.nombre.split(' ')[0]}, te esperamos el ${T.larga(T.ymd(r.inicio))} a las ${T.hm(r.inicio)} hs para ${r.servicio.toLowerCase()}.`;
      $('doneMail').textContent = Datos.demo
        ? 'Modo demo: en la versión real te llega la confirmación a ' + form.email.value.trim() + '.'
        : 'Te mandamos la confirmación a ' + form.email.value.trim() + '. Si no la ves, revisá spam.';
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
    $('demoAviso').hidden = !Datos.demo;
    try {
      info = await Datos.info();
      if (!info.servicios.length) { chipsEl.innerHTML = '<span class="cargando">Pronto vas a poder reservar acá.</span>'; return; }
      armarServicios();
      armarTarjetas();
      armarDias();
      const primerDia = daysEl.querySelector('.day');
      if (primerDia) { estado.fecha = primerDia.dataset.fecha; primerDia.classList.add('active'); }
      elegirServicio(info.servicios[0].id);
    } catch (e) {
      chipsEl.innerHTML = `<span class="cargando">${Datos.mensaje(e)}</span>`;
    }
  }
  iniciar();
})();
