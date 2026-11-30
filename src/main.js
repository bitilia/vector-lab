import vocab from './vocab.json';
import { buildScene, AXES, CATEGORY_COLORS, STEP_LAYERS, arcPoints, arcRadius, shadowPoint } from './scene.js';
import { initLesson } from './lesson.js';
import { glass } from './glass.js';
import { icon } from './icons.js';
import './style.css';

const $ = (s) => document.querySelector(s);
const viewport = $('#viewport');
const canvas = $('#scene');
const labelLayer = $('#labels');
const guideEl = $('#guide');
const tabsEl = $('#tabs');
const chipsEl = $('#chips');
const clearBtn = $('#clear');
const loader = $('#loader');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const WORDS = vocab.words.map((w) => ({ ...w, id: `w-${w.text}` }));
const byText = new Map(WORDS.map((w) => [w.text, w]));
const TRY_PAIRS = [['king', 'queen'], ['dog', 'puppy'], ['cat', 'truck']];

const state = {
  onGrid: [], // words on the grid, in the order added
  selection: [null, null], // ids of a and b
  step: 0,
  tab: vocab.categories[0].id,
};
const growing = new Map(); // id -> start time of the grow-in animation
let stage = null;

const lesson = initLesson($('#lesson'), {
  tryPairs: TRY_PAIRS,
  onTry: (x, y) => tryPair(x, y),
  onStep(i) {
    state.step = i;
    if (!stage) return; // the first step opens before the 3D view exists
    drawScene();
    rebuildLabels();
  },
});

const byId = (id) => WORDS.find((w) => w.id === id) || null;
const roleOf = (id) => (state.selection[0] === id ? 'a' : state.selection[1] === id ? 'b' : null);
const pair = () => [byId(state.selection[0]), byId(state.selection[1])];

function setProgress(f) {
  loader.style.setProperty('--p', String(f));
  if (f >= 1) setTimeout(() => loader.classList.add('done'), 250);
}

function drawScene() {
  if (!stage) return;
  stage.show(buildScene(state.onGrid, state.selection, state.step), { keepCamera: true });
  applyGrowth(performance.now());
}

function redraw() {
  drawScene();
  rebuildLabels();
  renderDock();
  renderGuide();
  clearBtn.hidden = !state.onGrid.length;
  const [a, b] = pair();
  lesson.update(a, b);
}

function renderGuide() {
  const [a, b] = pair();
  guideEl.hidden = !!(a && b);
  guideEl.textContent = !state.onGrid.length ? 'Tap a word below to add it'
    : !a ? 'Tap an arrow to select it'
      : !b ? `Add a word to compare with ${a.text}` : '';
}

const GROW_MS = 460;
function growScale(id, now) {
  const t0 = growing.get(id);
  if (t0 === undefined) return 1;
  const t = Math.min(1, (now - t0) / GROW_MS);
  const u = t - 1;
  return 1 + 2.4 * u * u * u + 1.4 * u * u;
}
function applyGrowth(now) {
  if (!growing.size || !stage) return;
  const entries = [];
  for (const [id, t0] of growing) {
    const s = Math.max(0.001, growScale(id, now));
    entries.push([id, [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1]]);
    if (now - t0 >= GROW_MS) growing.delete(id);
  }
  stage.setTransforms(entries);
}

