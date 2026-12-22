// Bốn mô hình 3D cho English Idioms, Book 1. Mỗi hàm trả về { root, update(t, dt), act() }.
// Mọi hình đều dựng bằng công thức: không có tệp lưới hay ảnh kèm theo. Đơn vị tuỳ ý, trục Y hướng lên, sàn ở y = 0.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const lerp = (a, b, k) => a + (b - a) * k;

/** Số ngẫu nhiên có hạt giống, để lần nào dựng cũng ra đúng một hình. */
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- vật liệu ----------
function canvasTex(w, h, draw, { color = true, rx = 1, ry = 1 } = {}) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function grain(seed, size, count, rMax, dark = 90) {
  return (g, w, h) => {
    const r = rng(seed); g.fillStyle = "#a0a0a0"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < count; i++) { const v = Math.floor(dark + r() * 150); g.fillStyle = `rgba(${v},${v},${v},.55)`; g.beginPath(); g.arc(r() * w, r() * h, 0.5 + r() * rMax, 0, TAU); g.fill(); }
  };
}
const weave = (g, w, h) => {
  g.fillStyle = "#808080"; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) { g.fillStyle = (x + y) / 8 % 2 ? "#b8b8b8" : "#585858"; g.fillRect(x + 1, y + 1, 6, 6); }
};
const mat = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.6, ...o });
const fabric = (color, rep = 6) => mat(color, { roughness: 0.95, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.45), bumpMap: canvasTex(64, 64, weave, { color: false, rx: rep, ry: rep }), bumpScale: 0.6 });
function woodTex(base, line, seed, rx = 1, ry = 1) {
  return canvasTex(512, 512, (g, w, h) => {
    const r = rng(seed); g.fillStyle = base; g.fillRect(0, 0, w, h); g.strokeStyle = line;
    for (let i = 0; i < 60; i++) {
      g.globalAlpha = 0.1 + r() * 0.35; g.lineWidth = 0.6 + r() * 3; const y = r() * h, a = 3 + r() * 9, f = 1 + Math.floor(r() * 2), p = r() * TAU;
      g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin((x / w) * TAU * f + p) * a); g.stroke();
    }
    g.globalAlpha = 1;
  }, { rx, ry });
}

// ---------- hình ----------
function mesh(geo, material, parent, pos, rot, scale) {
  const m = new THREE.Mesh(geo, material); m.castShadow = m.receiveShadow = true;
  if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot);
  if (scale) Array.isArray(scale) ? m.scale.set(...scale) : m.scale.setScalar(scale);
  parent?.add(m); return m;
}
const group = (parent, pos, rot) => { const g = new THREE.Group(); if (pos) g.position.set(...pos); if (rot) g.rotation.set(...rot); parent?.add(g); return g; };
const rbox = (x, y, z, r, seg = 6) => new RoundedBoxGeometry(x, y, z, seg, r);
const ball = (r, w = 32, h = 24) => new THREE.SphereGeometry(r, w, h);
const lathe = (pts, seg = 72) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(...p))).getPoints(pts.length * 10), seg);
/** Lathe giữ nguyên góc cạnh, không làm mềm. */
const latheHard = (pts, seg = 72) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), seg);
const curve = (pts) => new THREE.CatmullRomCurve3(pts.map((p) => V(...p)));
const tube = (pts, r, seg = 40) => new THREE.TubeGeometry(curve(pts), seg, r, 14, false);
function displace(geo, fn) {
  const p = geo.attributes.position, v = V();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v); p.setXYZ(i, v.x, v.y, v.z); }
  geo.computeVertexNormals(); return geo;
}
/** Tay hoặc chân: ống cong có hai đầu tròn. */
function limb(parent, material, pts, r) {
  const g = group(parent); mesh(tube(pts, r), material, g); for (const e of [pts[0], pts[pts.length - 1]]) mesh(ball(r * 1.01, 18, 14), material, g, e); return g;
}
/** Mắt có mí: lid = 0 mở to, 1 nhắm hẳn. */
function eye(parent, pos, r, lidMat, look = [0, 0]) {
  const g = group(parent, pos);
  mesh(ball(r), mat("#fffdf6", { roughness: 0.15, clearcoat: 1 }), g);
  const iris = group(g, null, [look[1], look[0], 0]);
  mesh(ball(r * 0.56, 24, 18), mat("#2a1a12", { roughness: 0.08, clearcoat: 1 }), iris, [0, 0, r * 0.56]);
  mesh(ball(r * 0.15, 12, 10), new THREE.MeshBasicMaterial({ color: "#ffffff" }), iris, [r * 0.2, r * 0.24, r * 1.03]);
  const lid = mesh(new THREE.SphereGeometry(r * 1.09, 32, 16, 0, TAU, 0, Math.PI / 2), lidMat, g);
  const set = (k) => { lid.rotation.x = lerp(-0.75, 1.35, k); };
  set(0); return { g, iris, set };
}

