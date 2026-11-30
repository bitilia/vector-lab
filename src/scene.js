import { cross, dot, norm, unit } from './vecmath.js';

const f = (x) => (Math.abs(x) < 1e-9 ? '0' : x.toFixed(4));
const v3 = (p) => p.map(f).join(',');

export const SCENE = {
  background: '#1F383F',
  gridMinor: '#2a4950',
  gridMajor: '#3f6670',
  a: '#F2B872',
  b: '#8ED6E6',
  shadow: '#F3F2ED',
  angle: '#B9E0D2',
  dome: '#1F383F',
};

// invisible wall that stops the camera zooming out forever (controls collide="true")
const BOUNDS_RADIUS = 12;

export const CATEGORY_COLORS = {
  people: '#C9A3E6',
  animals: '#9FD49B',
  food: '#F29E9E',
  vehicles: '#A9B7F5',
};

const GRID_HALF = 4;
export const AXES = [
  { text: 'x', to: [GRID_HALF + 0.4, 0, 0], color: '#E8A894' },
  { text: 'y', to: [0, 3.4, 0], color: '#A9D9B9' },
  { text: 'z', to: [0, 0, GRID_HALF + 0.4], color: '#A6C8EC' },
];

export const STEP_LAYERS = [
  { guides: true }, // 1 vectors: x, y, z guides
  { shadow: true }, // 2 dot product: b's shadow on a
  {}, // 3 lengths: just the two arrows
  { arc: true }, // 4 cosine
  { arc: true }, // 5 angle
];

function alignY(dir, at) {
  const y = unit(dir);
  const ref = Math.abs(y[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0];
  const x = unit(cross(y, ref));
  const z = cross(x, y);
  return [...x, 0, ...y, 0, ...z, 0, ...at, 1];
}

function arrow(id, p, mat, selected) {
  const len = norm(p);
  if (len < 1e-6) return `<group id="${id}"/>`;
  const dir = unit(p);
  const r = selected ? 0.03 : 0.014;
  const head = Math.min(selected ? 0.32 : 0.2, len * 0.4);
  const headR = selected ? 0.095 : 0.055;
  const shaftEnd = p.map((c, i) => c - dir[i] * head * 0.9);
  const coneCenter = p.map((c, i) => c - dir[i] * (head / 2));
  const m = alignY(dir, coneCenter).map(f).join(',');
  return `<group id="${id}" material="${mat}" collide="false">
    <line from="0,0,0" to="${v3(shaftEnd)}" radius="${r}" segments="8"/>
    <cone radius="${headR}" height="${head}" segments="20" transform="matrix(${m})"/>
  </group>`;
}

const seg = (a, b, r, mat) => `<line from="${v3(a)}" to="${v3(b)}" radius="${r}" segments="6" material="${mat}" collide="false"/>`;

function guides(p, mat) {
  const [x, y, z] = p;
  const out = [];
  if (Math.abs(y) > 0.02) out.push(seg(p, [x, 0, z], 0.007, mat));
  if (Math.abs(z) > 0.02) out.push(seg([x, 0, z], [x, 0, 0], 0.007, mat));
  if (Math.abs(x) > 0.02) out.push(seg([x, 0, z], [0, 0, z], 0.007, mat));
  return out.join('');
}

export function shadowPoint(a, b) {
  const k = dot(a, b) / dot(a, a);
  return a.map((x) => x * k);
}

export function arcPoints(a, b, r, steps = 40) {
  const ua = unit(a);
  const ub = unit(b);
  const th = Math.acos(Math.max(-1, Math.min(1, dot(ua, ub))));
  if (th < 1e-3) return null;
  const s = Math.sin(th);
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const w1 = s < 1e-4 ? 1 - t : Math.sin((1 - t) * th) / s;
    const w2 = s < 1e-4 ? t : Math.sin(t * th) / s;
    pts.push(ua.map((x, k) => (x * w1 + ub[k] * w2) * r));
  }
  return pts;
}
export const arcRadius = (a, b) => Math.max(0.5, 0.45 * Math.min(norm(a), norm(b), 3.2));

