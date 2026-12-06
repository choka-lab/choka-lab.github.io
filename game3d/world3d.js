// 堤防つりシミュレーター 3D：見た目だけを受け持つ。遊び方・判定は index.html の G（状態）をそのまま使う。
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.min.js";

const glc = document.getElementById("gl");
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: glc, antialias: true }); }
catch (e) { const n = document.getElementById("nogl"); if (n) n.style.display = "flex"; throw e; }
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));

const scene = new THREE.Scene();
const camM = new THREE.PerspectiveCamera(55, 1, 0.05, 1600);   // 大きい画面
const camI = new THREE.PerspectiveCamera(60, 4 / 3, 0.05, 1600); // 小窓
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const C = h => new THREE.Color(h);
const UP = V3(0, 1, 0);
function M(c, o) { return new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.85, metalness: 0 }, o || {})); }
function add(geo, mat, x, y, z, parent) { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); (parent || scene).add(m); return m; }
function ctex(w, h, fn) { const c = document.createElement("canvas"); c.width = w; c.height = h; fn(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const sm = (k, dt) => 1 - Math.exp(-k * dt);

/* ---------- 空 ---------- */
const celest = new THREE.Group(); scene.add(celest);
const skyGeo = new THREE.SphereGeometry(900, 32, 20);
const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
sky.renderOrder = -10; scene.add(sky);
const glowTex = ctex(128, 128, (c, w, h) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.2, "rgba(255,255,255,.95)"); g.addColorStop(0.32, "rgba(255,255,255,.35)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, w, h); });
const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, fog: false, depthWrite: false, transparent: true })); celest.add(sun);
const moonTex = ctex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 20, 64, 64, 64); g.addColorStop(0, "rgba(220,230,255,.35)"); g.addColorStop(1, "rgba(220,230,255,0)"); c.fillStyle = g; c.fillRect(0, 0, 128, 128); c.fillStyle = "#f3f1dc"; c.beginPath(); c.arc(64, 64, 22, 0, 7); c.fill(); c.fillStyle = "rgba(170,170,150,.4)"; for (const [a, b, r] of [[-7, -5, 6], [6, 3, 4], [-1, 9, 3]]) { c.beginPath(); c.arc(64 + a, 64 + b, r, 0, 7); c.fill(); } });
const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, fog: false, depthWrite: false, transparent: true })); celest.add(moon);
const starGeo = new THREE.BufferGeometry(); { const a = []; for (let i = 0; i < 500; i++) { const az = Math.random() * Math.PI * 2, el = 0.05 + Math.random() * 1.4; a.push(Math.cos(el) * Math.sin(az) * 850, Math.sin(el) * 850, -Math.cos(el) * Math.cos(az) * 850); } starGeo.setAttribute("position", new THREE.Float32BufferAttribute(a, 3)); }
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xfffff0, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0.9, fog: false, depthWrite: false })); celest.add(stars);
const cloudTex = ctex(256, 96, (c) => { c.fillStyle = "#fff"; for (const [x, y, rx, ry] of [[128, 60, 110, 26], [80, 48, 50, 28], [150, 40, 60, 34], [190, 56, 45, 22]]) { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill(); } });
const clouds = new THREE.Group(); celest.add(clouds);
for (let i = 0; i < 10; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, fog: false, depthWrite: false, transparent: true })); const az = (Math.random() - 0.5) * 2.6, el = 0.06 + Math.random() * 0.3, r = 620; s.position.set(Math.sin(az) * r * Math.cos(el), Math.sin(el) * r, -Math.cos(az) * r * Math.cos(el)); const k = 120 + Math.random() * 120; s.scale.set(k, k * 0.36, 1); clouds.add(s); }
function dirFrom(sx, sy) { const az = (sx - 0.5) * 1.7, el = (1 - sy) * 0.6 + 0.03; return V3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); }

/* 遠くの島と赤灯台 */
const islandMat = new THREE.MeshLambertMaterial({ color: 0x3d5a6a });
for (const [x, z, sx, sy, sz] of [[-160, -560, 170, 34, 60], [120, -600, 140, 26, 50], [260, -520, 70, 16, 34]]) { const m = add(new THREE.SphereGeometry(1, 24, 12), islandMat, x, -4, z); m.scale.set(sx, sy, sz); }
const farLights = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([-120, 3, -545, -100, 5, -548, -80, 2, -550, 90, 4, -585, 110, 2, -588, 140, 3, -590], 3)), new THREE.PointsMaterial({ color: 0xffdc8c, size: 3, sizeAttenuation: false, fog: false }));
scene.add(farLights);
const bw = add(new THREE.BoxGeometry(46, 2.4, 5), M("#9aa1a5"), -70, 0.6, -170);
const lh = add(new THREE.CylinderGeometry(1.1, 1.4, 8, 16), M("#f4f4f2"), -88, 5.8, -170);
add(new THREE.CylinderGeometry(1.15, 1.15, 2.2, 16), M("#d8283a"), -88, 8.5, -170);
const lhLamp = add(new THREE.SphereGeometry(0.7, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff4040 }), -88, 10.1, -170);

/* ---------- 光と霧 ---------- */
const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x445566, 1.4); scene.add(hemi);
const sunL = new THREE.DirectionalLight(0xffffff, 2.2); scene.add(sunL); scene.add(sunL.target);
const fogA = new THREE.Fog(0xd9f0ff, 70, 700);
const fogU = new THREE.Fog(0x0f527d, 0.5, 24);

