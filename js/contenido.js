// Textos y fotos de la página que Charlie puede cambiar desde el panel ("Mi página").
// CONTENIDO_BASE es lo que se ve si todavía no cambió nada.
// En los textos, lo que va entre *asteriscos* sale en dorado y cursiva.
(function () {
  const BASE = {
    hero_pill: '★ 4.8 en Google · 24 opiniones',
    hero_titulo: 'Tu cabello es tu *carta de presentación*',
    hero_texto: 'Barbería profesional en Corrientes Capital. Cortes, barba y asesoramiento de estilo, con turno online en dos minutos.',
    direccion: 'Belgrano 1937, Corrientes',
    horario_corto: 'Lun a Sáb 9:30 a 12 y 16 a 21 hs',
    horario_largo: 'Lunes a sábado: 9:30 a 12 y 16 a 21 hs\nDomingo: cerrado',
    sobre_titulo: 'Quién está detrás de la *tijera*',
    sobre_texto: 'Acá va la historia de Charlie contada por él: cómo arrancó, dónde aprendió, qué lo diferencia y por qué cada corte arranca con una charla.',
    sobre_puntos: 'Asesoramiento de estilo personalizado\nAtención cercana y ambiente relajado\nPerfilado de cejas, cortesía de la casa',
    leroy_texto: '*Y Leroy*, el recepcionista. Cobra peaje en caricias. No le des bizcochitos.',
    foto_charlie: 'https://www.charliesstudio.com.ar/assets/img-18-DjJq_eN_.webp',
    foto_leroy: 'https://www.charliesstudio.com.ar/assets/leroy-BEM8AP1h.webp',
    galeria: [
      'https://www.charliesstudio.com.ar/assets/gal-1-0J9QFjG8.webp',
      'https://www.charliesstudio.com.ar/assets/gal-2-gtPYXH8-.webp',
      'https://www.charliesstudio.com.ar/assets/gal-4-_V-NpWzj.webp',
      'https://www.charliesstudio.com.ar/assets/gal-6-OR1fzSH_.webp',
      'https://www.charliesstudio.com.ar/assets/gal-7-ZwxhfIEm.webp',
      'https://www.charliesstudio.com.ar/assets/gal-8-YPYAXxHt.webp',
    ],
    instagram: 'charlie.barberr',
    medios_pago: 'Efectivo\nTransferencia\nMercado Pago',
  };

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Texto seguro: escapa todo y solo convierte *esto* en <em> y los saltos de línea en <br>
  const rico = s => esc(s).replace(/\*([^*\n]+)\*/g, '<em>$1</em>').replace(/\n/g, '<br>');
  const urlSegura = u => /^(https:\/\/|data:image\/)/.test(String(u || '')) ? u : '';

  function aplicar(datos) {
    const c = { ...BASE, ...(datos || {}) };
    document.querySelectorAll('[data-c]').forEach(el => { const v = c[el.dataset.c]; if (v != null) el.innerHTML = rico(v); });
    document.querySelectorAll('[data-c-img]').forEach(el => { const u = urlSegura(c[el.dataset.cImg]); if (u) el.src = u; });
    document.querySelectorAll('[data-c-lista]').forEach(el => {
      el.innerHTML = String(c[el.dataset.cLista] || '').split('\n').map(x => x.trim()).filter(Boolean).map(x => `<li>${rico(x)}</li>`).join('');
    });
    document.querySelectorAll('[data-c-galeria]').forEach(el => {
      const fotos = (Array.isArray(c.galeria) ? c.galeria : []).map(urlSegura).filter(Boolean);
      el.innerHTML = fotos.map(u => `<img src="${esc(u)}" alt="Trabajo de Charlie's Studio" loading="lazy">`).join('');
    });
    document.querySelectorAll('[data-c-instagram]').forEach(el => {
      const ig = String(c.instagram || '').replace(/^@/, '').replace(/[^\w.]/g, '');
      if (!ig) return;
      el.href = `https://www.instagram.com/${ig}`;
      if (el.dataset.cInstagram === 'texto') el.textContent = '@' + ig;
    });
  }

  window.CONTENIDO_BASE = BASE;
  window.Contenido = { aplicar, rico, urlSegura };
})();