let labels = [];
function addLabel(cls, text, p, extra = {}) {
  const el = document.createElement(extra.onClick ? 'button' : 'div');
  el.className = `label ${cls}`;
  if (extra.role) {
    el.dataset.role = extra.role;
    const tag = document.createElement('b');
    tag.append(Object.assign(document.createElement('span'), { textContent: extra.role }));
    el.appendChild(tag);
  }
  el.append(text);
  if (extra.color) el.style.setProperty('--c', extra.color);
  if (extra.onClick) el.addEventListener('click', extra.onClick);
  labelLayer.appendChild(el);
  labels.push({ el, p, id: extra.id, priority: extra.priority || 0, fixed: cls !== 'word' });
}
function rebuildLabels() {
  labelLayer.textContent = '';
  labels = [];
  for (const ax of AXES) addLabel('axis', ax.text, ax.to, { color: ax.color });
  for (const w of state.onGrid) {
    const role = roleOf(w.id);
    addLabel('word', w.text, w.p, {
      id: w.id, role, priority: role ? 2 : 1, color: CATEGORY_COLORS[w.category],
      onClick: () => toggleSelect(w.id),
    });
  }
  const [a, b] = pair();
  const layer = a && b ? STEP_LAYERS[state.step] || {} : {};
  if (a && b && layer.arc) {
    const pts = arcPoints(a.p, b.p, arcRadius(a.p, b.p) + 0.3);
    if (pts) addLabel('note', 'θ', pts[Math.floor(pts.length / 2)], { priority: 3 });
  }
  if (a && b && layer.shadow) addLabel('note', 'shadow of b on a', shadowPoint(a.p, b.p).map((x) => x * 0.5), { priority: 3 });
  for (const l of labels) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; }
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!stage?.camera) return;
  applyGrowth(now);
  const m = stage.camera.viewProj;
  const W = viewport.clientWidth;
  const H = viewport.clientHeight;
  const placed = [];
  for (const l of [...labels].sort((p, q) => q.priority - p.priority)) {
    const s = l.id ? growScale(l.id, now) : 1;
    const [x, y, z] = l.p.map((c) => c * s);
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
    const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
    const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cw <= 0.01) { l.el.style.visibility = 'hidden'; continue; }
    l.el.style.visibility = '';
    const sx = Math.max(4, Math.min(W - l.w - 4, ((cx / cw + 1) / 2) * W - l.w / 2));
    let sy = ((1 - cy / cw) / 2) * H - (l.fixed ? l.h / 2 : l.h + 10);
    let clear = true;
    // notes (θ, shadow) are placed first and never move; word labels avoid them
    if (l.priority === 3) placed.push({ x: sx, y: sy, w: l.w, h: l.h });
    if (!l.fixed) {
      for (let tries = 0; tries < 4; tries++) {
        const hit = placed.find((r) => sx < r.x + r.w + 4 && sx + l.w + 4 > r.x && sy < r.y + r.h + 2 && sy + l.h + 2 > r.y);
        if (!hit) { clear = true; break; }
        clear = false;
        sy = hit.y - l.h - 3;
      }
      placed.push({ x: sx, y: sy, w: l.w, h: l.h });
    }
    sy = Math.max(4, Math.min(H - l.h - 4, sy));
    l.el.classList.toggle('crowded', !clear);
    l.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
  }
}

function toggleSelect(id) {
  const [a, b] = state.selection;
  if (a === id) state.selection = [b, null];
  else if (b === id) state.selection = [a, null];
  else if (!a) state.selection = [id, b];
  else state.selection = [a, id];
  redraw();
}

function place(w) {
  if (state.onGrid.includes(w)) return false;
  state.onGrid.push(w);
  if (!reducedMotion.matches) growing.set(w.id, performance.now());
  return true;
}

function addWord(text) {
  const w = byText.get(text);
  if (!w) return;
  if (!place(w)) { toggleSelect(w.id); return; }
  state.selection = state.selection[0] ? [state.selection[0], w.id] : [w.id, state.selection[1]];
  redraw();
}

function tryPair(x, y) {
  const a = byText.get(x);
  const b = byText.get(y);
  place(a);
  place(b);
  state.selection = [a.id, b.id];
  lesson.open(0);
  redraw();
}

function removeWord(id) {
  state.onGrid = state.onGrid.filter((w) => w.id !== id);
  state.selection = state.selection.map((s) => (s === id ? null : s));
  if (!state.selection[0] && state.selection[1]) state.selection = [state.selection[1], null];
  growing.delete(id);
  redraw();
}

clearBtn.innerHTML = `${icon('clear')}<span>Clear</span>`;
clearBtn.setAttribute('aria-label', 'Clear the grid');
clearBtn.addEventListener('click', () => {
  state.onGrid = [];
  state.selection = [null, null];
  growing.clear();
  lesson.open(0);
  redraw();
});

