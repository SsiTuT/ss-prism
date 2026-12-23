(() => {
  try {
    const raw = localStorage.getItem('prism_last_wp_poster_v1');
    if (!raw) return;
    const cached = JSON.parse(raw);
    if (!cached || !cached.src || cached.randomOnNewTab) return;

    const root = document.documentElement;
    if (cached.fit) {
      root.style.setProperty('--wp-fit', cached.fit === 'tile' ? 'cover' : cached.fit);
      if (cached.fit === 'tile') document.body.classList.add('wp-fit-tile');
    }
    if (cached.posX != null) root.style.setProperty('--wp-pos-x', `${cached.posX}%`);
    if (cached.posY != null) root.style.setProperty('--wp-pos-y', `${cached.posY}%`);

    const aurora = document.getElementById('aurora-fallback');
    if (aurora) aurora.style.display = 'none';

    const slotA = document.getElementById('stage-slot-a');
    if (slotA) {
      slotA.classList.add('instant', 'is-image', 'active');
      slotA.style.backgroundImage = `url("${cached.src}")`;
      const img = document.createElement('img');
      img.src = cached.src;
      img.alt = '';
      slotA.textContent = '';
      slotA.appendChild(img);
    }
  } catch {
    // Ignore storage errors
  }
})();