// ============================================================ couch potato
export function couchPotato() {
  const root = new THREE.Group();
  const green = fabric("#1f6b52", 4), greenDark = fabric("#185844", 4), wood = mat("#ffffff", { map: woodTex("#8a5a35", "#4c2c14", 3), roughness: 0.45, clearcoat: 0.3 });

  // thảm tròn có viền
  const rug = canvasTex(1024, 1024, (g, w) => {
    const c = w / 2; for (const [r, col] of [[1, "#f6ead0"], [0.93, "#b5382c"], [0.84, "#f6ead0"], [0.8, "#1f5b4c"], [0.6, "#f6ead0"], [0.57, "#d9a441"]]) { g.fillStyle = col; g.beginPath(); g.arc(c, c, c * r, 0, TAU); g.fill(); }
    g.fillStyle = "#f6ead0"; for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU; g.beginPath(); g.arc(c + Math.cos(a) * c * 0.7, c + Math.sin(a) * c * 0.7, c * 0.035, 0, TAU); g.fill(); }
  });
  const rugM = mesh(new THREE.CylinderGeometry(3.5, 3.54, 0.07, 120), [fabric("#f6ead0", 1), mat("#ffffff", { map: rug, roughness: 1, bumpMap: canvasTex(64, 64, weave, { color: false, rx: 40, ry: 40 }), bumpScale: 0.8 }), fabric("#f6ead0", 1)], root, [0, 0.035, 0.35]);
  rugM.castShadow = false;

  // ghế
  const couch = group(root, [0, 0.07, -0.25]);
  mesh(rbox(3.7, 0.5, 1.7, 0.16), greenDark, couch, [0, 0.55, 0]);
  for (const s of [-1, 1]) {
    mesh(rbox(1.5, 0.42, 1.55, 0.18, 8), green, couch, [s * 0.76, 0.95, 0.12]);
    mesh(rbox(1.52, 1.35, 0.5, 0.22, 8), green, couch, [s * 0.77, 1.62, -0.62], [-0.16, 0, 0]);
    // khuy bọc trên lưng ghế
    for (const [x, y] of [[-0.38, 0.28], [0.38, 0.28], [0, -0.02], [-0.38, -0.32], [0.38, -0.32]]) mesh(ball(0.055, 16, 12), greenDark, couch, [s * 0.77 + x, 1.66 + y, -0.35 - y * 0.16], null, [1, 1, 0.55]);
    // tay ghế cuộn tròn
    mesh(rbox(0.42, 0.95, 1.72, 0.18, 8), green, couch, [s * 1.78, 0.85, 0.02]);
    mesh(new THREE.CapsuleGeometry(0.31, 1.3, 12, 36), green, couch, [s * 1.84, 1.36, 0.04], [Math.PI / 2, 0, 0]);
    mesh(new THREE.TorusGeometry(0.2, 0.028, 12, 40), greenDark, couch, [s * 1.84, 1.36, 0.94]);
    mesh(ball(0.05, 16, 12), greenDark, couch, [s * 1.84, 1.36, 1.0]);
    for (const z of [-0.62, 0.66]) mesh(lathe([[0.001, 0], [0.07, 0.0], [0.08, 0.05], [0.12, 0.16], [0.13, 0.25], [0.08, 0.31], [0.1, 0.34]], 28), wood, couch, [s * 1.6, 0, z]);
  }
  mesh(rbox(0.86, 0.82, 0.34, 0.16, 8), fabric("#c4392d", 4), couch, [-1.18, 1.5, -0.12], [-0.28, 0.35, 0.32]);

  // củ khoai
  const potato = group(root, [0.42, 1.21, 0.02]);
  const body = (d) => {                                              // hướng đơn vị -> điểm trên vỏ khoai
    const lump = 1 + 0.045 * Math.sin(d.x * 4.1 + 1) + 0.04 * Math.sin(d.y * 5.2 + d.z * 3) + 0.03 * Math.sin(d.z * 7 + d.x * 5 + 2);
    const y = d.y * 1.16 * lump; const belly = 1 + 0.17 * Math.exp(-((y + 0.4) ** 2) / 0.45);
    return V(d.x * 0.86 * lump * belly + 0.07 * Math.sin(y * 1.5), y + 1.05, d.z * 0.76 * lump * belly);
  };
  const geo = new THREE.IcosahedronGeometry(1, 36), col = [], n = V(), skin = new THREE.Color("#cf9a58"), pale = new THREE.Color("#e3b777"), brown = new THREE.Color("#a26c38"), c = new THREE.Color();
  for (let i = 0; i < geo.attributes.position.count; i++) {
    n.fromBufferAttribute(geo.attributes.position, i).normalize();
    const k = Math.sin(n.x * 9 + n.y * 4) * Math.sin(n.y * 11 - n.z * 6) * 0.5 + 0.5;
    c.copy(skin).lerp(pale, k * 0.55).lerp(brown, clamp(-n.y * 0.55)); col.push(c.r, c.g, c.b);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); displace(geo, (v) => v.copy(body(v.normalize())));
  const skinBump = canvasTex(512, 512, grain(5, 512, 900, 3.4), { color: false, rx: 3, ry: 2 });
  const skinMat = mat("#ffffff", { vertexColors: true, roughness: 0.78, bumpMap: skinBump, bumpScale: 1.4 }), limbMat = mat("#cf9a58", { roughness: 0.75, bumpMap: skinBump, bumpScale: 1 });
  mesh(geo, skinMat, potato);
  const at = (x, y, z, out = 0) => { const d = V(x, y, z).normalize(), p = body(d); return p.addScaledVector(d, out).toArray(); };
  const r = rng(11);
  for (let i = 0; i < 30; i++) {                                     // mắt khoai: chấm lõm màu nâu, chừa khuôn mặt
    const d = V(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize(); if (d.z > 0.35 && d.y > -0.45 && d.y < 0.75) continue;
    const m = mesh(ball(1, 12, 8), mat("#7d5026", { roughness: 0.9 }), potato, body(d).toArray(), null, [0.045 + r() * 0.03, 0.022 + r() * 0.012, 0.014]); m.lookAt(potato.localToWorld(body(d).add(d))); m.castShadow = false;
  }
  const lidMat = mat("#bb8445", { roughness: 0.7 });
  const eyes = [-1, 1].map((s) => eye(potato, at(s * 0.31, 0.36, 0.86, -0.05), 0.185, lidMat, [-0.45, 0.08]));
  for (const s of [-1, 1]) {
    limb(potato, mat("#6b4120"), [at(s * 0.17, 0.66, 0.8, 0.02), at(s * 0.32, 0.73, 0.76, 0.03), at(s * 0.47, 0.64, 0.72, 0.02)], 0.032);
    mesh(ball(0.13, 20, 14), mat("#e07b5a", { roughness: 0.9, transparent: true, opacity: 0.55 }), potato, at(s * 0.52, 0.06, 0.8, -0.015), [0, s * 0.5, 0], [1, 0.72, 0.25]).castShadow = false;
  }
  limb(potato, mat("#5b2c16"), [at(-0.24, -0.02, 0.95, 0.012), at(-0.12, -0.1, 0.97, 0.016), at(0.04, -0.12, 0.98, 0.016), at(0.2, -0.05, 0.95, 0.014), at(0.29, 0.05, 0.92, 0.01)], 0.024);
  // chân duỗi, đi dép lê
  for (const s of [-1, 1]) {
    limb(potato, limbMat, [[s * 0.38, 0.2, 0.45], [s * 0.45, 0.22, 0.95], [s * 0.46, 0.0, 1.24], [s * 0.48, -0.36, 1.34]], 0.115);
    const f = group(potato, [s * 0.49, -0.5, 1.42], [0.28, s * 0.25, 0]);
    mesh(ball(1, 40, 28), fabric("#c4392d", 3), f, [0, 0.02, 0.1], null, [0.19, 0.16, 0.33]); mesh(ball(1, 40, 20), mat("#f6ead0", { roughness: 0.9 }), f, [0, -0.09, 0.1], null, [0.215, 0.07, 0.36]);
  }
  // tay trái ôm bát bỏng ngô, tay phải cầm điều khiển
  const bowl = group(potato, [-0.62, 0.62, 0.86], [0.12, 0, 0.1]);
  const stripes = canvasTex(512, 64, (g, w, h) => { for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? "#c4392d" : "#fff6e2"; g.fillRect((i * w) / 16, 0, w / 16 + 1, h); } });
  mesh(latheHard([[0.001, -0.24], [0.2, -0.24], [0.34, 0.12], [0.36, 0.13], [0.32, 0.11], [0.19, -0.2], [0.001, -0.2]], 64), mat("#ffffff", { map: stripes, roughness: 0.35, side: THREE.DoubleSide }), bowl);
  const pop = [];
  const popMat = mat("#fff1c9", { roughness: 0.85 }), popGeo = ball(0.05, 12, 10);
  const corn = (parent, p) => { const g = group(parent, p); for (let j = 0; j < 4; j++) mesh(popGeo, j ? popMat : mat("#f3cd6a", { roughness: 0.8 }), g, [(r() - 0.5) * 0.08, (r() - 0.5) * 0.06, (r() - 0.5) * 0.08], null, 0.75 + r() * 0.5); return g; };
  for (let i = 0; i < 34; i++) { const a = r() * TAU, q = Math.sqrt(r()) * 0.28; corn(bowl, [Math.cos(a) * q, 0.1 + (0.28 - q) * 0.45 + r() * 0.03, Math.sin(a) * q]); }
  for (const p of [[-0.35, 0.02, 1.02], [-0.98, 0.03, 0.7]]) corn(potato, p);
  limb(potato, limbMat, [at(-0.9, 0.0, 0.25, -0.06), [-1.16, 0.72, 0.5], [-1.03, 0.5, 0.82], [-0.86, 0.5, 0.94]], 0.085); mesh(ball(0.125), limbMat, potato, [-0.86, 0.52, 0.96], null, [1, 0.9, 1]);
  const flyer = corn(potato, [0, 0, 0]); flyer.visible = false;
  const arm = group(potato);
  limb(arm, limbMat, [at(0.9, 0.0, 0.25, -0.06), [1.18, 0.74, 0.46], [1.12, 0.62, 0.86], [0.86, 0.72, 1.12]], 0.085); mesh(ball(0.125), limbMat, arm, [0.85, 0.73, 1.13], null, [1, 0.9, 1]);
  const remote = group(arm, [0.76, 0.84, 1.28], [0.35, 0.5, 0.1]);
  mesh(rbox(0.17, 0.09, 0.52, 0.035), mat("#2c2f33", { roughness: 0.4 }), remote);
  for (let i = 0; i < 6; i++) mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 14), mat("#e8e1d0"), remote, [i % 2 ? 0.04 : -0.04, 0.05, -0.02 + Math.floor(i / 2) * 0.07]);
  mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.022, 16), mat("#d23b2c"), remote, [0, 0.05, -0.17]);

  // ti vi cổ, quay mặt về phía ghế
  const tv = group(root, [-2.75, 0.07, 1.0], [0, 1.02, 0]);
  mesh(rbox(1.35, 1.0, 0.8, 0.14, 8), wood, tv, [0, 0.98, 0]);
  mesh(rbox(1.18, 0.82, 0.1, 0.1, 8), mat("#f0e2c2", { roughness: 0.4 }), tv, [0, 0.98, 0.39]);
  const screen = mesh(rbox(0.78, 0.62, 0.1, 0.12, 8), new THREE.MeshStandardMaterial({ color: "#0e1a1c", emissive: "#8fd8e8", emissiveIntensity: 1.1, roughness: 0.15 }), tv, [-0.14, 0.98, 0.43]);
  for (const y of [1.18, 0.98]) mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.06, 24), mat("#8a5a35", { metalness: 0.3 }), tv, [0.42, y, 0.46], [Math.PI / 2, 0, 0]);
  for (const s of [-1, 1]) {
    for (const z of [-0.22, 0.22]) mesh(new THREE.CylinderGeometry(0.05, 0.03, 0.52, 16), wood, tv, [s * 0.48, 0.25, z], [z * 0.5, 0, s * 0.16]);
    mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.75, 10), mat("#d9dadb", { metalness: 1, roughness: 0.25 }), tv, [s * 0.22, 1.82, -0.1], [0, 0, -s * 0.55]); mesh(ball(0.038, 14, 10), mat("#c4392d"), tv, [s * 0.415, 2.14, -0.1]);
  }
  const glow = new THREE.PointLight("#9fe3f2", 5, 5, 1.6); glow.position.set(-0.14, 1.05, 1.0); tv.add(glow);

  let snack = -1; const mouth = V(...at(0.02, -0.08, 0.97, 0.05)), from = V(-0.62, 0.82, 0.86);
  return {
    root,
    act() { if (snack < 0) snack = 0; },
    update(t, dt) {
      const breathe = Math.sin(t * 1.7); potato.scale.set(1 + breathe * 0.008, 1 + breathe * 0.012, 1 + breathe * 0.008); potato.rotation.z = Math.sin(t * 0.8) * 0.012;
      const blink = t % 4.6 < 0.24 ? Math.sin(((t % 4.6) / 0.24) * Math.PI) : 0;
      let lid = 0.5;
      if (snack >= 0) {                                              // tung ba hạt bỏng vào miệng
        snack += dt; const k = (snack % 0.75) / 0.6; flyer.visible = k < 1 && snack < 2.25; lid = 0.12;
        flyer.position.lerpVectors(from, mouth, clamp(k)); flyer.position.y += Math.sin(clamp(k) * Math.PI) * 0.3; flyer.position.z += Math.sin(clamp(k) * Math.PI) * 0.45; flyer.rotation.x = snack * 9;
        remote.rotation.x = 0.35 + Math.sin(snack * 12) * 0.12; if (snack > 2.6) { snack = -1; flyer.visible = false; remote.rotation.x = 0.35; }
      }
      for (const e of eyes) e.set(Math.max(lid, blink));
      const f = 0.75 + 0.25 * Math.sin(t * 7.3) * Math.sin(t * 3.1); glow.intensity = 5 * f; screen.material.emissive.setHSL(0.5 + 0.1 * Math.sin(t * 0.9), 0.6, 0.72); screen.material.emissiveIntensity = 0.7 + 0.5 * f;
    },
  };
}

