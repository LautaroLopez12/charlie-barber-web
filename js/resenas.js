// Reseñas destacadas en la página principal (las reales reemplazan a las de ejemplo)
(function () {
  const cont = document.querySelector('#opiniones .reviews');
  if (!cont || !window.Datos) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const est = n => '★'.repeat(n) + '<span class="apagada">' + '★'.repeat(5 - n) + '</span>';
  Datos.resenasDestacadas().then(r => {
    if (!r || !r.lista || !r.lista.length) return;
    cont.innerHTML = r.lista.map(x => `<blockquote class="card"><div class="review-stars" aria-label="${x.estrellas} de 5 estrellas">${est(x.estrellas)}</div><p>“${esc(x.comentario)}”</p><cite>${esc(x.nombre)}</cite></blockquote>`).join('');
    const head = document.querySelector('#opiniones .section-head');
    if (head && r.cantidad) {
      const p = document.createElement('p');
      p.className = 'reviews-prom';
      p.innerHTML = `<b>★ ${String(r.promedio).replace('.', ',')}</b> de 5 · ${r.cantidad} reseña${r.cantidad == 1 ? '' : 's'} de clientes`;
      head.appendChild(p);
    }
  }).catch(() => { /* si falla, quedan las de ejemplo */ });
})();