/* ---------- 海面 ---------- */
const uT = { value: 0 };
const waterMat = new THREE.MeshStandardMaterial({ color: 0x2a8bc2, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.68, side: THREE.DoubleSide, depthWrite: false });
waterMat.onBeforeCompile = sh => {
  sh.uniforms.uT = uT;
  sh.vertexShader = "varying vec3 vWP;\n" + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n vWP=(modelMatrix*vec4(transformed,1.0)).xyz;");
  sh.fragmentShader = "uniform float uT; varying vec3 vWP;\n" + sh.fragmentShader.replace("#include <normal_fragment_begin>", `#include <normal_fragment_begin>
  { vec2 p=vWP.xz; float t=uT; vec2 g=vec2(0.0);
    g+=vec2(0.8,0.6)*cos(dot(p,vec2(0.8,0.6))*0.9+t*1.3)*0.045;
    g+=vec2(-0.5,0.85)*cos(dot(p,vec2(-0.5,0.85))*1.7+t*1.9)*0.043;
    g+=vec2(0.2,-1.0)*cos(dot(p,vec2(0.2,-1.0))*3.1+t*2.7)*0.037;
    g+=vec2(-0.9,-0.3)*cos(dot(p,vec2(-0.9,-0.3))*5.3+t*3.6)*0.027;
    g*=clamp(1.0-length(vWP-cameraPosition)/300.0,0.12,1.0);
    vec3 nW=normalize(vec3(-g.x,1.0,-g.y));
    normal=normalize((viewMatrix*vec4(nW,0.0)).xyz)*faceDirection; }`);
};
const water = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800).rotateX(-Math.PI / 2), waterMat); water.renderOrder = 10; scene.add(water);
function waveH(x, z, t) { return 0.05 * Math.sin(0.9 * (0.8 * x + 0.6 * z) + 1.3 * t) + 0.025 * Math.sin(1.7 * (-0.5 * x + 0.85 * z) + 1.9 * t); }
// 上から見たとき、深いほど暗く見せる層
const murks = []; for (const [y, o, r] of [[-5.5, 0.3, 1], [-2.6, 0.22, 2], [-0.9, 0.16, 3]]) { const m = add(new THREE.PlaneGeometry(1800, 1800).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0f527d, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide }), 0, y, 0); m.renderOrder = r; murks.push(m); }
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene(); const envSky = new THREE.Mesh(skyGeo, sky.material); envScene.add(envSky); const envSun = new THREE.Sprite(sun.material); envScene.add(envSun);
let envRT = null;

/* ---------- 堤防 ---------- */
const conTex = ctex(256, 256, (c, w, h) => { c.fillStyle = "#c3c7c8"; c.fillRect(0, 0, w, h); for (let i = 0; i < 3000; i++) { const v = 140 + Math.random() * 90 | 0; c.fillStyle = `rgba(${v},${v},${v},.35)`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); } c.strokeStyle = "rgba(0,0,0,.16)"; c.lineWidth = 3; c.strokeRect(1, 1, w - 2, h - 2); });
conTex.wrapS = conTex.wrapT = THREE.RepeatWrapping; conTex.repeat.set(16, 2.6);
const wallMat = M(0xffffff, { map: conTex, roughness: 0.95 });
add(new THREE.BoxGeometry(80, 14, 12), wallMat, 0, -4.8, 6);
add(new THREE.BoxGeometry(80, 0.3, 0.45), M("#dfe3e4", { roughness: 0.9 }), 0, 2.35, 0.22);
const algTex = ctex(64, 256, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#5c7a4a"); g.addColorStop(0.15, "#2f5a3c"); g.addColorStop(1, "#14261c"); c.fillStyle = g; c.fillRect(0, 0, w, h); for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(255,255,255,${Math.random() * 0.12})`; c.fillRect(Math.random() * w, Math.random() * h, 2, 3); } });
add(new THREE.PlaneGeometry(80, 12.5), new THREE.MeshLambertMaterial({ map: algTex }), 0, -6.25, -0.02).rotation.y = Math.PI;
add(new THREE.PlaneGeometry(80, 12.5), new THREE.MeshLambertMaterial({ map: algTex }), 0, -6.25, -0.02);
// 係船柱・クーラーボックス・常夜灯
add(new THREE.CylinderGeometry(0.16, 0.2, 0.45, 12), M("#2b3036", { roughness: 0.6 }), 3.2, 2.42, 1.0);
add(new THREE.SphereGeometry(0.2, 12, 8), M("#2b3036", { roughness: 0.6 }), 3.2, 2.66, 1.0);
add(new THREE.BoxGeometry(0.55, 0.36, 0.34), M("#f4f6f8", { roughness: 0.5 }), -1.35, 2.38, 1.7);
add(new THREE.BoxGeometry(0.57, 0.1, 0.36), M("#2f7fbf", { roughness: 0.5 }), -1.35, 2.6, 1.7);
const lampG = new THREE.Group(); lampG.position.set(-4.5, 2.2, 1.6); scene.add(lampG);
add(new THREE.CylinderGeometry(0.07, 0.1, 6.2, 10), M("#2a3440", { roughness: 0.6 }), 0, 3.1, 0, lampG);
add(new THREE.BoxGeometry(0.06, 0.06, 1.0), M("#2a3440"), 0, 6.15, -0.45, lampG);
const lampHead = add(new THREE.BoxGeometry(0.3, 0.12, 0.3), new THREE.MeshBasicMaterial({ color: 0xfff1c4 }), 0, 6.05, -0.95, lampG);
const lampGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffe7b0, transparent: true, depthWrite: false, opacity: 0.9 })); lampGlow.scale.set(2.6, 2.6, 1); lampGlow.position.set(0, 5.95, -0.95); lampG.add(lampGlow);
const lampL = new THREE.PointLight(0xffe2a8, 0, 60, 1.6); lampL.position.set(-4.5, 8.0, 0.6); scene.add(lampL);

