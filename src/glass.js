const SVGNS = 'http://www.w3.org/2000/svg';

const reducedTransparency = matchMedia('(prefers-reduced-transparency: reduce)');
export const liveRefraction = (() => {
  const brands = navigator.userAgentData?.brands || [];
  return brands.some((b) => /Chromium|Google Chrome|Microsoft Edge/.test(b.brand)) && !reducedTransparency.matches;
})();

let defs = null;
let counter = 0;
const surfaces = new Set();

function ensureDefs() {
  if (defs) return defs;
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.position = 'absolute';
  defs = document.createElementNS(SVGNS, 'defs');
  svg.appendChild(defs);
  document.body.appendChild(svg);
  return defs;
}

function displacementMap(w, h, radius, rim) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const d = img.data;
  const hw = w / 2;
  const hh = h / 2;
  const r = Math.min(radius, hw, hh);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - hw;
      const py = y + 0.5 - hh;
      const qx = Math.abs(px) - (hw - r);
      const qy = Math.abs(py) - (hh - r);
      let sdf, nx, ny;
      if (qx > 0 && qy > 0) {
        const l = Math.hypot(qx, qy);
        sdf = l - r;
        nx = (qx / l) * Math.sign(px);
        ny = (qy / l) * Math.sign(py);
      } else if (qx > qy) {
        sdf = qx - r;
        nx = Math.sign(px);
        ny = 0;
      } else {
        sdf = qy - r;
        nx = 0;
        ny = Math.sign(py);
      }
      const inside = -sdf;
      let mag = 0;
      if (inside > 0 && inside < rim) {
        const t = 1 - inside / rim; // 0 at the inner edge of the rim, 1 at the border
        mag = 1 - Math.sqrt(Math.max(0, 1 - t * t));
      }
      const i = (y * w + x) * 4;
      d[i] = 128 - nx * mag * 127;
      d[i + 1] = 128 - ny * mag * 127;
      d[i + 2] = 128;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}

function buildFilter(id, w, h, map, strength, saturate) {
  const f = document.createElementNS(SVGNS, 'filter');
  f.setAttribute('id', id);
  f.setAttribute('x', '0');
  f.setAttribute('y', '0');
  f.setAttribute('width', String(w));
  f.setAttribute('height', String(h));
  f.setAttribute('filterUnits', 'userSpaceOnUse');
  f.setAttribute('color-interpolation-filters', 'sRGB');
  f.innerHTML = `
    <feImage href="${map}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>
    <feDisplacementMap in="SourceGraphic" in2="map" scale="${strength}" xChannelSelector="R" yChannelSelector="G" result="bent"/>
    <feColorMatrix in="bent" type="saturate" values="${saturate}"/>`;
  return f;
}

export function glass(el, { rim = 18, strength = 44, saturate = 1.35 } = {}) {
  el.classList.add('glass');
  surfaces.add(el);
  if (!liveRefraction) {
    el.classList.add('glass-frost');
    el.title ||= 'Frosted fallback: live refraction needs a Chromium browser';
    return;
  }
  el.classList.add('glass-live');
  let current = null;
  let lastKey = '';
  const update = () => {
    const w = Math.round(el.offsetWidth);
    const h = Math.round(el.offsetHeight);
    if (!w || !h) return;
    const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    const key = `${w}x${h}x${radius}`;
    if (key === lastKey) return;
    lastKey = key;
    const id = `lg${++counter}`;
    const f = buildFilter(id, w, h, displacementMap(w, h, radius, Math.min(rim, h / 2)), strength, saturate);
    ensureDefs().appendChild(f);
    el.style.backdropFilter = `url(#${id})`;
    current?.remove();
    current = f;
  };
  new ResizeObserver(update).observe(el);
  update();
}

let glintFrame = 0;
let pointer = null;
addEventListener('pointermove', (e) => {
  pointer = [e.clientX, e.clientY];
  if (glintFrame) return;
  glintFrame = requestAnimationFrame(() => {
    glintFrame = 0;
    for (const el of surfaces) {
      const r = el.getBoundingClientRect();
      const a = (Math.atan2(pointer[1] - (r.top + r.height / 2), pointer[0] - (r.left + r.width / 2)) * 180) / Math.PI + 90;
      el.style.setProperty('--glint-angle', `${a.toFixed(0)}deg`);
    }
  });
}, { passive: true });
