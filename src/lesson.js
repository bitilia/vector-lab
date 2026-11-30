import { icon } from './icons.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const r3 = (x) => Math.round(x * 1000) / 1000;

export const BANDS = [
  { min: 0.8, label: 'very similar', angle: 'almost the same direction' },
  { min: 0.5, label: 'similar', angle: 'a similar direction' },
  { min: 0.2, label: 'a little related', angle: 'directions that only partly agree' },
  { min: -0.2, label: 'unrelated', angle: 'roughly right angles to each other' },
  { min: -Infinity, label: 'very different', angle: 'opposite directions' },
];
export const band = (cos) => BANDS.find((b) => cos >= b.min);

export function work(a, b) {
  const v = {};
  if (a) Object.assign(v, { wa: a.text, x1: a.p[0], y1: a.p[1], z1: a.p[2] });
  if (b) Object.assign(v, { wb: b.text, x2: b.p[0], y2: b.p[1], z2: b.p[2] });
  if (!a || !b) return v;
  const [p1, p2, p3] = [0, 1, 2].map((k) => r3(a.p[k] * b.p[k]));
  const dot = r3(p1 + p2 + p3);
  const [s1, s2, s3] = a.p.map((x) => r3(x * x));
  const [t1, t2, t3] = b.p.map((x) => r3(x * x));
  const ssa = r3(s1 + s2 + s3);
  const ssb = r3(t1 + t2 + t3);
  const na = r3(Math.sqrt(ssa));
  const nb = r3(Math.sqrt(ssb));
  const nab = r3(na * nb);
  const cos = Math.max(-1, Math.min(1, r3(dot / nab)));
  const ang = Math.round((Math.acos(cos) * 1800) / Math.PI) / 10;
  return Object.assign(v, { p1, p2, p3, dot, s1, s2, s3, t1, t2, t3, ssa, ssb, na, nb, nab, cos, ang });
}

const PH = {
  wa: 'word a', wb: 'word b',
  x1: 'x₁', y1: 'y₁', z1: 'z₁', x2: 'x₂', y2: 'y₂', z2: 'z₂',
  p1: 'x₁x₂', p2: 'y₁y₂', p3: 'z₁z₂', dot: 'a·b',
  s1: 'x₁²', s2: 'y₁²', s3: 'z₁²', t1: 'x₂²', t2: 'y₂²', t3: 'z₂²',
  ssa: '…', ssb: '…', na: '|a|', nb: '|b|', nab: '|a||b|', cos: 'cos θ', ang: 'θ',
};
const COORDS = new Set(['x1', 'y1', 'z1', 'x2', 'y2', 'z2']);
const fmt = (k, v, paren) => {
  if (typeof v === 'string') return v;
  if (k === 'ang') return `${v.toFixed(1)}°`;
  let s = Math.abs(v).toFixed(COORDS.has(k) ? 2 : 3);
  if (v < 0 && Number(s) !== 0) s = paren ? `(−${s})` : `−${s}`;
  return s;
};
const S = (k, tone = 'n', paren = false) =>
  `<span class="slot tone-${tone}" data-k="${k}"${paren ? ' data-paren' : ''}><span class="v">${PH[k]}</span></span>`;
const A = (k) => S(k, 'a', true);
const B = (k) => S(k, 'b', true);
const R = (k) => S(k, 'r');
const N = (k) => S(k, 'n', true);

class Slot {
  constructor(el) {
    this.el = el;
    this.v = el.querySelector('.v');
    this.k = el.dataset.k;
    this.paren = el.hasAttribute('data-paren');
    this.value = null;
    this.token = 0;
  }