// ============================================================ a piece of cake
export function pieceOfCake() {
  const root = new THREE.Group(), N = 8, STEP = TAU / N, R = 1.55;
  const crumb = canvasTex(256, 256, grain(8, 256, 900, 2.6, 60), { color: false, rx: 1.6, ry: 1.6 });
  const sponge = mat("#e9b765", { roughness: 0.95, bumpMap: crumb, bumpScale: 3 }), cream = mat("#fff6e6", { roughness: 0.45, sheen: 0.3 }), jam = mat("#b3202c", { roughness: 0.2, clearcoat: 0.8 });
  const icing = mat("#f09ab0", { roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.25 }), china = mat("#fffaf0", { roughness: 0.18, clearcoat: 1 }), gold = mat("#d8a441", { metalness: 0.9, roughness: 0.28 });
  const sector = (rad, h, bevel) => {
    const s = new THREE.Shape(), a = STEP / 2 - 0.004, ro = rad - bevel, ri = bevel / Math.sin(STEP / 2); s.moveTo(ri, 0); s.lineTo(ri + 0.001, 0); s.absarc(0, 0, ro, -a + bevel / ro, a - bevel / ro, false); s.lineTo(ri, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: h - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 20 }); g.rotateX(-Math.PI / 2); g.translate(0, bevel, 0); return g;
  };
  const G = { sponge: sector(R, 0.36, 0.02), cream: sector(R + 0.02, 0.11, 0.035), jam: sector(R + 0.005, 0.05, 0.015), top: sector(R + 0.05, 0.13, 0.05) };
  const rosette = (() => { const g = new THREE.ConeGeometry(0.2, 0.26, 90, 26); g.translate(0, 0.13, 0); return displace(g, (v) => { const a = Math.atan2(v.z, v.x), q = Math.hypot(v.x, v.z), k = 1 + 0.17 * Math.cos(6 * (a + v.y * 7)), b = Math.sin(clamp(v.y / 0.26) * 2.6 + 0.5); const n = q * k * (0.75 + 0.4 * b); v.x = Math.cos(a) * n; v.z = Math.sin(a) * n; }); })();
  const berryGeo = displace(ball(0.19, 36, 28), (v) => { const y = v.y / 0.19; const k = y > 0 ? 1 : 1 - 0.32 * y * y; v.x *= k; v.z *= k; v.y *= y > 0 ? 0.8 : 1.3; });
  const berryMat = mat("#d3202b", { roughness: 0.22, clearcoat: 0.9 }), seedMat = mat("#f5d169"), leaf = mat("#4a8f3c", { roughness: 0.6 });
  const berry = (parent, pos, rot) => {
    const g = group(parent, pos, rot); mesh(berryGeo, berryMat, g);
    const seeds = new THREE.InstancedMesh(ball(0.011, 8, 6), seedMat, 44), m = new THREE.Matrix4();
    for (let i = 0; i < 44; i++) { const y = 0.75 - (i / 44) * 1.55, a = i * 2.4, q = Math.sqrt(1 - y * y), k = y > 0 ? 1 : 1 - 0.32 * y * y; m.makeTranslation(Math.cos(a) * q * 0.19 * k, y * 0.19 * (y > 0 ? 0.8 : 1.3), Math.sin(a) * q * 0.19 * k); seeds.setMatrixAt(i, m); }
    g.add(seeds);
    for (let i = 0; i < 6; i++) { const l = group(g, [0, 0.145, 0], [0, (i / 6) * TAU, 0]); mesh(ball(1, 14, 10), leaf, l, [0.075, 0.008, 0], [0, 0, -0.22], [0.085, 0.012, 0.034]); }
    mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.09, 8), leaf, g, [0, 0.19, 0], [0.2, 0, 0.15]); return g;
  };
  const slice = (i) => {
    const g = new THREE.Group(), r = rng(40 + i); let y = 0;
    for (let k = 0; k < 3; k++) { mesh(G.sponge, sponge, g, [0, y, 0]); y += 0.36; if (k < 2) { mesh(G.jam, jam, g, [0, y - 0.005, 0]); mesh(G.cream, cream, g, [0, y + 0.035, 0]); y += 0.135; } }
    mesh(G.top, icing, g, [0, y - 0.01, 0]);
    for (let k = 0; k < 4; k++) {                                    // kem chảy ở thành ngoài
      const a = -STEP / 2 + ((k + 0.5) / 4) * STEP, len = 0.12 + r() * 0.42, w = 0.062 + r() * 0.022, p = group(g, [Math.cos(a) * (R + 0.02), y + 0.05, Math.sin(a) * (R + 0.02)], [0, -a, 0]);
      mesh(new THREE.CapsuleGeometry(w, len, 10, 20), icing, p, [0, -len / 2, 0], null, [0.62, 1, 1]); mesh(ball(w * 1.18, 18, 14), icing, p, [0.004, -len, 0], null, [0.62, 1.05, 1]);
    }
    const s = group(g, [R * 0.76, y + 0.1, 0]); mesh(rosette, cream, s); berry(s, [0, 0.31, 0], [0.12, r() * 6, Math.PI - 0.12 + (r() - 0.5) * 0.2]).rotation.z = 0.12;
    const cols = ["#ffffff", "#d8a441", "#3f8f7a", "#d3202b"];
    for (let k = 0; k < 9; k++) { const q = 0.3 + r() * 0.62, a = (r() - 0.5) * STEP * 0.72; mesh(new THREE.CapsuleGeometry(0.012, 0.05, 4, 8), mat(cols[k % 4]), g, [Math.cos(a) * q, y + 0.125, Math.sin(a) * q], [Math.PI / 2, 0, r() * 6]); }
    return g;
  };
  // chân đế và bánh
  const stand = group(root, [-0.45, 0, -0.45]);
  mesh(lathe([[0.001, 0], [0.78, 0], [0.82, 0.05], [0.6, 0.12], [0.2, 0.28], [0.15, 0.5], [0.22, 0.68], [0.5, 0.76]], 80), china, stand);
  mesh(latheHard([[0.001, 0.74], [1.8, 0.76], [1.93, 0.84], [1.95, 0.9], [1.9, 0.9], [1.78, 0.84], [0.001, 0.83]], 96), china, stand);
  mesh(new THREE.TorusGeometry(1.93, 0.022, 12, 120), gold, stand, [0, 0.9, 0], [Math.PI / 2, 0, 0]); mesh(new THREE.TorusGeometry(0.81, 0.018, 12, 90), gold, stand, [0, 0.045, 0], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU; mesh(ball(0.045, 14, 10), china, stand, [Math.cos(a) * 1.95, 0.83, Math.sin(a) * 1.95]); }
  const OPEN = -0.75, home = group(stand, [0, 0.84, 0]);
  for (let i = 1; i < N; i++) home.add(Object.assign(slice(i), {})); home.children.forEach((s, i) => { s.rotation.y = OPEN + (i + 1) * STEP; });
  // đĩa, nĩa và miếng bánh
  const plate = group(root, [1.75, 0, 1.45]);
  mesh(latheHard([[0.001, 0.02], [0.55, 0.0], [0.6, 0.03], [1.0, 0.13], [1.04, 0.16], [1.0, 0.17], [0.62, 0.07], [0.001, 0.06]], 90), china, plate); mesh(new THREE.TorusGeometry(1.02, 0.018, 12, 100), gold, plate, [0, 0.163, 0], [Math.PI / 2, 0, 0]);
  const fork = group(root, [2.95, 0.05, 1.0], [0, 0.42, 0]), steel = mat("#dfe2e4", { metalness: 1, roughness: 0.2 });
  mesh(tube([[0, 0, 0.95], [0, 0.03, 0.4], [0, 0.05, -0.1], [0, 0.02, -0.38]], 0.032), steel, fork, null, null, [1.25, 1, 1]); mesh(ball(0.055), steel, fork, [0, 0, 0.95], null, [1.2, 0.6, 1.8]); mesh(rbox(0.25, 0.035, 0.24, 0.016), steel, fork, [0, 0.02, -0.46]);
  for (let i = 0; i < 4; i++) mesh(tube([[-0.105 + i * 0.07, 0.02, -0.55], [-0.105 + i * 0.07, 0.035, -0.78], [-0.105 + i * 0.07, 0.075, -0.96]], 0.015, 14), steel, fork);
  const piece = slice(0); root.add(piece);
  const A = { p: V(-0.45, 0.84, -0.45), r: OPEN }, B = { p: V(2.12, 0.065, 0.72), r: -2.05 };
  let k = 1, dir = 0, hold = 0;
  const place = (e) => { piece.position.lerpVectors(A.p, B.p, e); piece.position.y += Math.sin(e * Math.PI) * 1.15; piece.rotation.y = lerp(A.r, B.r, e); piece.rotation.z = Math.sin(e * Math.PI) * 0.12; };
  place(1);
  return {
    root, act() { if (!dir) dir = -1; },
    update(t, dt) {
      if (dir === -1) { k -= dt / 1.1; if (k <= 0) { k = 0; dir = 2; hold = 0.7; } } else if (dir === 2) { hold -= dt; if (hold <= 0) dir = 1; } else if (dir === 1) { k += dt / 1.1; if (k >= 1) { k = 1; dir = 0; } }
      place(ease(k));
    },
  };
}

