// Album colour sync — extracts a dominant palette from the 600x600 artwork.
// Falls back to the house palette whenever the image cannot be read (CORS).

const FALLBACK = ['#1db954', '#8b5cf6', '#22d3ee'];

function rgbToHex(r, g, b) {
  const h = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return '#' + h(r) + h(g) + h(b);
}

export async function extractPalette(artUrl) {
  if (!artUrl) return FALLBACK;
  try {
    const img = await new Promise((resolve, reject) => {
      const im = new Image();
      im.crossOrigin = 'anonymous';
      const timer = setTimeout(() => reject(new Error('timeout')), 6000);
      im.onload = () => {
        clearTimeout(timer);
        resolve(im);
      };
      im.onerror = () => {
        clearTimeout(timer);
        reject(new Error('img error'));
      };
      im.src = artUrl;
    });

    const size = 48;
    const cv = document.createElement('canvas');
    cv.width = size;
    cv.height = size;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, size, size);
    const data = ctx.getImageData(0, 0, size, size).data;

    const buckets = new Map();
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (a < 200) continue;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const sat = max === 0 ? 0 : (max - min) / max;
      const lum = (r + g + b) / 765;
      if (lum < 0.07 || lum > 0.96) continue; // ignore near-black / near-white
      // Quantize
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      const weight = 0.25 + sat * 1.3 + (1 - Math.abs(lum - 0.5) * 2) * 0.4;
      const cur = buckets.get(key) || { r: 0, g: 0, b: 0, w: 0 };
      cur.r += r * weight;
      cur.g += g * weight;
      cur.b += b * weight;
      cur.w += weight;
      buckets.set(key, cur);
    }

    const list = [...buckets.values()]
      .map((c) => ({ r: c.r / c.w, g: c.g / c.w, b: c.b / c.w, w: c.w }))
      .sort((a, b) => b.w - a.w);

    if (!list.length) return FALLBACK;

    const chosen = [];
    for (const c of list) {
      // Skip colors too similar to ones already chosen
      const close = chosen.some(
        (o) => Math.abs(o.r - c.r) + Math.abs(o.g - c.g) + Math.abs(o.b - c.b) < 110
      );
      if (!close) chosen.push(c);
      if (chosen.length === 3) break;
    }
    while (chosen.length < 3) chosen.push(chosen[chosen.length % Math.max(1, chosen.length)] || { r: 29, g: 185, b: 84 });

    return chosen.map((c) => rgbToHex(c.r, c.g, c.b));
  } catch (err) {
    return FALLBACK;
  }
}

export function applyAuraVars(palette) {
  try {
    const p = palette && palette.length ? palette : FALLBACK;
    const root = document.documentElement;
    root.style.setProperty('--aura-1', p[0] || FALLBACK[0]);
    root.style.setProperty('--aura-2', p[1] || p[0] || FALLBACK[1]);
    root.style.setProperty('--aura-3', p[2] || p[0] || FALLBACK[2]);
  } catch (err) {}
}
