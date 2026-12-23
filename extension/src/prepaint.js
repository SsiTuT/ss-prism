(() => {
  // Failsafe: never leave foreground UI hidden if module loading ever fails
  setTimeout(() => {
    document.body?.classList.remove('app-booting');
  }, 800);

  try {
    const raw = localStorage.getItem('prism_last_wp_poster_v1');
    if (!raw) return;
    const cached = JSON.parse(raw);
    if (!cached || !cached.src || cached.randomOnNewTab) return;

    const root = document.documentElement;
    const fit = cached.fit || 'cover';
    const posX = cached.posX ?? 50;
    const posY = cached.posY ?? 50;

    root.style.setProperty('--wp-fit', fit === 'tile' ? 'cover' : fit);
    root.style.setProperty('--wp-pos-x', `${posX}%`);
    root.style.setProperty('--wp-pos-y', `${posY}%`);

    // Paint directly onto <html> before <body> even parses so frame 0 is NEVER a black screen
    root.classList.add('has-prepaint');
    root.style.backgroundImage = `url("${cached.src}")`;
    root.style.backgroundPosition = `${posX}% ${posY}%`;
    if (fit === 'tile') {
      root.style.backgroundSize = 'auto';
      root.style.backgroundRepeat = 'repeat';
    } else if (fit === 'contain') {
      root.style.backgroundSize = 'contain';
      root.style.backgroundRepeat = 'no-repeat';
    } else if (fit === 'fill') {
      root.style.backgroundSize = '100% 100%';
      root.style.backgroundRepeat = 'no-repeat';
    } else if (fit === 'none') {
      root.style.backgroundSize = 'auto';
      root.style.backgroundRepeat = 'no-repeat';
    } else {
      root.style.backgroundSize = 'cover';
      root.style.backgroundRepeat = 'no-repeat';
    }
  } catch {
    // Ignore storage errors
  }
})();