// ============================================================ hit the nail on the head
export function hitTheNail() {
  const root = new THREE.Group();
  // gốc cây
  const wob = (a) => 1 + 0.035 * Math.sin(a * 3 + 1) + 0.025 * Math.sin(a * 7) + 0.018 * Math.sin(a * 13 + 2), RT = 1.62, HT = 1.05;
  const bark = new THREE.CylinderGeometry(RT, RT * 1.1, HT, 260, 40, true);
  displace(bark, (v) => { const a = Math.atan2(v.z, v.x), y = v.y / HT + 0.5, foot = 1 + 0.34 * Math.pow(1 - y, 3) * (0.55 + 0.45 * Math.cos(a * 5 + 0.6)); const ridge = 0.045 * Math.abs(Math.sin(a * 21 + Math.sin(y * 7 + a * 3) * 1.1)) * clamp((1 - y) * 14); const q = Math.hypot(v.x, v.z) * wob(a) * foot + ridge; v.x = Math.cos(a) * q; v.z = Math.sin(a) * q; });
  mesh(bark, mat("#6d472c", { roughness: 0.95, bumpMap: canvasTex(256, 256, grain(2, 256, 700, 4, 40), { color: false, rx: 10, ry: 2 }), bumpScale: 4 }), root, [0, HT / 2, 0]);
  const rings = canvasTex(1024, 1024, (g, w) => {
    const c0 = w / 2, r = rng(9); g.fillStyle = "#e2b679"; g.fillRect(0, 0, w, w);
    for (let i = 30; i > 0; i--) { const q = (i / 30) * c0 * 0.97; g.beginPath(); for (let k = 0; k <= 160; k++) { const a = (k / 160) * TAU, d = q * (wob(-a) + 0.012 * Math.sin(a * 9 + i)); g.lineTo(c0 + Math.cos(a) * d * 0.96, c0 + Math.sin(a) * d * 0.96); } g.closePath(); g.fillStyle = i === 30 ? "#7a5030" : i % 2 ? "#e2b679" : "#d9a868"; g.fill(); g.strokeStyle = "#8f5a2c"; g.globalAlpha = 0.45 + r() * 0.5; g.lineWidth = 1 + r() * 2.5; g.stroke(); g.globalAlpha = 1; }
    g.strokeStyle = "#7b4d27"; for (const [a, l] of [[0.5, 0.8], [2.6, 0.55], [4.4, 0.7]]) { g.lineWidth = 5; g.beginPath(); g.moveTo(c0, c0); for (let k = 1; k < 8; k++) g.lineTo(c0 + Math.cos(a + (r() - 0.5) * 0.1) * c0 * l * (k / 8), c0 + Math.sin(a + (r() - 0.5) * 0.1) * c0 * l * (k / 8)); g.stroke(); }
  });
  const top = displace(new THREE.CircleGeometry(RT, 260).rotateX(-Math.PI / 2), (v) => { const a = Math.atan2(v.z, v.x), q = Math.hypot(v.x, v.z) * wob(a); v.x = Math.cos(a) * q; v.z = Math.sin(a) * q; });
  mesh(top, mat("#ffffff", { map: rings, roughness: 0.8 }), root, [0, HT, 0]);
  const moss = mat("#6f9a45", { roughness: 1 }), rr = rng(21);
  for (let i = 0; i < 46; i++) { const a = 2.2 + rr() * 1.5, y = rr() * 0.5; mesh(ball(1, 12, 8), moss, root, [Math.cos(a) * (RT * 1.13 - y * 0.2), y, Math.sin(a) * (RT * 1.13 - y * 0.2)], null, [0.09 + rr() * 0.09, 0.05 + rr() * 0.05, 0.09 + rr() * 0.09]); }
  for (const [x, z, s] of [[1.95, 0.75, 1], [2.2, 0.35, 0.66]]) {     // hai cây nấm
    const g = group(root, [x, 0, z]); g.scale.setScalar(s); mesh(lathe([[0.001, 0], [0.12, 0], [0.1, 0.15], [0.08, 0.32]], 28), mat("#fbefd6"), g);
    mesh(new THREE.SphereGeometry(0.25, 40, 20, 0, TAU, 0, Math.PI / 2), mat("#cf3329", { roughness: 0.3, clearcoat: 0.6 }), g, [0, 0.28, 0], null, [1, 0.85, 1]); mesh(new THREE.CircleGeometry(0.25, 40), mat("#f3e2bf", { side: THREE.DoubleSide }), g, [0, 0.28, 0], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 8; i++) { const a = i * 2.4, q = 0.25 + i * 0.14; mesh(ball(1, 12, 8), mat("#fff8ea"), g, [Math.sin(q) * Math.cos(a) * 0.25, 0.28 + Math.cos(q) * 0.213, Math.sin(q) * Math.sin(a) * 0.25], null, 0.034 - i * 0.0015); }
  }
  // đinh
  const steel = mat("#c9ced2", { metalness: 1, roughness: 0.3 }), nailGeo = latheHard([[0.001, -1.25], [0.065, -1.02], [0.065, -0.07], [0.09, -0.06], [0.25, -0.05], [0.27, -0.02], [0.27, 0.02], [0.245, 0.05], [0.001, 0.055]], 48);
  const nail = (x, z, h, tilt = 0) => mesh(nailGeo, steel, root, [x, HT + h, z], [0, 0, tilt]);
  nail(-0.85, -0.55, 0.045); nail(0.75, 0.95, 0.045, 0.02); const bent = nail(-0.72, 0.72, 0.42, 0.55); bent.position.x -= 0.1;
  const UP = 0.86, hero = nail(0, 0, UP);
  // búa: chốt xoay ở đuôi cán, cán dọc trục -X, mặt đập hướng xuống
  const pivot = group(root, [3.0, 0, 0]), LEN = 3.0;
  const handle = displace(new THREE.CylinderGeometry(0.105, 0.135, 2.95, 40, 60).rotateZ(Math.PI / 2), (v) => { const u = (v.x + 1.475) / 2.95, k = 1 - 0.12 * Math.exp(-(((u - 0.45) / 0.2) ** 2)) - 0.3 * ease((u - 0.68) / 0.06); v.y *= k * 1.22; v.z *= k * 0.92; });
  mesh(handle, mat("#ffffff", { map: woodTex("#c98a4b", "#7c4a1f", 14, 1, 1), roughness: 0.4, clearcoat: 0.5 }), pivot, [-1.5, 0, 0]);
  const grip = displace(new THREE.CylinderGeometry(0.15, 0.165, 1.0, 40, 50).rotateZ(Math.PI / 2), (v) => { const k = 1 + 0.05 * Math.sin(v.x * 48); v.y *= k * 1.15; v.z *= k * 0.95; });
  mesh(grip, mat("#b5332a", { roughness: 0.7 }), pivot, [-0.45, 0, 0]); mesh(ball(0.17), mat("#b5332a", { roughness: 0.7 }), pivot, [0.05, 0, 0], null, [0.55, 1.15, 0.95]);
  const iron = mat("#8e979d", { metalness: 1, roughness: 0.34 }), bright = mat("#e6eaec", { metalness: 1, roughness: 0.14 }), head = group(pivot, [-LEN, 0, 0]);
  mesh(rbox(0.46, 0.5, 0.42, 0.08), iron, head); mesh(rbox(0.3, 0.07, 0.24, 0.03), mat("#e6c08a"), head, [-0.2, 0, 0]);
  mesh(lathe([[0.2, 0], [0.17, -0.1], [0.17, -0.2], [0.25, -0.3], [0.27, -0.38]], 48), iron, head, [0, -0.2, 0]); mesh(latheHard([[0.27, -0.38], [0.285, -0.4], [0.285, -0.52], [0.26, -0.55], [0.001, -0.56]], 56), bright, head, [0, -0.2, 0]);
  const claw = new THREE.Shape(); claw.moveTo(-0.2, 0); claw.bezierCurveTo(-0.24, 0.42, -0.06, 0.78, 0.62, 0.92); claw.bezierCurveTo(0.24, 0.66, 0.2, 0.38, 0.2, 0); claw.closePath();
  const clawGeo = new THREE.ExtrudeGeometry(claw, { depth: 0.12, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 3, curveSegments: 24 });
  for (const s of [-1, 1]) mesh(displace(clawGeo.clone().translate(0, 0, s > 0 ? 0.035 : -0.155), (v) => { v.z += s * 0.1 * clamp(v.y / 0.9) ** 2; v.z *= 1 - 0.25 * clamp(v.x / 0.62); }), iron, head, [0, 0.2, 0]);
  const FACE = 0.76;                                                 // từ tâm cán tới mặt đập
  // tia sao khi trúng
  const starShape = new THREE.Shape(); for (let i = 0; i < 10; i++) { const q = i % 2 ? 0.055 : 0.13, a = (i / 10) * TAU + Math.PI / 2; starShape[i ? "lineTo" : "moveTo"](Math.cos(a) * q, Math.sin(a) * q); }
  const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.03, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }), stars = Array.from({ length: 9 }, (_, i) => { const m = mesh(starGeo, mat(i % 3 ? "#f2b632" : "#fff3cf", { roughness: 0.3, emissive: "#a86a00", emissiveIntensity: 0.35 }), root); m.visible = false; return m; });
  const REST = -0.4; let h = UP, target = UP, swing = -1, burst = 9, hits = 0;
  const pose = (a) => { pivot.position.set(LEN, HT + h + 0.055 + FACE, 0); pivot.rotation.z = a; };
  pose(REST);
  return {
    root, act() { if (swing < 0) { swing = 0; if (hits >= 3) { hits = 0; } } },
    update(t, dt) {
      let a = REST + Math.sin(t * 1.4) * 0.025;
      if (swing >= 0) {
        const before = swing; swing += dt;
        if (swing < 0.35) a = lerp(REST, REST - 0.3, ease(swing / 0.35)); else if (swing < 0.5) a = lerp(REST - 0.3, 0, ((swing - 0.35) / 0.15) ** 2); else a = lerp(0, REST, ease((swing - 0.56) / 0.5));
        if (before < 0.5 && swing >= 0.5) { hits++; target = UP - hits * 0.268; burst = 0; }
        if (swing > 1.15) { swing = hits < 3 ? 0.05 : -1; if (hits >= 3) burst = 8; }
      } else if (hits >= 3) { burst += dt; if (burst > 10) { hits = 0; target = UP; } }
      h += (target - h) * clamp(dt * (target < h ? 34 : 3)); hero.position.y = HT + h; pose(a);
      const k = burst / 0.7; stars.forEach((s, i) => { s.visible = k > 0.01 && k < 1; if (!s.visible) return; const an = (i / 9) * TAU, q = 0.35 + 1.0 * Math.sqrt(k); s.position.set(Math.cos(an) * q, HT + h + 0.12 + 0.85 * Math.sin(k * 2.6) * (0.6 + (i % 3) * 0.25), Math.sin(an) * q); s.rotation.set(0, -an + Math.PI / 2, k * 5); s.scale.setScalar(1.25 * (1 - k * k)); });
      if (hits < 3 || swing >= 0) burst += dt;
    },
  };
}

