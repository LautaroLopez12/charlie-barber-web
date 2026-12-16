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

// ---- Textos y fotos que Charlie edita desde su panel ----
if (window.Datos && window.Contenido) Datos.contenido().then(Contenido.aplicar).catch(() => {});
