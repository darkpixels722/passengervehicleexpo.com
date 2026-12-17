(() => {
  // countdown
  const cd = document.querySelector('.countdown[data-start]');
  if (cd) {
    const start = new Date(cd.dataset.start + 'T10:00:00+05:30').getTime();
    const el = (u) => cd.querySelector(`[data-u="${u}"]`);
    const tick = () => {
      let d = Math.max(0, start - Date.now()) / 1000;
      const days = Math.floor(d / 86400); d -= days * 86400;
      const hrs = Math.floor(d / 3600); d -= hrs * 3600;
      const min = Math.floor(d / 60); const sec = Math.floor(d - min * 60);
      el('d').textContent = days; el('h').textContent = String(hrs).padStart(2, '0');
      el('m').textContent = String(min).padStart(2, '0'); el('s').textContent = String(sec).padStart(2, '0');
      if (start <= Date.now()) cd.querySelector('h3').textContent = 'The expo is live!';
    };
    tick(); setInterval(tick, 1000);
  }

  // reveal on scroll
  const io = 'IntersectionObserver' in window && new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 });
  document.querySelectorAll('.reveal').forEach((n) => (io ? io.observe(n) : n.classList.add('in')));

  // lightbox for any [data-lightbox] container of <a href=image>
  const groups = document.querySelectorAll('[data-lightbox]');
  if (groups.length) {
    const lb = document.createElement('div');
    lb.className = 'lb';
    lb.innerHTML = '<button class="x" aria-label="Close">×</button><button class="p" aria-label="Previous">‹</button><img alt=""><button class="n" aria-label="Next">›</button><div class="c"></div>';
    document.body.appendChild(lb);
    let list = [], i = 0;
    const show = () => { lb.querySelector('img').src = list[i].href; lb.querySelector('.c').textContent = `${i + 1} / ${list.length}` + (list[i].dataset.cap ? ' — ' + list[i].dataset.cap : ''); };
    const close = () => lb.classList.remove('open');
    groups.forEach((g) => g.addEventListener('click', (e) => {
      const a = e.target.closest('a'); if (!a) return;
      e.preventDefault(); list = [...g.querySelectorAll('a')]; i = list.indexOf(a); show(); lb.classList.add('open');
    }));
    lb.querySelector('.x').onclick = close;
    lb.querySelector('.p').onclick = () => { i = (i - 1 + list.length) % list.length; show(); };
    lb.querySelector('.n').onclick = () => { i = (i + 1) % list.length; show(); };
    lb.addEventListener('click', (e) => { if (e.target === lb) close(); });
    document.addEventListener('keydown', (e) => {
      if (!lb.classList.contains('open')) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') lb.querySelector('.p').click();
      if (e.key === 'ArrowRight') lb.querySelector('.n').click();
    });
  }

  // floor plan
  const fp = document.querySelector('.fp');
  if (fp) {
    const modal = document.getElementById('stall-modal');
    const info = document.getElementById('stall-info');
    const pop = document.getElementById('stall-pop'), wrap = fp.parentElement;
    pop.addEventListener('click', (e) => { if (e.target.closest('.x')) pop.hidden = true; });
    document.addEventListener('click', (e) => { if (!e.target.closest('.stall, .stall-pop')) pop.hidden = true; });
    const open = (g) => {
      fp.querySelectorAll('.sel').forEach((x) => x.classList.remove('sel'));
      g.classList.add('sel');
      const d = g.dataset;
      const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      info.innerHTML = `<b>Stall ${d.code}</b> · ${d.size} m (${d.area} sqm) · <span class="chip ${d.status === 'available' ? '' : 'red'}">${d.status}</span>` + (d.company ? ` · <b>${esc(d.company)}</b>` : '');
      pop.hidden = true;
      if (d.status === 'booked') {
        pop.innerHTML = `<button type="button" class="x" aria-label="Close">×</button><small>Stall ${d.code} · ${d.size} m · ${d.area} sqm · booked</small><b>${esc(d.company || 'Booked')}</b>`;
        pop.hidden = false;
        const wr = wrap.getBoundingClientRect(), r = g.getBoundingClientRect();
        const left = Math.min(Math.max(r.left - wr.left + wrap.scrollLeft + r.width / 2 - pop.offsetWidth / 2, wrap.scrollLeft + 8), wrap.scrollLeft + wrap.clientWidth - pop.offsetWidth - 8);
        let top = r.top - wr.top - pop.offsetHeight - 8;
        if (top < 4) top = r.bottom - wr.top + 8;
        pop.style.left = left + 'px'; pop.style.top = top + 'px';
        return;
      }
      modal.querySelector('[name=stall]').value = `${d.code} (${d.size} m, ${d.area} sqm)`;
      modal.classList.add('open');
      modal.querySelector('[name=company]').focus();
    };
    fp.addEventListener('click', (e) => { const g = e.target.closest('.stall'); if (g) open(g); });
    fp.addEventListener('keydown', (e) => { const g = e.target.closest('.stall'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(g); } });
    modal.querySelector('.close').onclick = () => modal.classList.remove('open');
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });
    const filt = () => {
      const size = document.getElementById('f-size').value, st = document.getElementById('f-status').value;
      fp.querySelectorAll('.stall').forEach((g) => g.classList.toggle('hide', (size && g.dataset.size !== size) || (st && g.dataset.status !== st)));
    };
    document.getElementById('f-size').onchange = filt;
    document.getElementById('f-status').onchange = filt;
  }
})();
