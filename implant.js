// Процедурная модель зубного импланта в разрезе челюсти: коронка, абатмент, титановый винт, десна и кость.
// Интерфейс как у buildWatch из watch.js, чтобы страница-рассказ работала без изменений:
// { watch, update(t, exploded), parts, anchor, setVariant, setCrown, setAbutment }.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { studioEnv } from './watch.js';

const TAU = Math.PI * 2;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// жевательный зуб: тело вращения, сверху четыре бугорка и бороздка между ними
function toothGeometry(scaleX = 1.06, scaleZ = .94) {
  const prof = [[0, 0], [.27, 0], [.36, .06], [.43, .22], [.45, .4], [.43, .52], [.36, .6], [.22, .65], [.08, .6], [0, .57]];
  const g = new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0], p[1])), 96);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const r = Math.hypot(v.x, v.z), a = Math.atan2(v.z, v.x);
    if (v.y > .42) v.y += .075 * Math.pow(.5 + .5 * Math.cos(4 * a + .4), 1.6) * smooth(.05, .3, r) * smooth(.42, .58, v.y);
    v.x *= scaleX; v.z *= scaleZ;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return g;
}

// срез кости: плотный край (кортикальный слой) и пористая середина
function boneTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 768;
  const x = c.getContext('2d');
  let seed = 3; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  x.fillStyle = '#e8d9bd'; x.fillRect(0, 0, 1024, 768);
  for (let i = 0; i < 2600; i++) {
    const px = rnd() * 1024, py = rnd() * 768, edge = Math.min(px, 1024 - px, py, 768 - py);
    if (edge < 46) continue;                                   // у края — сплошной плотный слой без пор
    const r = 3 + rnd() * 11;
    x.fillStyle = `rgba(${150 + rnd() * 40 | 0},${105 + rnd() * 30 | 0},${80 + rnd() * 25 | 0},${.35 + rnd() * .35})`;
    x.beginPath(); x.ellipse(px, py, r, r * (.5 + rnd() * .6), rnd() * TAU, 0, TAU); x.fill();
  }
  const g = x.createLinearGradient(0, 0, 0, 60); g.addColorStop(0, 'rgba(255,250,240,.9)'); g.addColorStop(1, 'rgba(255,250,240,0)');
  x.fillStyle = g; x.fillRect(0, 0, 1024, 60);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function buildImplant(scene, opts = {}) {
  if (opts.renderer) scene.environment = studioEnv(opts.renderer);

  const watch = new THREE.Group(); scene.add(watch);          // имя «watch» оставлено ради совместимости со страницей
  const inner = new THREE.Group(); inner.position.y = .72; watch.add(inner);   // центр модели — посередине по высоте

  /* ── материалы ── */
  const titanium = new THREE.MeshStandardMaterial({ color: 0xbfc3c8, metalness: 1, roughness: .32, envMapIntensity: 1.7 });
  const titaniumPol = new THREE.MeshStandardMaterial({ color: 0xe6e9ec, metalness: 1, roughness: .12, envMapIntensity: 1.9 });
  const zirconAbut = new THREE.MeshPhysicalMaterial({ color: 0xf2efe8, roughness: .28, clearcoat: .6, clearcoatRoughness: .2 });
  const crownMats = [
    new THREE.MeshPhysicalMaterial({ color: 0xf6f3ec, roughness: .32, clearcoat: .35, clearcoatRoughness: .25, sheen: .3, sheenColor: 0xffffff }),   // диоксид циркония
    new THREE.MeshPhysicalMaterial({ color: 0xf6f3ec, roughness: .12, clearcoat: 1, clearcoatRoughness: .05, transmission: .18, thickness: .6, ior: 1.5 }),  // E.max — светится по краю
    new THREE.MeshPhysicalMaterial({ color: 0xf6f3ec, roughness: .22, clearcoat: .7, clearcoatRoughness: .12 }),   // металлокерамика
  ];
  const natural = new THREE.MeshPhysicalMaterial({ color: 0xeee5cf, roughness: .3, clearcoat: .5, clearcoatRoughness: .2 });
  const rootMat = new THREE.MeshStandardMaterial({ color: 0xe6d6b4, roughness: .6 });
  const gumMat = new THREE.MeshPhysicalMaterial({ color: 0xe48f96, roughness: .5, sheen: .5, sheenColor: 0xffc9cc, clearcoat: .25, clearcoatRoughness: .4 });
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xeadcc2, roughness: .85 });
  const boneCut = new THREE.MeshStandardMaterial({ map: boneTexture(), roughness: .9 });

  // слои для разборки: off — насколько слой поднимается при разборке
  const layers = [];
  const layer = off => { const g = new THREE.Group(); g.userData.off = off; inner.add(g); layers.push(g); return g; };
  const L = { crown: layer(1.55), abut: layer(.95), fix: layer(.42), tissue: layer(0) };
  const add = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const lathe = (pts, mat, parent, seg = 72) => add(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg), mat, 0, 0, 0, parent);

  /* ── ткани: челюсть в разрезе по линии зубов; передняя грань — срез ── */
  add(new RoundedBoxGeometry(2.8, 1.9, 1.1, 4, .14), boneMat, 0, -1.31, -.55, L.tissue);
  add(new THREE.PlaneGeometry(2.62, 1.72), boneCut, 0, -1.31, .002, L.tissue);
  const gum = add(new RoundedBoxGeometry(2.8, .42, 1.14, 5, .17), gumMat, 0, -.2, -.57, L.tissue);
  gum.scale.y = .9;

  /* ── соседние зубы: видно, как корень стоит в кости рядом с имплантом ── */
  for (const sx of [-1.12, 1.12]) {
    const t = add(toothGeometry(1, .9), natural, sx, -.06, 0, L.tissue); t.scale.setScalar(.95);
    lathe([[0, -1.25], [.06, -1.22], [.2, -.6], [.27, -.05], [0, -.05]], rootMat, L.tissue).position.x = sx;
  }

  /* ── имплант: титановый винт с резьбой ── */
  const core = y => y < -1.7 ? .1 + (y + 1.86) * .55 : y < -1.45 ? .17 + (y + 1.7) * .12 : .2 + (y + 1.45) * .02;
  lathe([[0, -1.86], [.1, -1.86], [.17, -1.7], [.2, -1.45], [.221, -.38], [.221, -.34], [0, -.34]], titanium, L.fix);
  {
    const turns = 10, y0 = -1.74, y1 = -.46, pts = [];
    for (let i = 0; i <= 900; i++) {
      const t = i / 900, a = t * turns * TAU, y = y0 + (y1 - y0) * t, r = core(y) + .022;
      pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
    }
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 1400, .026, 6, false), titanium, 0, 0, 0, L.fix);
  }
  lathe([[0, -.34], [.226, -.34], [.226, -.27], [.21, -.24], [0, -.24]], titaniumPol, L.fix);   // гладкая шейка у десны

  /* ── абатмент: переходник через десну ── */
  const abut = lathe([[0, -.24], [.2, -.24], [.215, -.16], [.2, -.1], [.15, .05], [.135, .34], [.11, .41], [0, .41]], titanium, L.abut);

  /* ── коронка ── */
  const crown = add(toothGeometry(), crownMats[0], 0, .02, 0, L.crown);

  watch.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });

  // подписи деталей в разборке: p — точка на детали, off — смещение её слоя
  const parts = [
    { name: 'Коронка',  mat: 'диоксид циркония',     p: [-.3, .5, .1],  layer: L.crown },   // точки разнесены по ширине, чтобы линии подписей не перекрещивались
    { name: 'Абатмент', mat: 'титан',                p: [.17, .1, .05], layer: L.abut },
    { name: 'Имплант',  mat: 'титан, винт с резьбой', p: [.24, -1.1, .05], layer: L.fix },
    { name: 'Десна',    mat: 'мягкие ткани',         p: [-.75, -.12, .02], layer: L.tissue },
    { name: 'Кость',    mat: 'челюсть в разрезе',    p: [.75, -1.5, .02],  layer: L.tissue },
  ];
  (opts.partMats || []).forEach((m, i) => { if (m && parts[i]) parts[i].mat = m; });
  let ex = 0;
  const anchor = (i, side, v) => { const p = parts[i]; v.set(p.p[0], p.p[1] + p.layer.userData.off * ex, p.p[2]); return inner.localToWorld(v); };

  function update(t, exploded = false) {
    ex += ((exploded ? 1 : 0) - ex) * .07;
    const k = ex * ex * (3 - 2 * ex);
    for (const g of layers) g.position.y = g.userData.off * k;
    return ex;
  }
  const setVariant = v => { if (v.crown) crownMats.forEach(m => m.color.set(v.crown)); };
  const setCrown = i => { crown.material = crownMats[i] || crownMats[0]; };
  const setAbutment = i => { abut.material = i === 1 ? zirconAbut : titanium; };
  const noop = () => {};
  return { watch, update, parts, anchor, setVariant, setCrown, setAbutment, setHands: noop, setRotor: noop, setCaseback: noop, setLogo: noop };
}