/* ---------- 海底 ---------- */
const flGeo = new THREE.PlaneGeometry(200, 100, 100, 50).rotateX(-Math.PI / 2).translate(0, 0, -48);
{ const p = flGeo.attributes.position, cl = new Float32Array(p.count * 3); const sand = C("#c9b48a"), rock = C("#55534c"), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), xm = Math.max(0, -z); const n = Math.sin(x * 0.7) * Math.cos(z * 0.9) * 0.15 + Math.sin(x * 2.3 + z * 1.7) * 0.06 + (xm < 12 ? Math.sin(x * 1.1 + z * 2.1) * 0.25 : 0); p.setY(i, -bottomD(xm) + n); c.copy(rock).lerp(sand, THREE.MathUtils.smoothstep(xm, 9, 14)); c.multiplyScalar(0.9 + Math.random() * 0.2); cl.set([c.r, c.g, c.b], i * 3); }
  flGeo.setAttribute("color", new THREE.BufferAttribute(cl, 3)); flGeo.computeVertexNormals(); }
add(flGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), M("#6b6a62", { flatShading: true, roughness: 1 }), 60);
{ const o = new THREE.Object3D(), c = new THREE.Color(); for (let i = 0; i < 60; i++) { const xm = 0.3 + Math.random() * 11.5, s = 0.35 + Math.random() * 1.0; o.position.set((Math.random() - 0.5) * 50, -bottomD(xm) + s * 0.15, -xm); o.scale.set(s, s * 0.65, s * 0.9); o.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3); o.updateMatrix(); rocks.setMatrixAt(i, o.matrix); c.setHSL(0.1, 0.06, 0.3 + Math.random() * 0.15); rocks.setColorAt(i, c); } }
scene.add(rocks);
const weeds = []; for (let i = 0; i < 40; i++) { const h = 0.6 + Math.random() * 1.6, xm = 0.3 + Math.random() * 13; const m = add(new THREE.PlaneGeometry(0.16, h, 1, 4).translate(0, h / 2, 0), new THREE.MeshLambertMaterial({ color: Math.random() < 0.5 ? 0x2e6a3a : 0x5b6d2a, side: THREE.DoubleSide }), (Math.random() - 0.5) * 40, -bottomD(xm), -xm); m.rotation.y = Math.random() * 3; m.userData.p = Math.random() * 6; weeds.push(m); }
const plankton = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(Array.from({ length: 900 * 3 }, (_, i) => i % 3 === 0 ? (Math.random() - 0.5) * 40 : i % 3 === 1 ? -Math.random() * 10 : -Math.random() * 45), 3)), new THREE.PointsMaterial({ color: 0xdff4ff, size: 0.035, transparent: true, opacity: 0.45, depthWrite: false }));
scene.add(plankton);

/* ---------- 釣り人 ---------- */
const ang = new THREE.Group(); ang.position.set(-0.35, 2.2, 1.3); scene.add(ang);
const mNavy = M("#1d2f45"), mRed = M("#e2283c", { roughness: 0.6 }), mYel = M("#ffd650", { roughness: 0.6 }), mSkin = M("#f0c8a0", { roughness: 0.7 }), mBlk = M("#1a1a1a"), mCap = M("#0b2a45", { roughness: 0.7 });
for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(0.075, 0.07, 0.84, 10), mNavy, s * 0.1, 0.42, 0, ang); add(new THREE.BoxGeometry(0.13, 0.08, 0.27), mBlk, s * 0.1, 0.04, -0.04, ang); }
add(new THREE.BoxGeometry(0.34, 0.18, 0.22), mNavy, 0, 0.86, 0, ang);
const torso = add(new THREE.CapsuleGeometry(0.2, 0.26, 4, 12), mRed, 0, 1.16, 0, ang); torso.scale.z = 0.68;
const band = add(new THREE.CylinderGeometry(0.207, 0.207, 0.06, 18, 1, true), mYel, 0, 1.05, 0, ang); band.scale.z = 0.69;
add(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 8), mSkin, 0, 1.47, 0, ang);
add(new THREE.SphereGeometry(0.13, 16, 12), mSkin, 0, 1.58, 0, ang);
add(new THREE.SphereGeometry(0.134, 16, 12), M("#3a2a20"), 0, 1.58, 0.025, ang).scale.set(1, 0.9, 0.9);
add(new THREE.SphereGeometry(0.142, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mCap, 0, 1.62, 0, ang);
add(new THREE.BoxGeometry(0.22, 0.02, 0.15), mCap, 0, 1.63, -0.17, ang);
add(new THREE.BoxGeometry(0.09, 0.03, 0.02), mYel, 0, 1.66, 0.13, ang);
const limbGeo = new THREE.CylinderGeometry(1, 1, 1, 8);
function limb(r, m) { const x = new THREE.Mesh(limbGeo, m); x.scale.set(r, 1, r); scene.add(x); return x; }
function setLimb(x, a, b) { const d = b.clone().sub(a); const l = d.length(); x.position.copy(a).addScaledVector(d, 0.5); x.quaternion.setFromUnitVectors(UP, d.normalize()); x.scale.y = l; }
const armR = limb(0.055, mRed), armL = limb(0.055, mRed);
const handR = add(new THREE.SphereGeometry(0.05, 10, 8), mSkin), handL = add(new THREE.SphereGeometry(0.05, 10, 8), mSkin);

/* ---------- 竿・リール・糸 ---------- */
const rodH = add(new THREE.BufferGeometry(), M("#15191e", { roughness: 0.5 }));
const rodB = add(new THREE.BufferGeometry(), M("#24344a", { roughness: 0.35, metalness: 0.2 }));
const rodT = add(new THREE.BufferGeometry(), M("#e2283c", { roughness: 0.4 }));
function setTube(m, curve, r, seg) { m.geometry.dispose(); m.geometry = new THREE.TubeGeometry(curve, seg || 12, r, 6, false); }
const reel = new THREE.Group(); scene.add(reel);
add(new THREE.BoxGeometry(0.05, 0.07, 0.016), M("#3b4249"), 0, -0.035, 0, reel);
add(new THREE.SphereGeometry(0.045, 14, 10), M("#4a545d", { roughness: 0.4, metalness: 0.4 }), 0, -0.1, 0, reel).scale.set(1.25, 1, 0.9);
const spool = add(new THREE.CylinderGeometry(0.034, 0.034, 0.05, 16), M("#9fe0b4", { roughness: 0.5 }), 0.065, -0.1, 0, reel); spool.rotation.z = Math.PI / 2;
add(new THREE.CylinderGeometry(0.04, 0.04, 0.012, 16), M("#c3cad1", { metalness: 0.6, roughness: 0.3 }), 0.095, -0.1, 0, reel).rotation.z = Math.PI / 2;
add(new THREE.SphereGeometry(0.014, 8, 6), mRed, 0.11, -0.1, 0, reel);
const crank = new THREE.Group(); crank.position.set(0, -0.1, 0.05); reel.add(crank);
add(new THREE.BoxGeometry(0.012, 0.1, 0.012), M("#1d2227"), 0, -0.05, 0, crank);
add(new THREE.SphereGeometry(0.02, 10, 8), mYel, 0, -0.1, 0.018, crank).scale.set(1, 0.8, 1.3);
const lineMax = 64, linePos = new Float32Array(lineMax * 3);
const lineGeo = new THREE.BufferGeometry(); lineGeo.setAttribute("position", new THREE.BufferAttribute(linePos, 3));
const fline = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 })); fline.frustumCulled = false; scene.add(fline);

