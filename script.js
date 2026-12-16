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

// ---- Tarjeta de sellos (se calcula sola con los turnos; el cliente solo la mira) ----
const stampsEl = document.getElementById('stamps');
function mostrarSellos(datos) {
  const premio = (datos && datos.premio) || 10;
  const n = datos ? datos.sellos : 0;
  const gratis = datos ? (datos.gratis ?? datos.gratis_disponibles ?? 0) : 0;
  document.getElementById('premioTxt').textContent = premio;
  stampsEl.innerHTML = '';
  for (let i = 1; i <= premio; i++) {
    const s = document.createElement('div');
    s.className = 'stamp' + (gratis || i <= n ? ' on' : '');
    s.textContent = '✂';
    stampsEl.appendChild(s);
  }
  stampsEl.setAttribute('aria-label', `${n} de ${premio} sellos`);
  const txt = document.getElementById('stampCount');
  if (!datos) return;
  txt.innerHTML = gratis
    ? `<strong>¡${datos.nombre ? datos.nombre + ', t' : 'T'}enés un corte gratis!</strong> Avisale a Charlie cuando vengas.`
    : `${datos.nombre ? datos.nombre + ', llevás' : 'Llevás'} <strong>${n}</strong> de ${premio} · te faltan ${premio - n} para el corte gratis`;
}
window.mostrarSellos = mostrarSellos;
mostrarSellos(null);
document.getElementById('sellosForm').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, b = f.querySelector('button');
  b.disabled = true; b.textContent = 'Buscando…';
  try {
    const r = await Datos.misSellos(f.telefono.value, f.email.value);
    if (r) mostrarSellos(r);
    else { mostrarSellos(null); document.getElementById('stampCount').textContent = 'No encontramos una tarjeta con ese celular y mail. Usá los mismos datos con los que reservás.'; }
  } catch (err) { document.getElementById('stampCount').textContent = Datos.mensaje(err); }
  finally { b.disabled = false; b.textContent = 'Ver mis sellos'; }
});

// ---- Textos y fotos que Charlie edita desde su panel ----
if (window.Datos && window.Contenido) Datos.contenido().then(Contenido.aplicar).catch(() => {});