export function buildScene(words, selection, step) {
  const [selA, selB] = selection;
  const a = words.find((w) => w.id === selA);
  const b = words.find((w) => w.id === selB);
  const hasPair = !!(a && b);
  const layer = hasPair ? STEP_LAYERS[step] || {} : { guides: true };

  const out = [];
  out.push(`<es3d version="1">
  <environment background="${SCENE.background}" intensity="0.9"/>
  <camera position="5.6,3.6,6.8" target="0,0,0" fov="40"/>
  <controls mode="orbit" minDistance="2" collide="true" targetMin="-3,-3,-3" targetMax="3,3,3"/>
  <material id="matBounds" color="${SCENE.dome}" unlit="true" doubleSided="true"/>
  <sphere id="bounds" radius="${BOUNDS_RADIUS}" segments="96" material="matBounds"/>
  <material id="gridMinor" color="${SCENE.gridMinor}" unlit="true"/>
  <material id="gridMajor" color="${SCENE.gridMajor}" unlit="true"/>
  <material id="vecA" color="${SCENE.a}" unlit="true"/>
  <material id="vecB" color="${SCENE.b}" unlit="true"/>
  <material id="guideA" color="${SCENE.a}" unlit="true" opacity="0.65"/>
  <material id="guideB" color="${SCENE.b}" unlit="true" opacity="0.65"/>
  <material id="matShadow" color="${SCENE.shadow}" unlit="true"/>
  <material id="matShadowFaint" color="${SCENE.shadow}" unlit="true" opacity="0.5"/>
  <material id="matAngle" color="${SCENE.angle}" unlit="true"/>`);
  for (const [cat, color] of Object.entries(CATEGORY_COLORS)) {
    out.push(`<material id="cat-${cat}" color="${color}" unlit="true" opacity="${hasPair ? 0.4 : 0.85}"/>`);
  }

  out.push('<group id="floor" collide="false">');
  for (let i = -GRID_HALF; i <= GRID_HALF; i++) {
    const mat = i === 0 ? 'gridMajor' : 'gridMinor';
    out.push(`<line from="${i},0,${-GRID_HALF}" to="${i},0,${GRID_HALF}" radius="0.005" segments="4" material="${mat}"/>`);
    out.push(`<line from="${-GRID_HALF},0,${i}" to="${GRID_HALF},0,${i}" radius="0.005" segments="4" material="${mat}"/>`);
  }
  out.push('</group><group id="axes" collide="false">');
  for (const ax of AXES) out.push(`<line from="0,0,0" to="${v3(ax.to)}" radius="0.01" segments="6" color="${ax.color}" material="gridMajor"/>`);
  out.push('<sphere radius="0.045" color="#F3F2ED" material="gridMajor"/></group>');

  for (const w of words) {
    if (w === a || w === b) continue;
    out.push(arrow(w.id, w.p, `cat-${w.category}`, false));
  }
  if (a) out.push(arrow(a.id, a.p, 'vecA', true));
  if (b) out.push(arrow(b.id, b.p, 'vecB', true));

  if (layer.guides) {
    if (a) out.push(guides(a.p, 'guideA'));
    if (b) out.push(guides(b.p, 'guideB'));
  }
  if (hasPair && layer.shadow) {
    const q = shadowPoint(a.p, b.p);
    const k = dot(a.p, b.p) / dot(a.p, a.p);
    if (k > 1 || k < 0) out.push(seg(k > 1 ? a.p : [0, 0, 0], q, 0.008, 'matShadowFaint'));
    out.push(seg(b.p, q, 0.009, 'matShadowFaint'));
    out.push(seg([0, 0, 0], q, 0.05, 'matShadow'));
  }
  if (hasPair && layer.arc) {
    const pts = arcPoints(a.p, b.p, arcRadius(a.p, b.p));
    if (pts) out.push(`<polyline id="angle" points="${pts.map(v3).join(' ')}" radius="0.02" segments="6" material="matAngle" collide="false"/>`);
  }

  out.push('</es3d>');
  return out.join('\n');
}