/* 仕掛け */
const sinker = add(new THREE.SphereGeometry(0.05, 10, 8), M("#666", { metalness: 0.5, roughness: 0.4 }));
const floatG = new THREE.Group(); scene.add(floatG);
add(new THREE.SphereGeometry(0.1, 14, 10), M("#e2283c", { roughness: 0.4 }), 0, 0.04, 0, floatG).scale.set(1, 1.5, 1);
add(new THREE.SphereGeometry(0.1, 14, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M("#ffffff", { roughness: 0.4 }), 0, 0.03, 0, floatG);
add(new THREE.CylinderGeometry(0.014, 0.014, 0.26, 6), mYel, 0, 0.3, 0, floatG);
const lure = add(new THREE.BoxGeometry(0.16, 0.035, 0.022), M("#e8eef3", { metalness: 0.9, roughness: 0.2 }));
const sabiki = new THREE.Group(); scene.add(sabiki);
add(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 12), M("#2f7fbf", { roughness: 0.5 }), 0, -0.06, 0, sabiki);
add(new THREE.CylinderGeometry(0.035, 0.035, 0.06, 12), M("#ff9a5a"), 0, -0.06, 0, sabiki);
for (let i = 1; i <= 6; i++) { add(new THREE.BoxGeometry(0.06, 0.012, 0.012), M("#ffffff"), 0.03, i * 0.22, 0, sabiki); add(new THREE.BoxGeometry(0.035, 0.02, 0.02), M("#ff8fb3", { emissive: 0x401020 }), 0.07, i * 0.22 - 0.01, 0, sabiki); }

/* ---------- 魚 ---------- */
const FS = 1.9; // 見やすいように少し大きめ
const tmpl = {};
function fishTemplate(sp) {
  if (tmpl[sp]) return tmpl[sp];
  const s = SP[sp]; let t;
  if (s.can) { t = { can: true, geo: new THREE.CylinderGeometry(0.21, 0.21, 0.8, 14).rotateZ(Math.PI / 2), mat: M("#e2283c", { roughness: 0.35, metalness: 0.5 }) }; }
  else {
    const lk = s.look, Hh = lk.h * 1.05, R = 0.8 * Hh, HX = 0.56, cw = 512, ppl = cw / (2 * HX), ch = Math.ceil(R * ppl) * 2;
    const draw = (bg) => ctex(cw, ch, (c) => { if (bg) { const g = c.createLinearGradient(0, 0, 0, ch); g.addColorStop(0, lk.back); g.addColorStop(0.5, lk.mid); g.addColorStop(0.62, lk.belly); g.addColorStop(1, lk.belly); c.fillStyle = g; c.fillRect(0, 0, cw, ch); } c.translate(cw / 2, ch / 2); drawFish(c, sp, ppl, {}); });
    const plane = new THREE.PlaneGeometry(2 * HX, 2 * R);
    const body = new THREE.SphereGeometry(1, 24, 14); body.scale(0.4, 0.47 * Hh, Math.max(0.055, Hh * 0.36)); body.translate(0.09, 0.01 * Hh, 0);
    const p = body.attributes.position, uv = body.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / (2 * HX), 0.5 + p.getY(i) / (2 * R)); uv.needsUpdate = true;
    t = { plane, body, mp: new THREE.MeshStandardMaterial({ map: draw(false), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.5 }), mb: new THREE.MeshStandardMaterial({ map: draw(true), roughness: 0.4, metalness: 0.15 }) };
  }
  return (tmpl[sp] = t);
}
const pool = {};
function getFish(sp) { const a = pool[sp] || (pool[sp] = []); let g = a.pop(); if (!g) { const t = fishTemplate(sp); g = new THREE.Group(); g.userData.sp = sp; if (t.can) g.add(new THREE.Mesh(t.geo, t.mat)); else { g.add(new THREE.Mesh(t.body, t.mb)); g.add(new THREE.Mesh(t.plane, t.mp)); } } scene.add(g); return g; }
function freeFish(g) { scene.remove(g); pool[g.userData.sp].push(g); }
function placeFish(g, pos, yaw, pitch, cm) { g.position.copy(pos); g.rotation.set(0, yaw, pitch || 0, "YZX"); g.scale.setScalar(cm / 100 * FS); }
const fwd = yaw => V3(Math.cos(yaw), 0, -Math.sin(yaw));
const yawOf = (dx, dz) => Math.atan2(-dz, dx);