// ============================================================ don't cry over spilled milk
export function spilledMilk() {
  const root = new THREE.Group();
  const gingham = canvasTex(256, 256, (g, w) => { g.fillStyle = "#fff8e8"; g.fillRect(0, 0, w, w); g.fillStyle = "rgba(31,107,82,.55)"; g.fillRect(0, 0, w / 2, w); g.fillRect(0, 0, w, w / 2); }, { rx: 9, ry: 9 });
  // khăn trải bàn tròn, mép lượn sóng
  const cloth = new THREE.CircleGeometry(3.25, 200).rotateX(-Math.PI / 2), clothMat = mat("#ffffff", { map: gingham, roughness: 1, side: THREE.DoubleSide }); clothMat.bumpMap = canvasTex(64, 64, weave, { color: false, rx: 60, ry: 60 }); clothMat.bumpScale = 0.5;
  mesh(cloth, clothMat, root, [0, 0.03, 0]).castShadow = false;
  const hem = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 72 }, (_, i) => { const a = (i / 72) * TAU; return V(Math.cos(a) * 3.25, 0.03, Math.sin(a) * 3.25); }), true), 300, 0.035, 10, true); mesh(hem, fabric("#1f6b52", 1), root);
  const milk = mat("#fffef8", { roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.08 });
  // chai nằm nghiêng
  const outline = [[0.001, 0], [0.42, 0.0], [0.5, 0.07], [0.52, 0.2], [0.52, 1.05], [0.5, 1.25], [0.34, 1.55], [0.23, 1.75], [0.22, 1.95]], bottle = group(root, [-1.95, 0.57, -0.75], [0, -0.42, -Math.PI / 2 - 0.02]);
  const glassMat = new THREE.MeshPhysicalMaterial({ color: "#eefaf6", roughness: 0.03, transparent: true, opacity: 0.26, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false });
  const gl = mesh(lathe(outline, 80), glassMat, bottle); gl.castShadow = false; gl.renderOrder = 2; mesh(new THREE.TorusGeometry(0.225, 0.04, 14, 60), mat("#e3f3ee", { roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.75 }), bottle, [0, 1.95, 0], [Math.PI / 2, 0, 0]);
  const label = mesh(new THREE.CylinderGeometry(0.531, 0.531, 0.5, 60, 1, true, 0, TAU), mat("#ffffff", { side: THREE.DoubleSide, roughness: 0.6, map: canvasTex(1024, 160, (g, w, h) => { g.fillStyle = "#1f6b52"; g.fillRect(0, 0, w, h); g.fillStyle = "#fff8e8"; g.fillRect(0, 10, w, 5); g.fillRect(0, h - 15, w, 5); g.font = "700 92px Georgia, serif"; g.textAlign = "center"; g.textBaseline = "middle"; for (const x of [0.17, 0.5, 0.83]) g.fillText("Milk", w * x, h / 2 + 4); }) }), bottle, [0, 0.62, 0]); label.renderOrder = 3;
  // sữa còn trong chai: mọi điểm cao hơn mức sữa được ép phẳng xuống mặt sữa (trục -X của chai là hướng lên)
  const inner = displace(lathe(outline.map(([x, y]) => [Math.max(0.001, x - 0.03), y * 0.985 + 0.015]), 80), (v) => { const lv = -0.02 - 0.13 * clamp((v.y - 1.2) / 0.7); if (v.x < lv) v.x = lv; });
  mesh(inner, milk, bottle).renderOrder = 1;
  // vũng sữa
  const edge = (a) => 1 + 0.1 * Math.sin(a * 2 + 0.6) + 0.1 * Math.sin(a * 3 + 2.1) + 0.07 * Math.sin(a * 5 + 0.4) + 0.035 * Math.sin(a * 9), pg = new THREE.BufferGeometry(), P = [], I = [], NA = 160, NR = 26;
  for (let j = 0; j <= NR; j++) for (let i = 0; i <= NA; i++) { const q = Math.sin(((j / NR) * Math.PI) / 2), a = (i / NA) * TAU, e = edge(a) * q; P.push(Math.cos(a) * e * 1.5, 0.085 * Math.pow(Math.max(0, 1 - q ** 10), 0.5), Math.sin(a) * e * 0.98); }
  for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + NA + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  pg.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); pg.setIndex(I); pg.computeVertexNormals();
  const puddle = group(root, [0.85, 0.035, 0.28]); mesh(pg, milk, puddle).castShadow = false;
  const stream = mesh(tube([[-0.13, 0.42, -0.13], [0.0, 0.4, -0.08], [0.12, 0.26, -0.03], [0.16, 0.04, 0]], 0.15, 40), milk, root, [0, 0, 0]);
  const r = rng(77); for (let i = 0; i < 15; i++) { const a = r() * TAU, q = 1.14 + r() * 0.22, s = 0.04 + r() * 0.075; if (Math.hypot(0.85 + Math.cos(a) * edge(a) * 1.5 * q, 0.28 + Math.sin(a) * edge(a) * 0.98 * q) > 2.95) continue; mesh(ball(1, 18, 12), milk, root, [0.85 + Math.cos(a) * edge(a) * 1.5 * q, 0.04, 0.28 + Math.sin(a) * edge(a) * 0.98 * q], null, [s * 1.2, s * 0.5, s]).castShadow = false; }
  // bánh quy mếu máo
  const cookie = group(root, [0.95, 0.03, -1.45]), CY = 1.18;
  const dough = mat("#d39a55", { roughness: 0.92, bumpMap: canvasTex(256, 256, grain(31, 256, 500, 4, 60), { color: false, rx: 2, ry: 2 }), bumpScale: 3.5 }), choc = mat("#4a2716", { roughness: 0.35, clearcoat: 0.3 });
  const face = group(cookie, [0, CY, 0]);
  mesh(displace(ball(1, 110, 80), (v) => { const a = Math.atan2(v.y, v.x), q = Math.hypot(v.x, v.y), e = 0.86 * (1 + 0.02 * Math.sin(a * 5 + 1) + 0.014 * Math.sin(a * 11)), f = Math.sign(v.z) * Math.pow(Math.abs(v.z), 0.45); const b = 0.014 * Math.sin(v.x * 11 + 1) * Math.sin(v.y * 9) * Math.abs(f); const k = Math.pow(q, 0.8) / Math.max(q, 1e-5); v.set(v.x * k * e, v.y * k * e, f * 0.2 + b); }), dough, face);
  for (const [x, y, s, z] of [[-0.5, 0.5, 0.1, 1], [0.12, 0.66, 0.085, 1], [0.6, 0.4, 0.095, 1], [-0.68, -0.05, 0.085, 1], [0.66, -0.2, 0.1, 1], [-0.42, -0.58, 0.095, 1], [0.2, -0.64, 0.08, 1], [-0.12, 0.52, 0.06, 1], [-0.5, 0.35, 0.1, -1], [0.1, 0.45, 0.11, -1], [0.5, 0.1, 0.09, -1], [-0.1, -0.1, 0.11, -1], [-0.45, -0.35, 0.08, -1], [0.35, -0.45, 0.1, -1]]) mesh(displace(ball(s, 16, 12), (v) => { v.x += 0.12 * Math.sin(v.y * 40) * s; }), choc, face, [x, y, z * 0.18], [0, 0, x * 9], [1, 0.85, 0.7]);
  const eyes = [-1, 1].map((s) => eye(face, [s * 0.25, 0.14, 0.19], 0.165, mat("#bf8440", { roughness: 0.8 }), [0, 0.42]));
  const browMat = mat("#6b3d1c"), brows = [-1, 1].map((s) => { const g = group(face, [s * 0.26, 0.41, 0.25]); mesh(new THREE.CapsuleGeometry(0.026, 0.17, 6, 14), browMat, g, null, [0, 0, Math.PI / 2]); return g; });
  const sad = limb(face, browMat, [[-0.15, -0.3, 0.225], [-0.08, -0.235, 0.235], [0, -0.215, 0.24], [0.08, -0.235, 0.235], [0.15, -0.3, 0.225]], 0.024), glad = limb(face, browMat, [[-0.19, -0.2, 0.225], [-0.1, -0.29, 0.235], [0, -0.32, 0.24], [0.1, -0.29, 0.235], [0.19, -0.2, 0.225]], 0.026);
  for (const s of [-1, 1]) mesh(ball(0.1, 18, 12), mat("#e67f62", { transparent: true, opacity: 0.6, roughness: 0.9 }), face, [s * 0.47, -0.1, 0.19], null, [1, 0.7, 0.2]).castShadow = false;
  const tearGeo = displace(ball(0.055, 20, 16), (v) => { if (v.y > 0) { const k = v.y / 0.055; v.x *= 1 - k * 0.75; v.z *= 1 - k * 0.75; v.y *= 1.75; } }), tearMat = mat("#8fd6f2", { roughness: 0.04, clearcoat: 1, transparent: true, opacity: 0.88 });
  const tears = Array.from({ length: 4 }, (_, i) => mesh(tearGeo, tearMat, face, [(i % 2 ? 1 : -1) * 0.31, 0, 0.27]));
  for (const s of [-1, 1]) { limb(cookie, dough, [[s * 0.27, CY - 0.75, 0], [s * 0.29, 0.28, 0.02], [s * 0.29, 0.12, 0.03]], 0.075); mesh(ball(1), mat("#b5332a", { roughness: 0.4, clearcoat: 0.5 }), cookie, [s * 0.31, 0.1, 0.1], null, [0.14, 0.1, 0.22]); }
  const arms = [-1, 1].map((s) => { const g = group(cookie, [s * 0.8, CY - 0.12, 0.02]); limb(g, dough, [[0, 0, 0], [s * 0.2, -0.16, 0.08], [s * 0.2, -0.4, 0.17]], 0.066); mesh(ball(0.1), dough, g, [s * 0.2, -0.43, 0.18]); return g; });
  let happy = 0, mood = 0;
  return {
    root, act() { happy = happy > 0 ? 0 : 5; },
    update(t, dt) {
      happy = Math.max(0, happy - dt); mood += ((happy > 0 ? 1 : 0) - mood) * clamp(dt * 7);
      sad.visible = mood < 0.5; glad.visible = !sad.visible;
      const hop = mood * Math.abs(Math.sin(t * 6)) * 0.22; cookie.position.y = 0.03 + hop; face.rotation.z = lerp(Math.sin(t * 2.2) * 0.035, Math.sin(t * 6) * 0.09, mood); face.position.y = CY + (1 - mood) * Math.sin(t * 9) * 0.006;
      brows.forEach((b, i) => { b.rotation.z = (i ? -1 : 1) * lerp(0.48, -0.16, mood); b.position.y = lerp(0.4, 0.45, mood); });
      const blink = t % 3.8 < 0.2 ? Math.sin(((t % 3.8) / 0.2) * Math.PI) : 0; for (const e of eyes) { e.set(Math.max(lerp(0.08, 0, mood), blink)); e.iris.rotation.x = lerp(0.3, 0, mood); }
      arms.forEach((a, i) => { const s = i ? 1 : -1; a.rotation.z = s * lerp(0.05, 2.1 + Math.sin(t * 12) * 0.2, mood); });
      tears.forEach((m, i) => { const k = (t * 0.55 + i * 0.25) % 1; m.visible = mood < 0.4; m.position.y = 0.03 - k * k * 0.95; m.position.z = 0.33 + Math.sin(k * 3) * 0.05; m.position.x = (i % 2 ? 1 : -1) * (0.29 + k * 0.06); m.scale.setScalar(clamp(k * 6) * clamp((1 - k) * 8)); });
      const w = 1 + 0.008 * Math.sin(t * 1.6); puddle.scale.set(w, 1, 2 - w); stream.scale.z = 1 + 0.04 * Math.sin(t * 5);
    },
  };
}