function dialog(name) {
  const dlg = $(`#${name}`);
  const opener = $(`#${name}-open`);
  if (!dlg || !opener) return null;
  $(`#${name}-close`).innerHTML = icon('close');
  opener.addEventListener('click', () => dlg.showModal());
  $(`#${name}-close`).addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); // click outside
  return dlg;
}
dialog('privacy');
if (dialog('embed')) {
  const src = new URL('embed/', location.href.replace(/[^/]*$/, '')).href;
  const code = $('#embed-code');
  const copy = $('#embed-copy');
  code.value = `<iframe src="${src}" title="Word Vector Lab" width="100%" height="640" style="border:0;border-radius:16px;max-width:1100px" loading="lazy"></iframe>`;
  $('#embed-preview').href = src;
  code.addEventListener('focus', () => code.select());
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(code.value); } catch { code.select(); document.execCommand('copy'); }
    copy.textContent = 'Copied';
    setTimeout(() => (copy.textContent = 'Copy code'), 1600);
  });
}

function buildDock() {
  for (const cat of vocab.categories) {
    const tab = document.createElement('button');
    tab.className = 'tab';
    tab.role = 'tab';
    tab.dataset.cat = cat.id;
    tab.style.setProperty('--c', CATEGORY_COLORS[cat.id]);
    tab.innerHTML = '<i></i>';
    tab.append(cat.label);
    tab.addEventListener('click', () => { state.tab = cat.id; renderDock(); });
    tabsEl.appendChild(tab);
  }
}

function renderDock() {
  tabsEl.querySelectorAll('.tab').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.cat === state.tab)));
  chipsEl.textContent = '';
  for (const w of WORDS.filter((x) => x.category === state.tab)) {
    const role = roleOf(w.id);
    const placed = state.onGrid.includes(w);
    const wrap = document.createElement('span');
    wrap.className = 'chip';
    if (placed) wrap.classList.add('placed');
    if (role) wrap.dataset.role = role;
    const main = document.createElement('button');
    main.className = 'chip-main';
    main.draggable = !placed;
    if (role) {
      const tag = document.createElement('b');
      tag.append(Object.assign(document.createElement('span'), { textContent: role }));
      main.appendChild(tag);
    }
    main.append(w.text);
    main.setAttribute('aria-label', placed ? `${role ? `Deselect` : 'Select'} ${w.text}` : `Add ${w.text} to the grid`);
    main.addEventListener('click', () => addWord(w.text));
    main.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', w.text);
      e.dataTransfer.effectAllowed = 'copy';
      wrap.classList.add('dragging');
    });
    main.addEventListener('dragend', () => wrap.classList.remove('dragging'));
    wrap.appendChild(main);
    if (placed) {
      const del = document.createElement('button');
      del.className = 'chip-del';
      del.innerHTML = icon('close');
      del.setAttribute('aria-label', `Remove ${w.text} from the grid`);
      del.addEventListener('click', () => removeWord(w.id));
      wrap.appendChild(del);
    }
    chipsEl.appendChild(wrap);
  }
}

let dragDepth = 0;
viewport.addEventListener('dragenter', (e) => { e.preventDefault(); dragDepth++; viewport.classList.add('dropping'); });
viewport.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
viewport.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; viewport.classList.remove('dropping'); } });
viewport.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  viewport.classList.remove('dropping');
  addWord(e.dataTransfer.getData('text/plain').trim());
});

async function start() {
  setProgress(0.1);
  buildDock();
  renderDock();
  renderGuide();
  for (const el of document.querySelectorAll('[data-glass]')) glass(el, { rim: Number(el.dataset.glass) || 18 });
  const { createStage } = await import('@es3d/es3d/stage');
  setProgress(0.5);
  stage = await createStage(canvas, {
    autoOrbit: false,
    workers: 0,
    geometryStore: false,
    onPick: (hit) => {
      const id = hit?.names?.find((n) => n.startsWith('w-'));
      if (id) toggleSelect(id);
    },
    onError: (msg) => console.error('[es3d]', msg),
  });
  setProgress(0.75);
  redraw();
  await stage.drawn();
  setProgress(1);
  requestAnimationFrame(frame);
  document.body.classList.add('ready');
}

start().catch((err) => {
  console.error(err);
  guideEl.textContent = `Could not start the 3D view: ${err.message || err}`;
  loader.classList.add('failed');
});
