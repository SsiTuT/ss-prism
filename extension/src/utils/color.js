const SAMPLE_SIZE = 24;

function boostColor(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lum = (max + min) / 2;
  if (max === 0) return [180, 190, 254];
  // Lift very dark samples so accent glow remains visible on dark glass
  const targetMin = 155;
  if (lum < targetMin) {
    const scale = targetMin / Math.max(lum, 32);
    r = Math.min(255, Math.round(r * scale));
    g = Math.min(255, Math.round(g * scale));
    b = Math.min(255, Math.round(b * scale));
  }
  return [r, g, b];
}

export function applyAccentColor([r, g, b]) {
  const root = document.documentElement;
  root.style.setProperty('--accent-r', String(r));
  root.style.setProperty('--accent-g', String(g));
  root.style.setProperty('--accent-b', String(b));
}

export function resetAccentColor() {
  applyAccentColor([180, 190, 254]);
}

export function extractAccentFromElement(mediaEl) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = SAMPLE_SIZE;
    canvas.height = SAMPLE_SIZE;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    ctx.drawImage(mediaEl, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    const { data } = ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);

    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let weightSum = 0;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const sat = max === 0 ? 0 : (max - min) / max;
      const weight = 0.25 + sat * 2.5;
      rSum += r * weight;
      gSum += g * weight;
      bSum += b * weight;
      weightSum += weight;
    }

    if (weightSum === 0) return null;
    const rgb = boostColor(
      Math.round(rSum / weightSum),
      Math.round(gSum / weightSum),
      Math.round(bSum / weightSum)
    );
    applyAccentColor(rgb);
    return rgb;
  } catch {
    // Tainted canvas (e.g. cross-origin without CORS) — keep existing accent
    return null;
  }
}
