let staggerTimer = null;
let prismTimer = null;

export function playIntroAnimation(style = 'stagger') {
  if (!style || style === 'none') return;

  if (style === 'stagger') {
    document.body.classList.remove('intro-stagger');
    void document.body.offsetWidth;
    document.body.classList.add('intro-stagger');
    if (staggerTimer) clearTimeout(staggerTimer);
    staggerTimer = setTimeout(() => {
      document.body.classList.remove('intro-stagger');
      staggerTimer = null;
    }, 680);
    return;
  }

  if (style === 'prism') {
    const overlay = document.getElementById('intro-prism-overlay');
    if (!overlay) return;
    if (prismTimer) clearTimeout(prismTimer);
    overlay.classList.remove('hidden');
    // Restart CSS animations cleanly for preview replay
    overlay.style.animation = 'none';
    void overlay.offsetWidth;
    overlay.style.animation = '';

    const dismiss = () => {
      overlay.classList.add('hidden');
      if (prismTimer) {
        clearTimeout(prismTimer);
        prismTimer = null;
      }
      overlay.removeEventListener('click', dismiss);
    };

    overlay.addEventListener('click', dismiss);
    prismTimer = setTimeout(dismiss, 940);
  }
}