/* ---------- しぶき・波紋・コマセ ---------- */
const NP = 300, pPos = new Float32Array(NP * 3).fill(-999), parts = [];
const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
const spl = new THREE.Points(pGeo, new THREE.PointsMaterial({ color: 0xeaf6ff, size: 0.09, transparent: true, opacity: 0.9, depthWrite: false })); spl.frustumCulled = false; spl.renderOrder = 12; scene.add(spl);
const rings = []; for (let i = 0; i < 10; i++) { const m = add(new THREE.RingGeometry(0.9, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }), 0, 0.03, 0); m.renderOrder = 11; m.userData = { a: 0, r: 0, v: 0 }; rings.push(m); }
function ring(x, z, s) { const m = rings.find(r => r.userData.a <= 0) || rings[0]; m.position.set(x, 0.03, z); m.userData = { a: 0.9, r: 0.1, v: 1.6 * (s || 1) }; }
function splash(x, z, s) { for (let i = 0; i < 30 * s; i++) { parts.push({ p: V3(x + (Math.random() - 0.5) * 0.2, 0.05, z + (Math.random() - 0.5) * 0.2), v: V3((Math.random() - 0.5) * 2.4 * s, 1.5 + Math.random() * 3 * s, (Math.random() - 0.5) * 2.4 * s), life: 0.5 + Math.random() * 0.5 }); } if (parts.length > NP) parts.splice(0, parts.length - NP); ring(x, z, s); ring(x, z, s * 0.6); }
const NC = 240, cPos = new Float32Array(NC * 3).fill(-999), coma = [];
const cGeo = new THREE.BufferGeometry(); cGeo.setAttribute("position", new THREE.BufferAttribute(cPos, 3));
const comaPts = new THREE.Points(cGeo, new THREE.PointsMaterial({ color: 0xff9a5a, size: 0.05, transparent: true, opacity: 0.85, depthWrite: false })); comaPts.frustumCulled = false; scene.add(comaPts);

const aim = add(new THREE.RingGeometry(0.7, 1.0, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd650, transparent: true, opacity: 0.9, depthWrite: false, fog: false }), 0, 0.06, -10); aim.renderOrder = 13;
const aimDot = add(new THREE.CircleGeometry(0.25, 20).rotateX(-Math.PI / 2), aim.material, 0, 0.06, -10); aimDot.renderOrder = 13;

/* ---------- 時間帯 ---------- */
let curTime = null;
function applyTime() {
  const tm = TIMES[G.time]; curTime = G.time; const L = tm.light;
  const pos = skyGeo.attributes.position, cl = new Float32Array(pos.count * 3), c0 = C(tm.sky[0]), c1 = C(tm.sky[1]), c2 = C(tm.sky[2]), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 900; if (y <= 0) c.copy(c2); else { const t = Math.pow(y, 0.5); if (t < 0.38) c.copy(c2).lerp(c1, t / 0.38); else c.copy(c1).lerp(c0, (t - 0.38) / 0.62); } cl.set([c.r, c.g, c.b], i * 3); }
  skyGeo.setAttribute("color", new THREE.BufferAttribute(cl, 3));
  if (tm.sun) { const [sx, sy, sc, ss] = tm.sun; const d = dirFrom(sx, sy); sun.position.copy(d).multiplyScalar(800); sun.material.color.set(sc); sun.scale.setScalar(150 * ss); sun.visible = true; sunL.position.copy(d).multiplyScalar(60); sunL.color.set(sc).lerp(C("#ffffff"), 0.5); }
  else sun.visible = false;
  if (tm.moon) { const d = dirFrom(tm.moon[0], tm.moon[1]); moon.position.copy(d).multiplyScalar(800); moon.scale.setScalar(110); moon.visible = true; sunL.position.copy(d).multiplyScalar(60); sunL.color.set("#aebfe0"); }
  else moon.visible = false;
  envSun.position.copy(sun.position); envSun.scale.copy(sun.scale); envSun.visible = sun.visible;
  sunL.intensity = tm.lamp ? 0.35 : 2.2 * L;
  hemi.color.set(tm.sky[1]).lerp(C("#ffffff"), 0.5); hemi.groundColor.set(tm.lamp ? "#0b1424" : "#4a5a66"); hemi.intensity = 0.35 + 1.25 * L;
  stars.material.opacity = tm.lamp ? 0.9 : (G.time === "asa" || G.time === "yuu") ? 0.2 : 0;
  for (const s of clouds.children) { s.material.color.set(tm.lamp ? "#3a4a66" : G.time === "yuu" ? "#ffc8bd" : G.time === "asa" ? "#ffe2cc" : "#ffffff"); s.material.opacity = tm.lamp ? 0.25 : 0.88; }
  fogA.color.set(tm.sky[2]); fogU.color.set(tm.sea[1]).lerp(C("#000000"), tm.lamp ? 0.5 : 0.1);
  waterMat.color.set(tm.sea[0]); for (const m of murks) m.material.color.set(tm.sea[1]).lerp(C("#000000"), 1 - L * 0.8);
  islandMat.color.set(tm.lamp ? "#0b1629" : mix(tm.sky[2], "#3d5a6a", 0.55)); farLights.visible = !!tm.lamp; lhLamp.visible = !!tm.lamp;
  lampL.intensity = tm.lamp ? 70 : 0; lampGlow.visible = !!tm.lamp; lampHead.material.color.set(tm.lamp ? "#fff1c4" : "#d9dcdf");
  if (envRT) envRT.dispose(); envRT = pmrem.fromScene(envScene, 0.02); waterMat.envMap = envRT.texture; waterMat.envMapIntensity = tm.lamp ? 0.4 : 1.0; waterMat.needsUpdate = true;
}

/* ---------- カメラと描画 ---------- */
let W = 1, H = 1;
function resize() { W = window.innerWidth; H = window.innerHeight; renderer.setSize(W, H, false); }
const camB = { p: V3(0.25, 5.0, 4.0), l: V3(0, 2, -18) }, camW = { p: V3(3, -2, -8), l: V3(0, -3, -10) };
const ambMap = new Map(); let appRef = null, appG = null, fightRef = null, fightG = [], landRef = null, landG = [];
let fl = 0, flDir = 1, lastMode = null, lastMouth = V3(0, -2, -10), lastT = 0;
const tmpV = new THREE.Vector3();

