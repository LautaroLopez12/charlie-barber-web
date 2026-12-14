// Menú mobile
const toggle = document.getElementById('menuToggle');
const nav = document.getElementById('nav');
toggle.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  toggle.classList.toggle('open', open);
  toggle.setAttribute('aria-expanded', open);
});
nav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
  nav.classList.remove('open');
  toggle.classList.remove('open');
  toggle.setAttribute('aria-expanded', false);
}));

// ---- Simulación de turnos (en la web real va Cal.com) ----
const chips = [...document.querySelectorAll('#serviceChips .chip')];
const daysEl = document.getElementById('days');
const slotsEl = document.getElementById('slots');
const form = document.getElementById('bookingForm');
const done = document.getElementById('bookingDone');
const doneText = document.getElementById('doneText');

let state = { service: chips[0].textContent, day: null, slot: null };

function selectService(name) {
  chips.forEach(c => c.classList.toggle('active', c.textContent === name));
  state.service = name;
}
chips.forEach(c => c.addEventListener('click', () => selectService(c.textContent)));

// Los botones "Reservar" de servicios eligen el servicio
document.querySelectorAll('[data-service]').forEach(b =>
  b.addEventListener('click', () => selectService(b.dataset.service)));

const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const monthNames = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const hours = ['9:30', '10:15', '11:00', '16:00', '16:45', '17:30', '18:15', '19:00', '19:45', '20:15'];

function buildDays() {
  const d = new Date();
  let count = 0;
  while (count < 6) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() === 0) continue; // domingo cerrado
    const date = new Date(d);
    const btn = document.createElement('button');
    btn.className = 'day';
    btn.innerHTML = `<small>${dayNames[date.getDay()]}</small><b>${date.getDate()}</b><small>${monthNames[date.getMonth()]}</small>`;
    btn.addEventListener('click', () => {
      daysEl.querySelectorAll('.day').forEach(x => x.classList.remove('active'));
      btn.classList.add('active');
      state.day = `${dayNames[date.getDay()]} ${date.getDate()} de ${monthNames[date.getMonth()]}`;
      buildSlots(date.getDate());
    });
    daysEl.appendChild(btn);
    if (count === 0) btn.click();
    count++;
  }
}

function buildSlots(seed) {
  slotsEl.innerHTML = '';
  state.slot = null;
  hours.forEach((h, i) => {
    const btn = document.createElement('button');
    btn.className = 'slot';
    btn.textContent = h;
    if ((i * 7 + seed) % 4 === 0) {
      btn.classList.add('taken');
      btn.disabled = true;
      btn.title = 'Ocupado';
    } else {
      btn.addEventListener('click', () => {
        slotsEl.querySelectorAll('.slot').forEach(x => x.classList.remove('active'));
        btn.classList.add('active');
        state.slot = h;
      });
    }
    slotsEl.appendChild(btn);
  });
}

form.addEventListener('submit', e => {
  e.preventDefault();
  if (!state.slot) {
    slotsEl.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 300 });
    return;
  }
  const name = form.querySelector('input').value.trim();
  doneText.textContent = `${name}, te esperamos el ${state.day} a las ${state.slot} hs para ${state.service.toLowerCase()}.`;
  done.hidden = false;
});
document.getElementById('bookAgain').addEventListener('click', () => {
  done.hidden = true;
  form.reset();
});

buildDays();

// ---- Tarjeta de sellos (demo) ----
const stampsEl = document.getElementById('stamps');
let stamps = 7;
function renderStamps() {
  stampsEl.innerHTML = '';
  for (let i = 1; i <= 10; i++) {
    const s = document.createElement('div');
    s.className = 'stamp' + (i <= stamps ? ' on' : '') + (i === 10 ? ' free' : '');
    s.textContent = i === 10 ? 'Gratis' : '✂';
    stampsEl.appendChild(s);
  }
  document.getElementById('stampNum').textContent = stamps;
  document.getElementById('stampLeft').textContent = Math.max(0, 10 - stamps);
  stampsEl.setAttribute('aria-label', `${stamps} de 10 sellos`);
}
document.getElementById('addStamp').addEventListener('click', () => {
  stamps = stamps >= 10 ? 0 : stamps + 1;
  renderStamps();
});
renderStamps();