  set(value, delay) {
    if (value === undefined) value = null;
    if (value === this.value) return;
    const from = typeof this.value === 'number' ? this.value : 0;
    this.value = value;
    const token = ++this.token;
    if (value === null) {
      this.el.classList.remove('filled', 'pop');
      this.v.textContent = PH[this.k];
      return;
    }
    const show = () => {
      if (token !== this.token) return;
      this.el.classList.add('filled');
      this.el.classList.remove('pop');
      void this.el.offsetWidth;
      this.el.classList.add('pop');
      if (typeof value === 'string' || reducedMotion.matches) { this.v.textContent = fmt(this.k, value, this.paren); return; }
      const t0 = performance.now();
      const tick = (now) => {
        if (token !== this.token) return;
        const t = Math.min(1, (now - t0) / 500);
        this.v.textContent = fmt(this.k, t < 1 ? from + (value - from) * (1 - (1 - t) ** 3) : value, this.paren);
        if (t < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    if (reducedMotion.matches || !delay) show(); else setTimeout(show, delay);
  }
}

const STEPS = [
  {
    title: 'Words become arrows',
    summary: () => `${S('wa', 'a')} and ${S('wb', 'b')}`,
    idea: 'A model stores each word as a list of numbers (a vector). The real one uses 384; here they are squeezed to 3, so each word is an arrow to the point <b>(x, y, z)</b>.',
    lines: () => [
      `<b class="vn a">a</b> = ${S('wa', 'a')} = (${S('x1', 'a')}, ${S('y1', 'a')}, ${S('z1', 'a')})`,
      `<b class="vn b">b</b> = ${S('wb', 'b')} = (${S('x2', 'b')}, ${S('y2', 'b')}, ${S('z2', 'b')})`,
    ],
    visual: 'coords',
  },
  {
    title: 'Dot product',
    summary: () => `a · b = ${R('dot')}`,
    idea: 'Multiply matching numbers and add them. A product is <b>positive</b> when both words lean the same way, <b>negative</b> when they don’t.',
    lines: () => [
      'a · b = x₁x₂ + y₁y₂ + z₁z₂',
      `= ${A('x1')}×${B('x2')} + ${A('y1')}×${B('y2')} + ${A('z1')}×${B('z2')}`,
      `= ${N('p1')} + ${N('p2')} + ${N('p3')}`,
      `= ${R('dot')}`,
    ],
    visual: 'votes',
  },
  {
    title: 'Length of each arrow',
    summary: () => `|a| = ${R('na')}, |b| = ${R('nb')}`,
    idea: 'Longer arrows give a bigger dot product, so measure each length (Pythagoras in 3D) to take it out.',
    lines: () => [
      '|a| = √(x₁² + y₁² + z₁²)',
      `= √(${N('s1')} + ${N('s2')} + ${N('s3')}) = √${S('ssa')} = ${R('na')}`,
      '|b| = √(x₂² + y₂² + z₂²)',
      `= √(${N('t1')} + ${N('t2')} + ${N('t3')}) = √${S('ssb')} = ${R('nb')}`,
    ],
    visual: 'lengths',
  },
  {
    title: 'Cosine similarity',
    summary: () => `cos θ = ${R('cos')}`,
    idea: 'Divide by both lengths so only direction is left. This is the score models use for similarity.',
    lines: () => [
      'cos θ = (a · b) ÷ (|a| × |b|)',
      `= ${S('dot')} ÷ (${S('na')} × ${S('nb')})`,
      `= ${S('dot')} ÷ ${S('nab')}`,
      `= ${R('cos')}`,
    ],
    visual: 'scale',
  },
  {
    title: 'Angle between them',
    summary: () => `θ = ${R('ang')}`,
    idea: 'Turn the cosine back into an angle: the arc on the grid.',
    lines: () => ['θ = arccos(cos θ)', `= arccos(${S('cos')})`, `= ${R('ang')}`],
    visual: 'protractor',
  },
];

const wa = (w) => `<b class="wa">${esc(w)}</b>`;
const wb = (w) => `<b class="wb">${esc(w)}</b>`;
const AXN = ['x', 'y', 'z'];
const AX_LIMIT = 4;

const VISUALS = {
  coords(el) {
    el.innerHTML = `<div class="axes-m">${AXN.map((n) => `
      <div class="axrow"><span class="axn">${n}</span>
        <div class="track"><i class="mid"></i><i class="dot a"></i><i class="dot b"></i></div>
        <span class="ends"><span>−</span><span>+</span></span></div>`).join('')}</div><p class="say"></p>`;
    const as = el.querySelectorAll('.dot.a');
    const bs = el.querySelectorAll('.dot.b');
    const say = el.querySelector('.say');
    const place = (d, v) => {
      d.style.opacity = v == null ? '0' : '1';
      if (v != null) d.style.left = `${50 + Math.max(-48, Math.min(48, (v / AX_LIMIT) * 48))}%`;
    };
    return (v, a, b) => {
      [0, 1, 2].forEach((k) => { place(as[k], a?.p[k]); place(bs[k], b?.p[k]); });
      if (!a || !b) { say.textContent = 'Words from the same group bunch together.'; return; }
      const same = [0, 1, 2].filter((k) => Math.sign(a.p[k]) === Math.sign(b.p[k])).length;
      say.textContent = `Same sign on ${same} of 3 axes.`;
    };
  },

  votes(el) {
    const rows = [['x₁x₂', 'p1'], ['y₁y₂', 'p2'], ['z₁z₂', 'p3'], ['a · b', 'dot']];
    el.innerHTML = `<div class="bars-m">${rows.map(([n], i) => `
      <div class="brow${i === 3 ? ' total' : ''}"><span class="bn">${n}</span>
        <div class="track"><i class="mid"></i><i class="bar"></i></div><span class="bv"></span></div>`).join('')}</div><p class="say"></p>`;
    const bars = el.querySelectorAll('.bar');
    const vals = el.querySelectorAll('.bv');
    const say = el.querySelector('.say');
    return (v, a, b) => {
      const nums = rows.map(([, k]) => v[k]);
      const scale = Math.max(0.01, ...nums.filter((x) => x != null).map(Math.abs));
      nums.forEach((x, i) => {
        const w = x == null ? 0 : (Math.abs(x) / scale) * 50;
        bars[i].style.left = `${x == null || x >= 0 ? 50 : 50 - w}%`;
        bars[i].style.width = `${w}%`;
        bars[i].className = `bar ${x != null && x < 0 ? 'neg' : 'pos'}`;
        vals[i].textContent = x == null ? '' : fmt('n', x);
      });
      if (!a || !b) { say.textContent = ''; return; }
      say.textContent = v.dot >= 0 ? 'Positive overall: the arrows agree.' : 'Negative overall: the arrows disagree.';
    };
  },

  lengths(el) {
    el.innerHTML = `<div class="bars-m">
      <div class="brow"><span class="bn"><b class="vn a">|a|</b></span><div class="track from0"><i class="bar len-a"></i></div><span class="bv"></span></div>
      <div class="brow"><span class="bn"><b class="vn b">|b|</b></span><div class="track from0"><i class="bar len-b"></i></div><span class="bv"></span></div>
    </div><p class="say"></p>`;
    const bars = el.querySelectorAll('.bar');
    const vals = el.querySelectorAll('.bv');
    const say = el.querySelector('.say');
    return (v, a, b) => {
      [v.na, v.nb].forEach((x, i) => {
        bars[i].style.width = x == null ? '0' : `${Math.min(100, (x / 5) * 100)}%`;
        vals[i].textContent = x == null ? '' : fmt('n', x);
      });
      if (!a || !b) { say.textContent = ''; return; }
      say.textContent = `|a| × |b| = ${fmt('n', v.nab)}, the most a · b could ever be.`;
    };
  },

  scale(el) {
    const zones = BANDS.slice().reverse();
    const lo = (z, i) => (i === 0 ? -1 : z.min);
    const hi = (i) => (i === zones.length - 1 ? 1 : zones[i + 1].min);
    const pos = (c) => ((c + 1) / 2) * 100;
    el.innerHTML = `
      <div class="scale-m">
        <div class="zones">${zones.map((z, i) => `<i class="zone z${i}" style="left:${pos(lo(z, i))}%;width:${pos(hi(i)) - pos(lo(z, i))}%"></i>`).join('')}<i class="marker"></i></div>
        <div class="ticks"><span>−1 opposite</span><span>0 unrelated</span><span>1 same</span></div>
      </div><p class="say"></p>`;
    const marker = el.querySelector('.marker');
    const zoneEls = el.querySelectorAll('.zone');
    const say = el.querySelector('.say');
    return (v, a, b) => {
      if (!a || !b) { marker.style.opacity = '0'; zoneEls.forEach((z) => z.classList.remove('on')); say.textContent = ''; return; }
      marker.style.opacity = '1';
      marker.style.left = `${pos(v.cos)}%`;
      const bd = band(v.cos);
      zoneEls.forEach((z, i) => z.classList.toggle('on', zones[i] === bd));
      say.innerHTML = `${wa(a.text)} and ${wb(b.text)} are <b>${bd.label}</b>.`;
    };
  },

  protractor(el) {
    const cx = 140, cy = 100, R = 82;
    const pt = (deg, r = R) => [cx + r * Math.cos((deg * Math.PI) / 180), cy - r * Math.sin((deg * Math.PI) / 180)];
    const ticks = [0, 30, 60, 90, 120, 150, 180].map((d) => {
      const [x1, y1] = pt(d);
      const [x2, y2] = pt(d, R - (d % 90 ? 5 : 9));
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    }).join('');
    el.innerHTML = `
      <div class="angle-m"><svg viewBox="0 0 280 118" aria-hidden="true">
        <path class="arc" d="M ${cx + R} ${cy} A ${R} ${R} 0 0 0 ${cx - R} ${cy}"/>
        <g class="ticks">${ticks}</g>
        <path class="wedge" d=""/>
        <line class="ray ray-a" x1="${cx}" y1="${cy}" x2="${cx + R}" y2="${cy}"/>
        <line class="ray ray-b" x1="${cx}" y1="${cy}" x2="${cx + R}" y2="${cy}"/>
        <text x="${cx + R}" y="${cy + 13}" text-anchor="middle">0° same</text>
        <text x="${cx}" y="${cy - R - 4}" text-anchor="middle">90° unrelated</text>
        <text x="${cx - R}" y="${cy + 13}" text-anchor="middle">180° opposite</text>
        <text class="deg" x="${cx}" y="${cy - 16}" text-anchor="middle"></text>
      </svg></div><p class="say"></p>`;
    const wedge = el.querySelector('.wedge');
    const rayB = el.querySelector('.ray-b');
    const deg = el.querySelector('.deg');
    const box = el.querySelector('.angle-m');
    const say = el.querySelector('.say');
    let cur = 0;
    const draw = (d) => {
      cur = d;
      const r = R - 14;
      const [x, y] = pt(d, r);
      wedge.setAttribute('d', d > 0.1 ? `M ${cx} ${cy} L ${cx + r} ${cy} A ${r} ${r} 0 0 0 ${x.toFixed(2)} ${y.toFixed(2)} Z` : '');
      const [bx, by] = pt(d);
      rayB.setAttribute('x2', bx.toFixed(2));
      rayB.setAttribute('y2', by.toFixed(2));
    };
    const tween = (to) => {
      if (reducedMotion.matches) { draw(to); return; }
      const from = cur;
      const t0 = performance.now();
      const step = (now) => {
        const t = Math.min(1, (now - t0) / 700);
        draw(from + (to - from) * (1 - (1 - t) ** 3));
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    return (v, a, b) => {
      box.classList.toggle('empty', !(a && b));
      if (!a || !b) { tween(0); deg.textContent = ''; say.textContent = ''; return; }
      tween(v.ang);
      deg.textContent = fmt('ang', v.ang);
      const ang = band(v.cos).angle;
      say.textContent = ang[0].toUpperCase() + ang.slice(1) + '.';
    };
  },
};

export function initLesson(root, { onStep, onTry, tryPairs = [] }) {
  root.innerHTML = `
    <header class="lesson-head">
      <div id="verdict" class="verdict empty">
        <span class="v-pair">Pick two words</span>
        <span class="v-rel">or try a pair</span>
        <div class="try">${tryPairs.map(([x, y], i) => `<button data-i="${i}">${esc(x)} &amp; ${esc(y)}</button>`).join('')}</div>
      </div>
    </header>
    <ol class="steps">${STEPS.map((s, i) => `
      <li class="step" data-step="${i}">
        <button class="step-head" aria-expanded="false">
          <span class="step-n">${i + 1}</span>
          <span class="step-text"><span class="step-title">${s.title}</span><span class="step-sum">${s.summary()}</span></span>
          ${icon('down', 'chev')}
        </button>
        <div class="step-body">
          <p class="idea">${s.idea}</p>
          <div class="math">${s.lines().map((l) => `<div class="ln">${l}</div>`).join('')}</div>
          <div class="visual"></div>
          <div class="nav">
            ${i > 0 ? `<button class="back">${icon('back')}Back</button>` : '<span></span>'}
            ${i < STEPS.length - 1 ? `<button class="next">Next${icon('next')}</button>` : ''}
          </div>
        </div>
      </li>`).join('')}
    </ol>`;
  root.querySelectorAll('.try button').forEach((btn) => btn.addEventListener('click', () => onTry(...tryPairs[Number(btn.dataset.i)])));

  const stepEls = [...root.querySelectorAll('.step')];
  const slots = stepEls.map((el) => [...el.querySelectorAll('.slot')].map((s) => new Slot(s)));
  const renders = stepEls.map((el, i) => VISUALS[STEPS[i].visual](el.querySelector('.visual')));
  const verdict = root.querySelector('#verdict');
  let active = -1;
  let last = { v: {}, a: null, b: null };

  function open(i, scroll = true) {
    if (i === active) return;
    active = i;
    stepEls.forEach((el, k) => {
      el.classList.toggle('open', k === i);
      el.querySelector('.step-head').setAttribute('aria-expanded', String(k === i));
    });
    if (scroll && !reducedMotion.matches) stepEls[i].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    onStep(i);
  }
  stepEls.forEach((el, i) => {
    el.querySelector('.step-head').addEventListener('click', () => open(i));
    el.querySelector('.next')?.addEventListener('click', () => open(i + 1));
    el.querySelector('.back')?.addEventListener('click', () => open(i - 1));
  });
  open(0, false);

  return {
    get step() { return active; },
    open,
    update(a, b) {
      const v = work(a, b);
      last = { v, a, b };
      slots.forEach((list, si) => list.forEach((s, i) => s.set(v[s.k] ?? null, si * 240 + i * 40)));
      stepEls.forEach((el, si) => {
        const done = slots[si].every((s) => v[s.k] != null);
        setTimeout(() => el.classList.toggle('done', done), reducedMotion.matches ? 0 : si * 240 + 300);
        setTimeout(() => renders[si](last.v, last.a, last.b), reducedMotion.matches ? 0 : si * 240 + 200);
      });
      const [pair, rel] = verdict.querySelectorAll('span');
      verdict.classList.toggle('empty', !(a && b));
      if (a && b) {
        pair.textContent = `${a.text} vs ${b.text}`;
        const lbl = band(v.cos).label;
        rel.textContent = `${lbl[0].toUpperCase()}${lbl.slice(1)}, cos ${fmt('n', v.cos)}, ${fmt('ang', v.ang)}`;
      } else {
        pair.textContent = a ? `${a.text} vs ?` : 'Pick two words';
        rel.textContent = a ? 'Add a second word' : 'or try a pair';
      }
      verdict.classList.toggle('show-try', !a);
    },
  };
}