function setEnv(under) {
  sky.visible = celest.visible = !under; for (const m of murks) m.visible = !under; plankton.visible = under;
  scene.fog = under ? fogU : fogA; scene.background = under ? fogU.color : null;
}
function renderView(cam, x, y, w, h) { setEnv(cam.position.y < 0); renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h); renderer.render(scene, cam); }

function render() {
  if (curTime !== G.time) applyTime();
  const now = T, dt = Math.min(0.05, Math.max(0, now - lastT)); lastT = now; uT.value = now;
  const st = G.state, play = G.scene === "play", hook = G.hook, rig = G.rig;
  const portrait = W < H;

  /* 周りの魚 */
  const seen = new Set();
  for (const f of G.amb) { seen.add(f); let g = ambMap.get(f); if (!g) { g = getFish(f.sp); ambMap.set(f, g); if (f.lx === undefined) f.lx = (Math.random() - 0.5) * 18; }
    const dir = f.stay > 0 ? (Math.sin(f.p * 0.05) > 0 ? 1 : -1) : Math.sign(f.v) || 1;
    placeFish(g, V3(f.lx, -f.d + Math.sin(f.p * 0.5) * 0.05, -f.x), (dir > 0 ? Math.PI / 2 : -Math.PI / 2) + Math.sin(f.p) * 0.12, 0, f.cm); }
  for (const [f, g] of ambMap) if (!seen.has(f)) { freeFish(g); ambMap.delete(f); }

  /* 寄ってくる魚 */
  const hookPos = hook ? V3(0, -hook.d, -hook.x) : null;
  if (G.app !== appRef) { if (appG) freeFish(appG); appG = null; appRef = G.app; if (appRef) { appG = getFish(appRef.sp); if (appRef.lx === undefined) appRef.lx = (Math.random() - 0.5) * 5; } }
  let appPos = null;
  if (appRef && hookPos) { const a = appRef; if (a.st === "swim") a.lx *= 1 - Math.min(1, dt * 1.2);
    const len = a.cm / 100 * FS; let yaw;
    if (a.st === "flee") yaw = yawOf(a.lx >= 0 ? 1 : -1, -(a.x >= hook.x ? 1 : -1));
    else yaw = yawOf(-a.lx, (a.x - hook.x) || 0.001);
    appPos = V3(a.lx, -a.d, -a.x);
    if (a.st === "nibble" || a.st === "bite") appPos = hookPos.clone().addScaledVector(fwd(yaw), -len * 0.42);
    placeFish(appG, appPos, yaw + Math.sin(a.p) * 0.1, 0, a.cm); }

  /* かかった魚 */
  if (G.fish !== fightRef) { for (const g of fightG) freeFish(g); fightG = []; fightRef = G.fish; if (fightRef) { for (let i = 0; i < fightRef.n; i++) fightG.push(getFish(fightRef.sp)); fl = 0; } }
  let fishPos = null;
  if (fightRef) { const f = fightRef;
    if (f.mode !== lastMode) { if (f.mode === "run") flDir = Math.random() < 0.5 ? -1 : 1; lastMode = f.mode; }
    const lim = Math.min(6, f.x * 0.35);
    if (f.mode === "run") fl = THREE.MathUtils.clamp(fl + flDir * dt * 1.6 * Math.max(0.3, f.pull), -lim, lim); else fl += (0 - fl) * Math.min(1, dt * 0.4);
    fl = THREE.MathUtils.clamp(fl, -lim, lim);
    fishPos = V3(fl, -f.d, -f.x);
    const run = f.mode === "run"; const away = yawOf(fl - (-0.13), -f.x - 1.0);
    const yaw = run ? away : away + Math.PI; const len = f.cm / 100 * FS;
    const wig = Math.sin(now * (run ? 22 : 9)) * (run ? 0.35 : 0.12);
    fightG.forEach((g, i) => { const p = fishPos.clone(); p.y -= i * 0.3; p.x += i * 0.08; placeFish(g, p, yaw + wig + i * 0.3, run ? -0.15 : 0.1, f.cm); });
    lastMouth.copy(fishPos).addScaledVector(fwd(yaw), len * 0.45);
  }

  /* 竿 */
  const Bw = ang.localToWorld(V3(0.17, 0.95, -0.12));
  const e = Math.min(1.9, -G.rodA);
  const dir = V3(0, Math.sin(e), -Math.cos(e));
  const down = V3(0, -Math.cos(e), -Math.sin(e));
  const Lr = 2.7;
  let tgt = null;
  if (st === "fight" && fishPos) tgt = lastMouth;
  else if (hookPos && (st === "sink" || st === "wait" || st === "retrieve")) tgt = rig === "uki" ? V3(0, 0, -hook.x) : hookPos;
  let tip = Bw.clone().addScaledVector(dir, Lr);
  if (tgt && G.rodBend > 0.01) tip.addScaledVector(tgt.clone().sub(tip).normalize(), G.rodBend * Lr * 0.42);
  tip.y += Math.sin(now * 46) * G.rodShake * 0.09;
  const B1 = Bw.clone().addScaledVector(dir, 0.55), ctrl = Bw.clone().addScaledVector(dir, Lr * 0.62);
  const blank = new THREE.QuadraticBezierCurve3(B1, ctrl, tip);
  setTube(rodH, new THREE.LineCurve3(Bw.clone().addScaledVector(dir, -0.05), B1), 0.02, 2);
  setTube(rodB, blank, 0.01, 16);
  setTube(rodT, new THREE.CatmullRomCurve3([blank.getPoint(0.74), blank.getPoint(0.88), tip]), 0.0075, 8);
  const X = dir.clone(), Y = down.clone().negate(), Z = X.clone().cross(Y);
  reel.position.copy(Bw).addScaledVector(dir, 0.36); reel.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
  crank.rotation.z = -(G.reelAng || 0); spool.rotation.x = (G.spoolAng || 0);
  const hr = Bw.clone().addScaledVector(dir, 0.42).addScaledVector(down, 0.02), hl = Bw.clone().addScaledVector(dir, 0.05);
  handR.position.copy(hr); handL.position.copy(hl);
  setLimb(armR, ang.localToWorld(V3(0.22, 1.36, 0)), hr); setLimb(armL, ang.localToWorld(V3(-0.22, 1.36, 0)), hl);

  /* 仕掛けと糸 */
  sinker.visible = floatG.visible = lure.visible = sabiki.visible = false;
  let n = 0; const P = (v) => { if (n < lineMax) { linePos[n * 3] = v.x; linePos[n * 3 + 1] = v.y; linePos[n * 3 + 2] = v.z; n++; } };
  const seg = (a, b, sag, k) => { for (let i = 0; i <= k; i++) { const t = i / k; const p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * sag; P(p); } };
  const big = st === "fly" ? 3 : 1; sinker.scale.setScalar(big); lure.scale.setScalar(big); sabiki.scale.setScalar(1); floatG.scale.setScalar(st === "fly" ? 2.5 : (st === "ready" || st === "charge") ? 0.8 : 3);
  const showRig = (p, underwater) => {
    if (rig === "sabiki") { sabiki.visible = true; sabiki.position.copy(p); }
    else if (rig === "lure") { lure.visible = true; lure.position.copy(p); lure.rotation.set(0, Math.PI / 2, G.holding ? 0.25 : -0.6); }
    else { sinker.visible = true; sinker.position.copy(p); }
  };
  let rigPos = null;
  if (play && (st === "ready" || st === "charge")) { rigPos = tip.clone(); rigPos.y -= 0.7; seg(tip, rigPos, 0, 2); showRig(rigPos); if (rig === "uki") { floatG.visible = true; floatG.position.copy(tip).add(V3(0, -0.4, 0)); } }
  else if (st === "fly" && G.fly) { const f = G.fly; if (!f.s3) { f.s3 = tip.clone(); f.ap = 3 + G.power * 7; } const p = Math.min(1, f.t / f.dur); rigPos = f.s3.clone().lerp(V3(0, 0, -f.xm), p); rigPos.y += Math.sin(p * Math.PI) * f.ap; seg(tip, rigPos, 0.4, 24); showRig(rigPos); if (rig === "uki") { floatG.visible = true; floatG.position.copy(rigPos).add(V3(0, 0.25, 0)); } }
  else if (hookPos && (st === "sink" || st === "wait" || st === "retrieve")) {
    if (rig === "uki") { const fp = V3(0, waveH(0, -hook.x, now) - G.floatSink * 0.32 + (G.bobY || 0) * 0.01, -hook.x); floatG.visible = true; floatG.position.copy(fp); floatG.rotation.z = G.floatSink * 0.3; seg(tip, fp, 0.6, 30); seg(fp, hookPos, 0, 1); }
    else seg(tip, hookPos, st === "retrieve" ? 0.1 : 0.5, 34);
    showRig(hookPos, true);
  }
  else if (st === "fight" && fishPos) { seg(tip, lastMouth, (1 - Math.min(1, G.tension)) * 1.2, 40); }
  let landPos = null;
  if (st === "land" && G.land && G.lastCatch) {
    if (landRef !== G.land) { for (const g of landG) freeFish(g); landG = []; landRef = G.land; for (let i = 0; i < G.lastCatch.n; i++) landG.push(getFish(G.lastCatch.sp)); G.land.p3 = lastMouth.clone(); }
    const p = easeOut(Math.min(1, G.land.t / 0.7)); const end = tip.clone().add(V3(Math.sin(now * 3) * 0.05, -0.55, 0));
    landPos = G.land.p3.clone().lerp(end, p); landPos.y += Math.sin(p * Math.PI) * 1.2;
    seg(tip, landPos, 0, 6);
    const len = G.lastCatch.cm / 100 * FS;
    landG.forEach((g, i) => { const q = landPos.clone(); q.y -= len * 0.5 + i * len * 0.55; q.x += i * 0.06; placeFish(g, q, Math.sin(now * 12 + i) * 0.45, Math.PI / 2, G.lastCatch.cm); });
  } else if (landG.length && st !== "land") { for (const g of landG) freeFish(g); landG = []; landRef = null; }
  lineGeo.setDrawRange(0, n); lineGeo.attributes.position.needsUpdate = true; fline.visible = n > 1 && play;
  fline.material.color.set(TIMES[G.time].lamp ? 0xffffe6 : 0xffffff);

  aim.visible = aimDot.visible = play && st === "charge";
  if (aim.visible) { const r = RIGS[rig], d = THREE.MathUtils.lerp(r.min, r.max, G.power), k = 1 + d * 0.04 + Math.sin(now * 8) * 0.08; aim.position.z = aimDot.position.z = -d; aim.scale.setScalar(k); aimDot.scale.setScalar(k); }
  /* コマセ */
  if (rig === "sabiki" && hookPos && (st === "sink" || st === "wait") && Math.random() < dt * 14) coma.push({ p: hookPos.clone().add(V3((Math.random() - 0.5) * 0.2, 0, (Math.random() - 0.5) * 0.2)), v: V3((Math.random() - 0.5) * 0.5, (Math.random() - 0.3) * 0.25, (Math.random() - 0.5) * 0.5), life: 2 + Math.random() * 1.5 });
  if (coma.length > NC) coma.splice(0, coma.length - NC);
  cPos.fill(-999); coma.forEach((c, i) => { c.p.addScaledVector(c.v, dt); c.v.multiplyScalar(0.98); c.life -= dt; cPos.set([c.p.x, c.p.y, c.p.z], i * 3); }); for (let i = coma.length - 1; i >= 0; i--) if (coma[i].life <= 0) coma.splice(i, 1);
  cGeo.attributes.position.needsUpdate = true;
  /* しぶき・波紋 */
  pPos.fill(-999); for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.v.y -= 9.8 * dt; q.p.addScaledVector(q.v, dt); q.life -= dt; if (q.life <= 0 || q.p.y < -0.05) parts.splice(i, 1); } parts.forEach((q, i) => pPos.set([q.p.x, q.p.y, q.p.z], i * 3)); pGeo.attributes.position.needsUpdate = true;
  for (const r of rings) { const u = r.userData; if (u.a > 0) { u.r += u.v * dt; u.a -= dt * 0.8; r.scale.setScalar(u.r); r.material.opacity = Math.max(0, u.a); } else r.material.opacity = 0; }
  for (const w of weeds) { w.rotation.z = Math.sin(now * 0.9 + w.userData.p) * 0.18; w.rotation.x = Math.sin(now * 0.7 + w.userData.p * 2) * 0.12; }
  clouds.rotation.y += dt * 0.004; lhLamp.material.color.setScalar(Math.sin(now * 2) > 0 ? 1 : 0.2).multiply(C("#ff4040"));

  /* カメラ：釣り人のうしろ */
  let bp = V3(0.3, 5.5, 4.9), bl = V3(0, 2.0, -18);
  if (!play) { bp = V3(0.6 + Math.sin(now * 0.15) * 0.6, 5.2, 4.4); bl = V3(Math.sin(now * 0.1) * 3, 2.4, -20); }
  else if (st === "charge") { bp = V3(0.4, 5.8, 5.4); bl = V3(0, 2.4, -16); }
  else if (st === "fly" && rigPos) { bl = V3(rigPos.x * 0.5, Math.max(1, rigPos.y * 0.6), Math.min(-8, rigPos.z * 0.95)); }
  else if (hookPos && (st === "sink" || st === "wait" || st === "retrieve")) { bl = rig === "sabiki" ? V3(0, 1.2, -9) : V3(0, 0.6, -Math.max(10, hook.x * 0.95)); }
  else if (st === "fight" && fishPos) { bl = V3(fishPos.x * 0.7, 0.4, Math.min(-6, fishPos.z)); }
  else if (st === "land") { bp = V3(0.7, 5.0, 5.0); bl = V3(0, 3.2, -4); }
  camB.p.lerp(bp, sm(3, dt)); camB.l.lerp(bl, sm(st === "fly" ? 6 : 3, dt));
  /* カメラ：水中 */
  let focus = hookPos ? hookPos.clone() : V3(0, -2, -10), spread = 1;
  if (st === "fight" && fishPos) { focus = fishPos.clone(); spread = 0.95; }
  else if (appPos && hookPos) { focus = hookPos.clone().lerp(appPos, 0.5); spread = Math.max(1, appPos.distanceTo(hookPos) / 3); }
  const wp = focus.clone().add(V3(2.4 * spread, 0.9, 0.7 * spread));
  wp.y = THREE.MathUtils.clamp(wp.y, -bottomD(Math.max(0, -wp.z)) + 0.3, -0.35);
  if (camW.p.distanceTo(wp) > 10) { camW.p.copy(wp); camW.l.copy(focus); }
  camW.p.lerp(wp, sm(6, dt)); camW.l.lerp(focus, sm(8, dt));

  const inWater = play && (st === "fight" || (!!hook && (st === "sink" || st === "wait" || st === "retrieve")));
  const near = st === "fight" || (st === "wait" && appRef && appRef.st !== "flee");
  const mainWater = inWater && (G.cam === "water" || (G.cam !== "back" && near));
  const sh = SAVE.vib === false ? 0 : (G.shake || 0) + (G.kick || 0);
  const jit = V3(Math.sin(now * 53), Math.cos(now * 61) * 0.7, 0).multiplyScalar(sh * 0.006);
  const setCam = (cam, src, fov, aspect, j) => { cam.fov = fov; cam.aspect = aspect; cam.position.copy(src.p); if (j) cam.position.add(j); cam.lookAt(src.l); cam.updateProjectionMatrix(); };
  const fovB = portrait ? 70 : 52, fovW = portrait ? 72 : 58;
  if (mainWater) setCam(camM, camW, fovW, W / H, jit); else setCam(camM, camB, fovB, W / H, jit);
  renderer.setScissorTest(true);
  renderView(camM, 0, 0, W, H);
  R.inset = null;
  if (inWater) {
    const iw = Math.round(Math.min(W * 0.44, 270)), ih = Math.round(iw * 0.78), ix = W - iw - 10, iy = 62;
    if (mainWater) setCam(camI, camB, 60, iw / ih); else setCam(camI, camW, 64, iw / ih);
    renderView(camI, ix, H - iy - ih, iw, ih);
    R.inset = { x: ix, y: iy, w: iw, h: ih, label: mainWater ? "釣り人" : "水中カメラ" };
  }
  renderer.setScissorTest(false);
  // 竿先の画面上の位置（「！」を出す場所）
  R.tip = null;
  if (!mainWater) { tmpV.copy(tip).project(camM); if (tmpV.z < 1 && Math.abs(tmpV.x) < 1 && Math.abs(tmpV.y) < 1) R.tip = { x: (tmpV.x * 0.5 + 0.5) * W, y: (-tmpV.y * 0.5 + 0.5) * H }; }
  R.mainWater = mainWater;
}

const R = { render, resize, inset: null, tip: null,
  fx(type, xm, s) { const x = type === "land" ? fl : 0; if (type === "ripple") ring(x, -xm, s || 0.6); else splash(x, -xm, s || 0.7); } };
resize(); applyTime();
window.R3 = R;
