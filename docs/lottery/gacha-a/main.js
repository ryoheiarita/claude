import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SKIN } from './config.js';
import { Lottery } from './lottery.js';
import { Sfx } from './audio.js';

const ACCENT = SKIN.colors.accent;
const LIGHT = 0.75; // 光源の強さ（全体）
const WARM = '#ffd2a0'; // ドーム内の照明の色（電球色寄り）
const LATIN = '"Arial Black","Helvetica Neue",Helvetica,Arial,sans-serif';
const JP = '"GachaJP","Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic","YuGothic","Noto Sans JP","Meiryo",sans-serif';

const LOGO_ASPECT = 38 / 14.1; // assets/logo_ayumu.svg の viewBox
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const lerp = (a, b, t) => a + (b - a) * t;
const E = {
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  out: (t) => 1 - Math.pow(1 - t, 3),
  out5: (t) => 1 - Math.pow(1 - t, 5),
  in: (t) => t * t * t,
  outBack: (t) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2),
};

const lottery = new Lottery(SKIN);
const sfx = new Sfx(SKIN.sound);

// ---------------------------------------------------------------- 素材
async function loadText(url) {
  return (await fetch(url)).text();
}
function loadImage(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = src;
  });
}
let LOGO_SVG = '';
const logoCache = new Map();
function logoImage(color) {
  if (!logoCache.has(color)) {
    const svg = LOGO_SVG.replace(/currentColor/g, color);
    logoCache.set(color, loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)));
  }
  return logoCache.get(color);
}
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}
function tex(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

// ---------------------------------------------------------------- レンダラー
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#000');
scene.fog = new THREE.Fog('#000', 4.5, 11);
// 映り込み用の暗いスタジオ（ソフトボックス数枚）。明るい部屋だと黒い塗装が銀色に見える
function studioEnv() {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: '#030303', side: THREE.BackSide })));
  const box = (w, h, color, k, pos, look = [0, 1.5, 0]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos);
    m.lookAt(...look);
    s.add(m);
  };
  box(6, 3, '#ffffff', 3.2, [0, 9, 1]); // 天井
  box(1.4, 8, '#ffffff', 2.6, [-7, 3, 3]); // 左の縦長
  box(1.4, 8, SKIN.colors.accent, 1.6, [7, 3, -1]); // 右奥（イエロー）
  box(5, 1.2, '#ffffff', 0.8, [0, 1, 8]); // 正面の弱い面光源
  return s;
}
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(studioEnv(), 0.03).texture;
scene.environmentIntensity = LIGHT;

const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.05, 60);
const H_FOV = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(17)) * (16 / 9));

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.25, 0.5, 0.92);
composer.addPass(bloom);
composer.addPass(new OutputPass());

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  camera.aspect = w / h;
  // 横の画角を 16:9 基準で固定し、縦長モニターでも機械が切れないようにする
  camera.fov = Math.min(75, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(H_FOV / 2) / camera.aspect)));
  camera.updateProjectionMatrix();
}
let backdrop = null;
let backdropPortrait = null;
// 文字の入れ方のパターン（URL の ?type=2 などでも指定できる）
let textType = Number(new URLSearchParams(location.search).get('type')) || Number(localStorage.getItem('gacha:type')) || 1;
async function rebuildBackdrop(force = false) {
  const portrait = camera.aspect < 1;
  if (backdrop && portrait === backdropPortrait && !force) return;
  backdropPortrait = portrait;
  const next = await buildBackdrop();
  if (backdrop) {
    scene.remove(backdrop);
    backdrop.geometry.dispose();
    backdrop.material.map.dispose();
    backdrop.material.dispose();
  }
  backdrop = next;
}
addEventListener('resize', () => {
  resize();
  alignInk();
  rebuildBackdrop(); // 縦横が入れ替わったときだけ作り直す
});

// ---------------------------------------------------------------- ライト
scene.add(new THREE.HemisphereLight('#ffffff', '#202020', 0.25 * LIGHT));
// 照明は「真上からのスポット」と「ドーム内の天井ライト」が主。左前のライトは影を落とさない弱い補助光
const key = new THREE.DirectionalLight('#fff6e8', 0.9 * LIGHT);
key.position.set(-3.5, 7, 5);
key.castShadow = false;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -3;
key.shadow.camera.right = 3;
key.shadow.camera.top = 5;
key.shadow.camera.bottom = -1.5;
key.shadow.camera.near = 1;
key.shadow.camera.far = 20;
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.03; // 床の縞模様（シャドウアクネ）を防ぐ
key.shadow.radius = 4;
scene.add(key);
const rim = new THREE.DirectionalLight(ACCENT, 1.4 * LIGHT); // KV のイエローで輪郭を拾う
rim.position.set(3, 4, -5);
scene.add(rim);
// 奥からのライトも影を落とす（床が光の色に照らされているのに、本体の影が乗らないと不自然なため）
function backShadow(light) {
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  Object.assign(light.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 0.5, far: 20 });
  light.shadow.bias = -0.0004;
  light.shadow.normalBias = 0.03;
  light.shadow.radius = 5;
}
backShadow(rim);
const rim2 = new THREE.DirectionalLight('#cfd8ff', 1.2 * LIGHT);
rim2.position.set(-4, 4, -3);
scene.add(rim2);
backShadow(rim2);
const glow = new THREE.PointLight(ACCENT, 0, 3, 2); // カプセルの中から漏れる光
// 景品カードを正面から照らすライト（カメラの少し上・後ろに置き、カードが出てくるのに合わせて点ける）
const cardLight = new THREE.SpotLight('#fff4e6', 0, 0, 0.5, 0.9, 2);
scene.add(cardLight, cardLight.target);
// 真上からのスポット。足元に光だまりを作り、本体・転がるカプセルの影を床に落とす
const topLight = new THREE.SpotLight('#ffffff', 170 * LIGHT, 0, 0.42, 0.85, 2);
topLight.position.set(0.4, 7.5, 1.6);
topLight.target.position.set(0, 0, 0.6);
topLight.castShadow = true;
topLight.shadow.mapSize.set(2048, 2048);
topLight.shadow.camera.near = 3;
topLight.shadow.camera.far = 12;
topLight.shadow.bias = -0.0003;
topLight.shadow.normalBias = 0.02;
topLight.shadow.radius = 6;
scene.add(topLight, topLight.target);
scene.add(glow);

// ---------------------------------------------------------------- 床と背景（KV）
// 床は奥に向かって透明に消える円盤にし、背景の黒と地平線で境目が出ないようにする
const groundFade = (() => {
  const [c, ctx] = canvas(512, 512);
  const g = ctx.createRadialGradient(256, 256, 0, 256, 256, 256);
  g.addColorStop(0, '#fff');
  g.addColorStop(0.2, '#fff');
  g.addColorStop(0.75, '#000');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
  return tex(c, false);
})();
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(7, 96),
  new THREE.MeshPhysicalMaterial({ color: '#1c1c1c', roughness: 0.82, metalness: 0, envMapIntensity: 0.12, specularIntensity: 0.4, alphaMap: groundFade, transparent: true, depthWrite: false })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
// 台座の縁の接地影（床と接するところを柔らかく沈める）
const contact = (() => {
  const [c, ctx] = canvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(0,0,0,.9)');
  g.addColorStop(0.74, 'rgba(0,0,0,.85)');
  g.addColorStop(0.84, 'rgba(0,0,0,.35)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.8), new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.002;
  m.renderOrder = 1;
  return m;
})();
scene.add(contact);

// 背景は床から壁へ R でつながるホリゾント（角も地平線の線も出ない）。
// 壁は平ら（壁に描いた水平な線がまっすぐ見える）。断面は「床 → 円弧 → 壁」で、
// テクスチャの縦は断面に沿った長さで割り当てる
const CYC = { back: 3.6, front: 7, c: 1.6, top: 9, half: 16, ppu: 150 };
CYC.F = CYC.front + CYC.back - CYC.c; // 床の長さ
CYC.L = CYC.F + (Math.PI * CYC.c) / 2 + (CYC.top - CYC.c);
// 高さ y（奥の円弧・壁の上）→ 断面に沿った長さ。y < 0 は床の上を手前へ
function cycS(y) {
  const { F, c } = CYC;
  if (y < 0) return F + y;
  if (y < c) return F + c * Math.acos(1 - y / c);
  return F + (Math.PI * c) / 2 + (y - c);
}
function cycGeometry() {
  const { back, front, c, half, F, L } = CYC;
  const ns = 160, nx = 8;
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= ns; j++) {
    const s = (j / ns) * L; // 断面に沿って等間隔（UV の縦 = 長さ）
    let z, y;
    if (s < F) [z, y] = [front - s, 0];
    else if (s < F + (Math.PI * c) / 2) {
      const a = (s - F) / c;
      [z, y] = [-back + c - c * Math.sin(a), c - c * Math.cos(a)];
    } else [z, y] = [-back, c + (s - F - (Math.PI * c) / 2)];
    for (let i = 0; i <= nx; i++) {
      pos.push(-half + (2 * half * i) / nx, y, z);
      uv.push(i / nx, j / ns);
    }
  }
  for (let j = 0; j < ns; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * (nx + 1) + i;
      idx.push(k, k + 1, k + nx + 1, k + 1, k + nx + 2, k + nx + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

async function buildBackdrop() {
  const [plate, titleImg, dateImg] = await Promise.all([SKIN.assets.kvPlate, SKIN.assets.kvTitle, SKIN.assets.kvDate].map(loadImage));
  const base = SKIN.assets.kvBackdrop;
  const B = camera.aspect < 1 ? { ...base, ...base.portrait } : base; // 縦長モニター用の置き方で上書き
  const PPU = CYC.ppu;
  const W = Math.round(2 * CYC.half * PPU), Hh = Math.round(CYC.L * PPU);
  const [c, ctx] = canvas(W, Hh);
  const X = (x) => W / 2 + x * PPU; // 横位置（ガチャの真後ろが 0）
  const Y = (y) => Hh - cycS(y) * PPU;
  // 画像の [sx, sx+sw] × 行 [r0, r1] を、高さ [yTop, yBot] × 横 [dx, dx+dw] へ。
  // 円弧の部分で伸び縮みが合うよう、細い帯に分けて貼る
  const strip = (target, img, sx, sw, r0, r1, yTop, yBot, dx, dw, flip = false) => {
    for (let y = yTop; y > yBot; y -= 0.02) {
      const y2 = Math.max(yBot, y - 0.02);
      const ra = r0 + ((yTop - y) / (yTop - yBot)) * (r1 - r0);
      const rb = r0 + ((yTop - y2) / (yTop - yBot)) * (r1 - r0);
      const sy = ra * img.height, sh = Math.max(0.5, (rb - ra) * img.height);
      const top = Y(y), h = Y(y2) - top + 0.6;
      if (flip) {
        target.save();
        target.translate(dx + dw, 0);
        target.scale(-1, 1);
        target.drawImage(img, sx, sy, sw, sh, 0, top, dw, h);
        target.restore();
      } else {
        target.drawImage(img, sx, sy, sw, sh, dx, top, dw, h);
      }
    }
  };
  const fade = (target, w, h, stops, horizontal) => {
    target.globalCompositeOperation = 'destination-in';
    const g = horizontal ? target.createLinearGradient(0, 0, w, 0) : target.createLinearGradient(0, stops[0], 0, stops[1]);
    if (horizontal) {
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(stops, '#000');
      g.addColorStop(1 - stops, '#000');
      g.addColorStop(1, 'rgba(0,0,0,0)');
    } else {
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, '#000');
    }
    target.fillStyle = g;
    target.fillRect(0, 0, w, h);
    target.globalCompositeOperation = 'source-over';
  };

  // KV 写真の置き方: 行 horizonRow が高さ horizon（街並みの足元）に来る
  const ph = B.plateH, pW = (plate.width / plate.height) * ph * PPU;
  const rowY = (r) => B.horizon + (B.horizonRow - r) * ph;
  const px = X(B.plateX) - pW / 2;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, Hh);

  // 1) 空: 写真の左右の端の列を横に伸ばす（写真の上端より上は最上段の色のまま）
  const edge = Math.round(plate.width * 0.015);
  for (const [sx, d0, d1] of [[0, 0, X(B.plateX)], [plate.width - edge, X(B.plateX), W]]) {
    strip(ctx, plate, sx, edge, 0, 0.002, CYC.top, rowY(0), d0, d1 - d0);
    strip(ctx, plate, sx, edge, 0, B.groundRow + 0.04, rowY(0), rowY(B.groundRow + 0.04), d0, d1 - d0);
  }
  // 3) 地平線まわり（地平線の上の明るい空・街並み・地面）を、左右反転しながら横いっぱいに並べる。
  //    反転して並べると継ぎ目で絵がつながる。上端は空へなじませる
  {
    const [oc, octx] = canvas(W, Hh);
    for (let i = -6; i <= 6; i++) {
      const dx = px + i * pW;
      if (dx > W || dx + pW < 0) continue;
      strip(octx, plate, 0, plate.width, B.groundRow, 1, rowY(B.groundRow), rowY(1), dx, pW, i % 2 !== 0);
    }
    // 帯の一番上の行を上へ伸ばして空につなぐ（横に並べた分だけ明るさが変わっても段にならない）
    const yb = Y(rowY(B.groundRow)) + 2;
    const [sc, sctx] = canvas(W, Hh);
    sctx.drawImage(oc, 0, yb, W, 1, 0, Y(rowY(B.groundRow) + B.skyBlend), W, yb - Y(rowY(B.groundRow) + B.skyBlend));
    fade(sctx, W, Hh, [Y(rowY(B.groundRow) + B.skyBlend), yb], false);
    ctx.drawImage(sc, 0, 0);
    ctx.drawImage(oc, 0, 0);
  }
  // 4) 街並みの足元から下は、R の途中で黒へ溶かす（床に地面の模様が出ないように）
  {
    const g = ctx.createLinearGradient(0, Y(B.horizon), 0, Y(0.05));
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, '#000');
    ctx.fillStyle = g;
    ctx.fillRect(0, Y(B.horizon), W, Hh);
  }
  // 5) 白黒写真として暗く落とす（中央を残して左右・上を沈める）
  ctx.globalCompositeOperation = 'multiply';
  const v = ctx.createRadialGradient(X(0.4), Y(1.4), PPU * 1.2, X(0.4), Y(1.4), PPU * 7.5);
  v.addColorStop(0, '#b0b0b0');
  v.addColorStop(1, '#141414');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, Hh);
  ctx.globalCompositeOperation = 'source-over';
  // 6) 粒子（写真のざらつきを、伸ばした空の部分にもそろえる）
  {
    const [nc, nctx] = canvas(256, 256);
    const id = nctx.createImageData(256, 256);
    for (let i = 0; i < id.data.length; i += 4) {
      id.data[i] = id.data[i + 1] = id.data[i + 2] = 128 + (Math.random() - 0.5) * 70;
      id.data[i + 3] = 255;
    }
    nctx.putImageData(id, 0, 0);
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = ctx.createPattern(nc, 'repeat');
    ctx.fillRect(0, 0, W, Hh);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
  // 7) KV の文字（日本武道館・日付）を背景に刷り込む
  //    パターン（textType）ごとに、文字のまとまり（block）を置く。まとまりの中は上から順に、同じ横幅で積む
  const imgs = { title: titleImg, date: dateImg };
  const pattern = B.patterns[textType] ?? B.patterns[1];
  for (const blk of pattern) {
    const items = blk.items.map((key) => {
      const img = imgs[key];
      return { img, h: ((blk.width * img.height) / img.width) * (blk.stretch?.[key] ?? B.stretch[key]) };
    });
    const total = items.reduce((a, it) => a + it.h, 0) + B.gap * (items.length - 1);
    let y0 = blk.centerY + total / 2;
    for (const { img, h } of items) {
      const [tc, tctx] = canvas(img.width, img.height);
      tctx.fillStyle = ACCENT;
      tctx.fillRect(0, 0, img.width, img.height);
      tctx.globalCompositeOperation = 'destination-in';
      tctx.drawImage(img, 0, 0);
      strip(ctx, tc, 0, img.width, 0, 1, y0, y0 - h, X(blk.left), blk.width * PPU);
      y0 -= h + B.gap;
    }
  }

  const map = tex(c);
  const m = new THREE.Mesh(cycGeometry(), new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, toneMapped: false, fog: false }));
  m.position.y = -0.003; // 手前の床（円盤）と同じ高さにすると模様がちらつくので少し下げる
  scene.add(m);
  return m;
}

// ---------------------------------------------------------------- ガチャ本体
// 本体の素材。映り込みが強すぎないよう、塗装は少しマットに、上塗り・ガラスの反射は控えめに
const M = {
  lacquer: new THREE.MeshPhysicalMaterial({ color: '#0d0d0e', roughness: 0.48, metalness: 0.1, clearcoat: 0.35, clearcoatRoughness: 0.3, envMapIntensity: 0.55 }),
  chrome: new THREE.MeshPhysicalMaterial({ color: '#e8e8e8', roughness: 0.24, metalness: 1, envMapIntensity: 0.6 }),
  brushed: new THREE.MeshPhysicalMaterial({ color: '#2b2b2d', roughness: 0.45, metalness: 0.85, envMapIntensity: 0.6 }),
  accent: new THREE.MeshPhysicalMaterial({ color: ACCENT, roughness: 0.42, metalness: 0.02, clearcoat: 0.35, clearcoatRoughness: 0.28, envMapIntensity: 0.55 }),
  steel: new THREE.MeshPhysicalMaterial({ color: '#9a9a9e', roughness: 0.35, metalness: 1, envMapIntensity: 0.6 }),
  hole: new THREE.MeshBasicMaterial({ color: '#000' }),
  glass: new THREE.MeshPhysicalMaterial({
    color: '#ffffff', roughness: 0.04, metalness: 0, transmission: 1, thickness: 0.06, ior: 1.5,
    specularIntensity: 0.45, clearcoat: 0.3, clearcoatRoughness: 0.05, envMapIntensity: 0.55,
  }),
};

const DOME_C = new THREE.Vector3(0, 2.45, 0);
const DOME_R = 1.0;
const machine = new THREE.Group();
scene.add(machine);
const knob = new THREE.Group();

function lathe(points, mat, segs = 128) {
  const m = new THREE.Mesh(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), segs), mat);
  m.castShadow = true;
  m.receiveShadow = true;
  machine.add(m);
  return m;
}

async function buildMachine() {
  // 胴体（下が広がる円錐台）
  lathe([[0, 0], [1.0, 0], [1.03, 0.025], [1.03, 0.1], [0.99, 0.14], [0.9, 0.17], [0.87, 0.3], [0.82, 1.32], [0.845, 1.37], [0.845, 1.46], [0.8, 1.5], [0, 1.5]], M.accent);
  // 首のクロームリング
  lathe([[0, 1.49], [0.83, 1.49], [0.84, 1.53], [0.79, 1.6], [0.74, 1.68], [0.71, 1.74], [0, 1.74]], M.chrome);
  // 胴体の帯（アクセント）
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.868, 0.012, 12, 160), M.lacquer);
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.3;
  machine.add(band);

  // ガラスのドーム
  const dome = new THREE.Mesh(new THREE.SphereGeometry(DOME_R, 96, 64), M.glass);
  dome.position.copy(DOME_C);
  machine.add(dome);

  // ふた
  const lid = lathe([[0, 0.2], [0.18, 0.195], [0.42, 0.16], [0.62, 0.09], [0.74, 0.02], [0.76, -0.02], [0.72, -0.05], [0, -0.05]], M.accent);
  lid.position.y = 3.18;
  // ドームと本体の境目を一周するラインライト（首のクロームとガラスが接するところ）
  {
    const line = new THREE.Mesh(
      new THREE.TorusGeometry(0.716, 0.009, 10, 192),
      new THREE.MeshStandardMaterial({ color: WARM, emissive: WARM, emissiveIntensity: 1.6 * LIGHT })
    );
    line.rotation.x = Math.PI / 2;
    line.position.y = 1.743;
    machine.add(line);
  }
  // ドーム内の天井ライト（UFO キャッチャーの天井のように、ふたの裏から真下を照らす）
  {
    const y = 3.125;
    const panel = new THREE.Mesh(new THREE.CircleGeometry(0.66, 96), M.lacquer);
    panel.rotation.x = Math.PI / 2; // 下向き
    panel.position.y = y;
    machine.add(panel);
    // 点の LED を円周上に等間隔で並べる（照らす光は下のスポット 1 灯にまとめる）
    const led = new THREE.MeshStandardMaterial({ color: WARM, emissive: WARM, emissiveIntensity: 3 * LIGHT });
    const dotGeo = new THREE.SphereGeometry(0.026, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); // 下向きの半球
    const rimGeo = new THREE.TorusGeometry(0.034, 0.007, 8, 32);
    const N = 12, R = 0.44;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const x = Math.cos(a) * R, z = Math.sin(a) * R;
      const dot = new THREE.Mesh(dotGeo, led);
      dot.position.set(x, y - 0.004, z);
      const rim = new THREE.Mesh(rimGeo, M.chrome);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(x, y - 0.004, z);
      machine.add(dot, rim);
    }
    const domeLight = new THREE.SpotLight(WARM, 7.5 * LIGHT, 3.2, 1.15, 0.9, 2);
    domeLight.position.set(0, y - 0.05, 0);
    domeLight.target.position.set(0, 1.7, 0);
    domeLight.castShadow = true; // カプセル同士に影を落とす
    domeLight.shadow.mapSize.set(1024, 1024);
    domeLight.shadow.camera.near = 0.05;
    domeLight.shadow.camera.far = 2;
    domeLight.shadow.bias = -0.0005;
    domeLight.shadow.normalBias = 0.01;
    domeLight.shadow.radius = 3;
    machine.add(domeLight, domeLight.target);
  }
  const lidRing = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.014, 12, 160), M.chrome);
  lidRing.rotation.x = Math.PI / 2;
  lidRing.position.y = 3.16;
  machine.add(lidRing);
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.085, 32, 16), M.lacquer);
  top.position.y = 3.43;
  top.castShadow = true;
  machine.add(top);

  // 前面のプレート
  const plate = new THREE.Mesh(new RoundedBoxGeometry(0.74, 0.82, 0.16, 6, 0.045), M.brushed);
  plate.position.set(0, 0.88, 0.83);
  plate.rotation.x = -0.035;
  plate.castShadow = true;
  machine.add(plate);
  const logo = await logoImage(ACCENT);
  const [lc, lctx] = canvas(Math.round(300 * LOGO_ASPECT), 300);
  lctx.drawImage(logo, 0, 0, lc.width, lc.height);
  const logoPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.32 / LOGO_ASPECT), new THREE.MeshBasicMaterial({ map: tex(lc), transparent: true, toneMapped: false }));
  logoPlane.position.set(0, 1.19, 0.913);
  logoPlane.rotation.x = -0.035;
  machine.add(logoPlane);

  // ハンドル
  knob.position.set(0, 0.84, 0.92);
  knob.rotation.x = -0.035;
  machine.add(knob);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.21, 0.04, 96), M.steel);
  disc.rotation.x = Math.PI / 2;
  disc.castShadow = true;
  knob.add(disc);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.012, 12, 96), M.lacquer);
  ring.position.z = 0.02;
  knob.add(ring);
  const lever = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.075, 0.08, 4, 0.03), M.lacquer);
  lever.position.z = 0.06;
  lever.castShadow = true;
  knob.add(lever);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 32), M.chrome);
  cap.rotation.x = Math.PI / 2;
  cap.position.z = 0.1;
  knob.add(cap);

  // 胴体に貼ったシール（武道館 KV）。胴体の円錐に沿う筒に、透明の地でシールを描いて巻く
  {
    const y0 = 0.36, y1 = 1.25, PPU = 768; // 1 単位あたりのピクセル
    const rAt = (y) => 0.87 - ((y - 0.3) / 1.02) * 0.05 + 0.004;
    const W = Math.round(2 * Math.PI * 0.85 * PPU), Hh = Math.round((y1 - y0) * PPU);
    const [c, ctx] = canvas(W, Hh);
    const at = (u, y) => [u * W, (y1 - y) * PPU];
    const sticker = (kind, u, y, h, rot) => {
      const [x, yy] = at(u, y);
      drawLabel(ctx, kind, x, yy, h * kvAspect(kind) * PPU, h * PPU, rot, { border: 0.04 });
    };
    sticker('skyline', 0.845, 0.86, 0.36, -0.06); // 左側面: 地平線の写真
    sticker('title', 0.85, 1.12, 0.12, 0.04);
    sticker('title', 0.165, 0.98, 0.17, 0.08); // 右側面: タイトル帯
    sticker('date', 0.12, 0.52, 0.065, -0.05);
    // 丸いシール（日付）
    const [dx, dy] = at(0.205, 0.66);
    ctx.save();
    ctx.translate(dx, dy);
    ctx.rotate(0.2);
    ctx.fillStyle = '#0b0b0b';
    ctx.beginPath();
    ctx.arc(0, 0, 92, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ACCENT;
    ctx.textAlign = 'center';
    ctx.font = `900 38px ${LATIN}`;
    ctx.fillText('01.31', 0, 6);
    ctx.font = `900 15px ${LATIN}`;
    ctx.fillText('NIPPON BUDOKAN', 0, -30);
    ctx.fillText('LIVE 2027', 0, 40);
    ctx.restore();
    const logo = await logoImage(ACCENT);
    const [lx, ly] = at(0.79, 0.5);
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(0.1);
    ctx.fillStyle = '#0b0b0b';
    ctx.fillRect(-128, -50, 256, 100);
    ctx.drawImage(logo, -108, -108 / LOGO_ASPECT, 216, 216 / LOGO_ASPECT);
    ctx.restore();
    const map = tex(c);
    const decal = new THREE.Mesh(
      new THREE.CylinderGeometry(rAt(y1), rAt(y0), y1 - y0, 160, 1, true),
      new THREE.MeshPhysicalMaterial({ map, transparent: true, alphaTest: 0.02, roughness: 0.55, clearcoat: 0.15, clearcoatRoughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 })
    );
    decal.position.y = (y0 + y1) / 2;
    decal.receiveShadow = true;
    machine.add(decal);
  }

  // 取り出し口
  const chute = new THREE.Mesh(new RoundedBoxGeometry(0.58, 0.48, 0.3, 6, 0.05), M.brushed);
  chute.position.set(0, 0.36, 0.92);
  chute.castShadow = true;
  machine.add(chute);
  const hole = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.34, 0.02, 4, 0.06), M.hole);
  hole.position.set(0, 0.36, 1.065);
  machine.add(hole);
  return dome;
}

// ---------------------------------------------------------------- カプセル
// ---- 武道館 KV を使ったラベル（紙のシール。カプセル・本体・カードで共通）
let KV_IMG = null;
const KV_PART = {
  poster: [0, 0, 1, 1], // ポスターまるごと
  title: [0, 0.015, 1, 0.2], // Ayumu Imazu / 日本武道館 / NIPPON BUDOKAN
  date: [0, 0.895, 1, 0.995], // 2027.01.31
  skyline: [0, 0.66, 1, 0.885], // 地平線の空と街並み（人物の足より下、日付より上）
};
function kvPart(kind) {
  const [x0, y0, x1, y1] = KV_PART[kind];
  const w = KV_IMG.width, h = KV_IMG.height;
  return [x0 * w, y0 * h, (x1 - x0) * w, (y1 - y0) * h];
}
function kvAspect(kind) {
  const [, , sw, sh] = kvPart(kind);
  return sw / sh;
}
// 紙のシールを1枚描く。masks（[ctx, 色] の配列）にはシールの形を塗る（つや・粗さのマップ用）
function drawLabel(ctx, kind, cx, cy, w, h, rot = 0, { masks = [], border = 0.06 } = {}) {
  const b = Math.min(w, h) * border;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; // 縁の影
  ctx.fillRect(-w / 2 + 2, -h / 2 + 3, w, h);
  ctx.fillStyle = '#f3f2ed';
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.drawImage(KV_IMG, ...kvPart(kind), -w / 2 + b, -h / 2 + b, w - 2 * b, h - 2 * b);
  // 印刷のかすれ
  ctx.globalAlpha = 0.18;
  for (let i = 0; i < (w * h) / 120; i++) {
    ctx.fillStyle = Math.random() < 0.5 ? '#fff' : '#000';
    ctx.fillRect(-w / 2 + Math.random() * w, -h / 2 + Math.random() * h, 1.2, 1.2);
  }
  ctx.restore();
  for (const [m, color] of masks) {
    m.save();
    m.translate(cx, cy);
    m.rotate(rot);
    m.fillStyle = color;
    m.fillRect(-w / 2, -h / 2, w, h);
    m.restore();
  }
}
function drawBarcode(ctx, x, y, w, h, masks = []) {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#111';
  for (let i = 0, bx = x + w * 0.08; bx < x + w * 0.92; i++) {
    const bw = 1 + ((i * 7) % 3);
    ctx.fillRect(bx, y + h * 0.12, bw, h * 0.6);
    bx += bw + 2;
  }
  ctx.font = `700 ${Math.round(h * 0.16)}px ${LATIN}`;
  ctx.fillText('0131 BUDOKAN', x + w * 0.08, y + h * 0.9);
  for (const [m, color] of masks) {
    m.fillStyle = color;
    m.fillRect(x, y, w, h);
  }
}

// カプセルの上半分。球の UV は緯度で横に伸びるので、横幅を 1/sin(緯度) で補正して描く
const CAP_R = 0.16;
async function capsuleTopTexture(bg, ink, labels = [], plasticRough = 0.16) {
  const W = 1024, Hh = 512;
  const [c, ctx] = canvas(W, Hh);
  // clearcoatMap（R）: 白 = 塗装のつや、黒 = 紙。roughnessMap（G）: プラスチックと紙の粗さ
  const [cc, cctx] = canvas(W, Hh);
  const [rc, rctx] = canvas(W, Hh);
  const g = (v) => `rgb(${Math.round(v * 255)},${Math.round(v * 255)},${Math.round(v * 255)})`;
  cctx.fillStyle = '#fff';
  cctx.fillRect(0, 0, W, Hh);
  rctx.fillStyle = g(plasticRough);
  rctx.fillRect(0, 0, W, Hh);
  const masks = [[cctx, '#000'], [rctx, g(0.62)]];
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, Hh);
  const px = (u, v, physW, physH) => {
    const lat = Math.sin(((1 - v) * Math.PI) / 2);
    return [u * W, (1 - v) * Hh, (physW / (2 * Math.PI * lat)) * W, (physH / (Math.PI / 2)) * Hh];
  };
  const logo = await logoImage(ink);
  for (const u of [0.25, 0.75]) {
    const [x, y, w, h] = px(u, 0.36, 0.36 * LOGO_ASPECT, 0.36);
    ctx.drawImage(logo, x - w / 2, y - h / 2, w, h);
  }
  // 赤道寄りの細い文字帯
  ctx.fillStyle = ink;
  ctx.font = `900 22px ${LATIN}`;
  ctx.textBaseline = 'middle';
  const band = `${SKIN.artist.toUpperCase()}  LIVE 2027  ${SKIN.titleEn}  ${SKIN.date}   `;
  for (let x = 0; x < W; x += ctx.measureText(band).width) ctx.fillText(band, x, Hh - 34);
  ctx.fillRect(0, Hh - 14, W, 3);
  // KV のラベル（ロゴの間の側面 2 か所）
  labels.forEach((kind, i) => {
    const u = i === 0 ? 0.5 : 0.0;
    const h = kind === 'poster' ? 0.62 : 0.3;
    const [x, y, w, hh] = px(u, kind === 'poster' ? 0.5 : 0.42, h * kvAspect(kind), h);
    for (const xx of u === 0 ? [x, x + W] : [x]) drawLabel(ctx, kind, xx, y, w, hh, (i ? 1 : -1) * 0.06, { masks });
  });
  if (labels.includes('date')) {
    const [x, y, w, h] = px(0.62, 0.18, 0.5, 0.2);
    drawBarcode(ctx, x - w / 2, y - h / 2, w, h, masks);
  }
  return { map: tex(c), clearcoatMap: tex(cc, false), roughnessMap: tex(rc, false) };
}

const capsuleMats = {};
async function buildCapsuleMaterials() {
  const phys = (o) => new THREE.MeshPhysicalMaterial({ roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide, ...o });
  // ラベルの部分だけ紙の質感（clearcoatMap で塗装を抜き、roughnessMap でつや消しに）
  const printed = async (bg, ink, labels, o = {}) =>
    phys({ ...(await capsuleTopTexture(bg, ink, labels, o.roughness ?? 0.16)), ...o, roughness: 1 });
  capsuleMats.top = {
    lime: await printed(ACCENT, '#0b0b0b', ['title', 'date']),
    black: await printed('#111111', ACCENT, ['date', 'title']),
    white: await printed('#f0efea', '#0b0b0b', ['date', 'title']),
    chrome: await printed('#d8d8d8', '#0b0b0b', ['title', 'date'], { metalness: 1, roughness: 0.1 }),
    gold: await printed('#f3cf5c', '#0b0b0b', ['title', 'date'], { metalness: 1, roughness: 0.14 }),
    flame: await printed('#ff4a1c', '#1a0503', ['title', 'date'], { metalness: 1, roughness: 0.14 }), // A賞
  };
  capsuleMats.bottom = {
    white: phys({ color: '#efeee9' }),
    black: phys({ color: '#141414' }),
    smoke: phys({ color: '#3a3b3d', roughness: 0.08 }),
    lime: phys({ color: ACCENT }),
    clear: new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, transmission: 1, thickness: 0.03, ior: 1.45, clearcoat: 1 }),
    gold: phys({ color: '#f3cf5c', metalness: 1, roughness: 0.14 }),
    flame: phys({ color: '#ff3a1a', metalness: 1, roughness: 0.14 }), // A賞
  };
  capsuleMats.seam = new THREE.MeshPhysicalMaterial({ color: '#0a0a0a', roughness: 0.4 });
}
const PILE_STYLES = [
  ['lime', 'white'], ['lime', 'black'], ['lime', 'smoke'], ['black', 'black'], ['black', 'lime'],
  ['white', 'black'], ['white', 'white'], ['chrome', 'black'], ['chrome', 'white'], ['white', 'lime'],
];
const GEO = {
  top: new THREE.SphereGeometry(CAP_R, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2),
  bottom: new THREE.SphereGeometry(CAP_R * 0.985, 48, 20, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
  lip: new THREE.CylinderGeometry(CAP_R * 1.012, CAP_R * 1.012, CAP_R * 0.16, 48, 1, true),
  seam: new THREE.TorusGeometry(CAP_R * 1.0, CAP_R * 0.035, 8, 48),
};
function makeCapsule([topKey, bottomKey], clone = false) {
  const g = new THREE.Group();
  const tm = clone ? capsuleMats.top[topKey].clone() : capsuleMats.top[topKey];
  const bm = clone ? capsuleMats.bottom[bottomKey].clone() : capsuleMats.bottom[bottomKey];
  const top = new THREE.Group();
  const t = new THREE.Mesh(GEO.top, tm);
  const lip = new THREE.Mesh(GEO.lip, tm);
  lip.position.y = CAP_R * 0.06;
  top.add(t, lip);
  const bottom = new THREE.Group();
  bottom.add(new THREE.Mesh(GEO.bottom, bm));
  const seam = new THREE.Mesh(GEO.seam, capsuleMats.seam);
  seam.rotation.x = Math.PI / 2;
  seam.position.y = -CAP_R * 0.02;
  bottom.add(seam);
  g.add(top, bottom);
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  g.userData = { top, bottom, mats: [tm, bm] };
  return g;
}

// ドームの中に積もったカプセル（簡易の押し合いで山を作る）
const pile = [];
function buildPile() {
  const N = 58;
  const minY = 1.74 + CAP_R + 0.01;
  const maxR = DOME_R - 0.05 - CAP_R;
  const ps = [];
  for (let i = 0; i < N; i++) {
    ps.push(new THREE.Vector3((Math.random() - 0.5) * 1.2, minY + Math.random() * 1.3, (Math.random() - 0.5) * 1.2));
  }
  const d = new THREE.Vector3();
  for (let it = 0; it < 500; it++) {
    for (const p of ps) p.y -= 0.006;
    for (let i = 0; i < N; i++) {
      for (let j = i + 1; j < N; j++) {
        d.subVectors(ps[j], ps[i]);
        const l = d.length();
        const min = CAP_R * 2.02;
        if (l < min && l > 1e-6) {
          d.multiplyScalar((min - l) / l / 2);
          ps[i].sub(d);
          ps[j].add(d);
        }
      }
    }
    for (const p of ps) {
      d.subVectors(p, DOME_C);
      if (d.length() > maxR) p.copy(DOME_C).addScaledVector(d.normalize(), maxR);
      if (p.y < minY) p.y = minY;
    }
  }
  ps.forEach((p, i) => {
    const c = makeCapsule(PILE_STYLES[i % PILE_STYLES.length]);
    c.position.copy(p);
    c.rotation.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
    c.userData.base = p.clone();
    c.userData.rot = c.rotation.clone();
    c.userData.phase = Math.random() * 6.28;
    machine.add(c);
    pile.push(c);
  });
}

// ---------------------------------------------------------------- 景品カード
// 景品カードの仕上げ: A = 赤〜オレンジの箔のキラカード（ラメ・光の帯・周りの星）、B = ゴールド（光る箔は文字と枠だけ）、C = グレーのつや消し
// 色の絵（map）と、箔の部分だけ白く塗ったマスク（foil）を、同じ描き方で 2 枚作る
const CARD_THEME = {
  A: { bg: '#ff4a1c', letter: '#1a0503', text: '#1a0503', frame: '#1a0503', sky: 0.28 },
  B: { bg: '#c49f4b', letter: '#f1d27a', text: '#0b0b0b', frame: '#f1d27a', sky: 0.35 },
  C: { bg: '#8e8f93', letter: '#151515', text: '#151515', frame: '#151515', sky: 0.4 },
};
const CARD_FOIL = {
  A: { bg: '#fff', letter: '#000', text: '#000', frame: '#000' }, // 地がすべて箔
  B: { bg: '#000', letter: '#fff', text: '#000', frame: '#fff' }, // 文字と枠だけ箔
};
async function cardTexture(rank, serial, foil = false) {
  const W = 1024, Hh = 1424;
  const [c, ctx] = canvas(W, Hh);
  const p = SKIN.prizes[rank];
  const theme = foil ? CARD_FOIL[rank] : CARD_THEME[rank];
  roundRect(ctx, 0, 0, W, Hh, 64);
  ctx.fillStyle = theme.bg;
  ctx.fill();
  if (!foil && rank === 'A') {
    // A: 赤〜オレンジの箔の模様を地に敷き、街並みは下へ消えるように刷る（地の模様を塗りつぶさない）
    ctx.save();
    roundRect(ctx, 0, 0, W, Hh, 64);
    ctx.clip();
    ctx.drawImage(fireCanvas(), 0, 0, W, Hh);
    const [sx, sy, sw, sh] = kvPart('skyline');
    const ph = Hh * 0.62, pw = Math.max(W, (sw / sh) * ph);
    const [lc, lctx] = canvas(W, Hh);
    lctx.filter = 'grayscale(1) contrast(1.15)';
    lctx.drawImage(KV_IMG, sx, sy, sw, sh, (W - pw) / 2, Hh * 0.04, pw, ph);
    lctx.filter = 'none';
    lctx.globalCompositeOperation = 'destination-in';
    const fadeA = lctx.createLinearGradient(0, ph * 0.62, 0, ph);
    fadeA.addColorStop(0, '#000');
    fadeA.addColorStop(1, '#0000');
    lctx.fillStyle = fadeA;
    lctx.fillRect(0, 0, W, Hh);
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = theme.sky;
    ctx.drawImage(lc, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  } else if (!foil) {
    // 武道館の空と街並みを薄く刷り込む
    ctx.save();
    roundRect(ctx, 0, 0, W, Hh, 64);
    ctx.clip();
    const [sx, sy, sw, sh] = kvPart('skyline');
    const ph = Hh * 0.62, pw = Math.max(W, (sw / sh) * ph);
    ctx.filter = 'grayscale(1) contrast(1.15)';
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = theme.sky;
    ctx.drawImage(KV_IMG, sx, sy, sw, sh, (W - pw) / 2, Hh * 0.04, pw, ph);
    ctx.filter = 'none';
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    const fade = ctx.createLinearGradient(0, ph * 0.62, 0, ph);
    fade.addColorStop(0, theme.bg + '00');
    fade.addColorStop(1, theme.bg);
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, W, Hh);
    ctx.restore();
  }
  ctx.lineWidth = 6;
  ctx.strokeStyle = theme.frame;
  roundRect(ctx, 34, 34, W - 68, Hh - 68, 40);
  ctx.stroke();
  ctx.fillStyle = theme.text;
  ctx.textBaseline = 'alphabetic';
  ctx.font = `900 30px ${LATIN}`;
  ctx.letterSpacing = '10px';
  ctx.fillText(SKIN.booth, 84, 124);
  ctx.textAlign = 'right';
  ctx.fillText(`No.${String(serial).padStart(4, '0')}`, W - 84, 124);
  ctx.textAlign = 'left';
  // 大きな等級の文字
  ctx.fillStyle = theme.letter;
  ctx.letterSpacing = '0px';
  ctx.font = `900 860px ${LATIN}`;
  ctx.textAlign = 'center';
  ctx.lineWidth = 22;
  ctx.strokeStyle = theme.bg;
  ctx.strokeText(rank, W / 2, 900);
  ctx.fillText(rank, W / 2, 900);
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.text;
  ctx.font = `900 92px ${JP}`;
  ctx.fillText(p.label, 84, 1060);
  ctx.font = `900 64px ${JP}`;
  ctx.fillText(p.name, 84, 1150);
  ctx.font = `900 26px ${LATIN}`;
  ctx.letterSpacing = '9px';
  ctx.fillText(p.en, 86, 1208);
  ctx.fillRect(84, 1250, W - 168, 4);
  const logo = await logoImage(theme.text);
  ctx.drawImage(logo, 84, 1284, 190, 190 / LOGO_ASPECT);
  ctx.textAlign = 'right';
  ctx.font = `900 24px ${LATIN}`;
  ctx.letterSpacing = '6px';
  ctx.fillText(SKIN.titleEn, W - 84, 1310);
  ctx.fillText(SKIN.date, W - 84, 1346);
  return tex(c, !foil);
}
async function cardBackTexture(rank) {
  const W = 512, Hh = 712;
  const [c, ctx] = canvas(W, Hh);
  roundRect(ctx, 0, 0, W, Hh, 32);
  ctx.fillStyle = CARD_THEME[rank].bg;
  ctx.fill();
  if (rank === 'A') {
    ctx.save();
    ctx.clip();
    ctx.drawImage(fireCanvas(), 0, 0, W, Hh);
    ctx.restore();
  }
  const logo = await logoImage(CARD_THEME[rank].text);
  ctx.drawImage(logo, W / 2 - 160, Hh / 2 - 160 / LOGO_ASPECT, 320, 320 / LOGO_ASPECT);
  return tex(c);
}
// A賞の箔の地: 赤〜オレンジ〜金が斜めの帯と波で流れる模様（一度だけ作って使い回す）
let FIRE = null;
function fireCanvas() {
  if (FIRE) return FIRE;
  const W = 384, Hh = 534;
  const [c, ctx] = canvas(W, Hh);
  const img = ctx.createImageData(W, Hh);
  // 深紅 → 赤オレンジ → オレンジ → 金 → オレンジ → 深紅（ぐるっと一周する色の輪）
  const stops = ['#e0201c', '#ff3a1a', '#ff4e1a', '#ff6a22', '#ff4e1a', '#f0301c'].map((h) => new THREE.Color(h));
  const col = new THREE.Color();
  for (let y = 0; y < Hh; y++) {
    for (let x = 0; x < W; x++) {
      const v = 0.55 * Math.sin((x * 0.9 + y) * 0.022) + 0.35 * Math.sin(x * 0.031 - y * 0.017 + Math.sin(y * 0.026) * 2.2) + (y / Hh) * 0.9 + (Math.random() - 0.5) * 0.05;
      const u = (((v * 0.55) % 1) + 1) % 1 * stops.length;
      const i0 = Math.floor(u), f = u - i0;
      col.copy(stops[i0 % stops.length]).lerp(stops[(i0 + 1) % stops.length], f * f * (3 - 2 * f));
      const i = (y * W + x) * 4;
      img.data[i] = col.r * 255;
      img.data[i + 1] = col.g * 255;
      img.data[i + 2] = col.b * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  FIRE = c;
  return c;
}
// ホロ箔の模様（斜めの細い線の格子と、ところどころの星）。繰り返して敷く
let HOLO_PAT = null;
function holoPattern() {
  if (HOLO_PAT) return HOLO_PAT;
  const N = 256;
  const [c, ctx] = canvas(N, N);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, N, N);
  ctx.strokeStyle = 'rgba(255,255,255,.32)';
  ctx.lineWidth = 1.2;
  for (let k = -N; k < 2 * N; k += 8) {
    ctx.beginPath();
    ctx.moveTo(k, 0);
    ctx.lineTo(k + N, N);
    ctx.moveTo(k + N, 0);
    ctx.lineTo(k, N);
    ctx.stroke();
  }
  const star = (x, y, r) => {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, rr = i % 2 ? r * 0.28 : r;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.fill();
  };
  ctx.fillStyle = '#fff';
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const ox = (y % 2) * 32;
    for (const dx of [-N, 0, N]) star(x * 64 + 32 + ox + dx, y * 64 + 32, 11); // 端でつながるように
  }
  HOLO_PAT = tex(c, false);
  HOLO_PAT.wrapS = HOLO_PAT.wrapT = THREE.RepeatWrapping;
  return HOLO_PAT;
}
// 演出用の時計（A賞のカードのラメ・光の帯・星のまたたきで共有）
const FX_TIME = { value: 0 };
// ホログラムの模様（干渉色の厚み）とラメの粒。A賞のカードで使う
let HOLO = null;
function holoTextures() {
  if (HOLO) return HOLO;
  const N = 512;
  const [hc, hctx] = canvas(N, N);
  const img = hctx.createImageData(N, N);
  const [gc, gctx] = canvas(N, N);
  const gl = gctx.createImageData(N, N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4;
      // 斜めの帯と、ゆるい波を重ねる（傾けると虹色が流れて見える）
      const v = 0.5 + 0.25 * Math.sin((x + y) * 0.045) + 0.2 * Math.sin(x * 0.013 - y * 0.021 + Math.sin(y * 0.02) * 2) + (Math.random() - 0.5) * 0.08;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.max(0, Math.min(255, v * 255));
      img.data[i + 3] = 255;
      // ラメ: ところどころ、つるっと光る粒（粗さを下げる）
      const r = Math.random() < 0.012 ? 0.02 : 0.38;
      gl.data[i] = gl.data[i + 1] = gl.data[i + 2] = r * 255;
      gl.data[i + 3] = 255;
    }
  }
  hctx.putImageData(img, 0, 0);
  gctx.putImageData(gl, 0, 0);
  HOLO = { thickness: tex(hc, false), glitter: tex(gc, false) };
  return HOLO;
}
function cardMaterial(rank, map, foil) {
  const common = { map, transparent: true, alphaTest: 0.5 };
  if (rank === 'A') {
    const h = holoTextures();
    const m = new THREE.MeshPhysicalMaterial({
      ...common, metalness: 0.92, metalnessMap: foil, roughness: 1, roughnessMap: h.glitter, specularIntensity: 0.5,
      clearcoat: 0.22, clearcoatRoughness: 0.06, envMapIntensity: 1.5,
      emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.2, // 暗い会場の映り込みでも赤が沈まない
    });
    // トレカのホロ箔: 見る角度とライトの向きで、虹〜赤金の反射帯と箔の模様の光り方が動く（時間では動かさない）
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uHoloPat = { value: holoPattern() };
      sh.uniforms.uThick = { value: h.thickness };
      sh.fragmentShader = sh.fragmentShader
        .replace('void main() {', 'uniform sampler2D uHoloPat;\nuniform sampler2D uThick;\nvoid main() {')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec2 uvS = vMapUv;
          float fm = texture2D( metalnessMap, vMetalnessMapUv ).g; // 箔の部分だけ（文字・ロゴは光らせない）
          vec3 N = normalize( normal );
          vec3 Vd = normalize( vViewPosition );
          vec3 L = normalize( vec3( -0.3, 0.55, 0.78 ) ); // カメラの少し上・左からの光（cardLight の向き）
          float nh = max( dot( N, normalize( Vd + L ) ), 0.0 );
          vec2 tl = ( Vd - N * dot( Vd, N ) ).xy; // 面に沿った視線の傾き。場所と、カードの傾きで変わる
          float th = texture2D( uThick, uvS * vec2( 1.0, 1.39 ) ).r;
          // 斜めの反射帯: 位置は「面に沿った視線の傾き＋カードの向き」で決まる。カードが傾くと帯が面の上を滑る
          vec2 ang = tl + N.xy * 0.7;
          float q = dot( ang, vec2( 0.51, 0.86 ) ) + ( th - 0.5 ) * 0.035;
          float sheen = pow( 0.5 + 0.5 * cos( q * 30.0 ), 3.0 );
          float ph = q * 4.5 + th * 0.25; // 帯の中で色が移る（虹〜赤金）
          vec3 rainbow = 0.5 + 0.5 * cos( 6.2832 * ( ph + vec3( 0.0, 0.33, 0.67 ) ) );
          rainbow.b *= 0.45; // 赤の上で桃色に寄りすぎないよう青を控える
          vec3 warm = mix( vec3( 1.0, 0.14, 0.04 ), vec3( 1.0, 0.78, 0.3 ), 0.5 + 0.5 * cos( 6.2832 * ph * 1.7 + 1.3 ) );
          vec3 holo = mix( warm, rainbow, 0.26 );
          // 箔の模様（斜めの細い線と星）: 反射帯に入った所だけ強く光る
          float pat = texture2D( uHoloPat, uvS * vec2( 4.0, 5.56 ) ).r;
          float spot = pow( nh, 30.0 ); // ライトの映り込み
          totalEmissiveRadiance += fm * holo * ( sheen * ( 0.28 + 1.5 * pat ) + spot * ( 0.3 + 1.2 * pat ) + 0.03 );
          // ラメ: 粒ごとに向きが違い、反射の角度が合った粒だけが光る（カードが傾くとまたたく）
          vec2 g = uvS * vec2( 110.0, 153.0 );
          vec2 cell = floor( g );
          vec2 f = fract( g ) - 0.5;
          float hsh = fract( sin( dot( cell, vec2( 127.1, 311.7 ) ) ) * 43758.5453 );
          float hsh2 = fract( hsh * 91.7 );
          f -= ( vec2( hsh, hsh2 ) - 0.5 ) * 0.5;
          vec2 facet = vec2( hsh, hsh2 ) - 0.5; // 粒の面の向き
          float al = 1.0 - length( ang * 4.0 - facet * 1.6 );
          float tw = pow( clamp( al, 0.0, 1.0 ), 6.0 );
          float grain = smoothstep( 0.3, 0.0, length( f ) );
          float on = step( 0.6, hsh );
          totalEmissiveRadiance += mix( vec3( 1.0, 0.5, 0.18 ), vec3( 1.0, 0.95, 0.85 ), hsh2 ) * on * tw * grain * fm * ( 1.2 + 4.0 * sheen );
        }`);
    };
    m.customProgramCacheKey = () => 'cardA-holo';
    return m;
  }
  if (rank === 'B') {
    return new THREE.MeshPhysicalMaterial({ ...common, metalness: 0.85, metalnessMap: foil, roughness: 0.38, clearcoat: 0.3, clearcoatRoughness: 0.2, envMapIntensity: 1.1 });
  }
  return new THREE.MeshPhysicalMaterial({ ...common, metalness: 0, roughness: 0.68, clearcoat: 0.12, clearcoatRoughness: 0.4 });
}
const CARD_W = 0.56, CARD_H = 0.78;
async function makeCard(rank, serial) {
  const g = new THREE.Group();
  const geo = new THREE.PlaneGeometry(CARD_W, CARD_H);
  const foil = CARD_FOIL[rank] ? await cardTexture(rank, serial, true) : null;
  const front = new THREE.Mesh(geo, cardMaterial(rank, await cardTexture(rank, serial), foil));
  // 背面: A は全面が赤オレンジの箔、B は金の紙、C はグレー
  const backFoil = rank === 'A' ? (() => {
    const [c, ctx] = canvas(8, 8);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 8, 8);
    return tex(c, false);
  })() : null;
  const back = new THREE.Mesh(geo, cardMaterial(rank === 'B' ? 'C' : rank, await cardBackTexture(rank), backFoil));
  back.rotation.y = Math.PI;
  back.position.z = -0.002;
  g.add(front, back);
  g.userData.mats = [front.material, back.material];
  if (rank === 'A') g.add(new THREE.Points(sparkGeo(), SPARK_MAT)); // 周りでまたたく星
  return g;
}

// A賞のカードの周りでまたたく星（点スプライト 1 回の描画で、重くならない）
const SPARK_N = 90;
let SPARK_GEO = null;
function sparkGeo() {
  if (SPARK_GEO) return SPARK_GEO;
  const pos = new Float32Array(SPARK_N * 3), seed = new Float32Array(SPARK_N);
  for (let i = 0; i < SPARK_N; i++) {
    // カードの縁のまわり（外側に少しはみ出す帯）に散らす。1/4 はカードの上にも乗せる
    const onCard = i % 4 === 0;
    let x, y;
    if (onCard) {
      x = (Math.random() - 0.5) * CARD_W * 0.9;
      y = (Math.random() - 0.5) * CARD_H * 0.9;
    } else {
      const side = Math.random() * 2 * (CARD_W + CARD_H);
      const out = 0.02 + Math.random() * 0.14;
      if (side < CARD_W) [x, y] = [side - CARD_W / 2, CARD_H / 2 + out];
      else if (side < 2 * CARD_W) [x, y] = [side - 1.5 * CARD_W, -CARD_H / 2 - out];
      else if (side < 2 * CARD_W + CARD_H) [x, y] = [CARD_W / 2 + out, side - 2 * CARD_W - CARD_H / 2];
      else [x, y] = [-CARD_W / 2 - out, side - 2 * CARD_W - 1.5 * CARD_H];
    }
    pos.set([x, y, onCard ? 0.012 : (Math.random() - 0.3) * 0.08], i * 3);
    seed[i] = Math.random();
  }
  SPARK_GEO = new THREE.BufferGeometry();
  SPARK_GEO.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  SPARK_GEO.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  return SPARK_GEO;
}
const SPARK_MAT = new THREE.ShaderMaterial({
  uniforms: { uTime: FX_TIME, uPx: { value: 800 } },
  vertexShader: `
    attribute float aSeed; uniform float uTime; uniform float uPx; varying float vA; varying float vS;
    void main(){
      float t = uTime * (0.7 + aSeed * 1.1) + aSeed * 40.;
      vA = pow(max(0., sin(t * 1.8)), 4.);
      vS = aSeed;
      vec3 p = position + vec3(sin(t * .7), cos(t * .9), 0.) * .012;
      vec4 mv = modelViewMatrix * vec4(p, 1.);
      gl_PointSize = (0.035 + 0.06 * fract(aSeed * 7.3)) * uPx / -mv.z * (0.4 + 0.6 * vA);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `
    varying float vA; varying float vS;
    void main(){
      vec2 p = gl_PointCoord - .5; float r = length(p);
      float ray = max(0., 1. - abs(p.x) * 14.) * max(0., 1. - abs(p.y) * 2.1) + max(0., 1. - abs(p.y) * 14.) * max(0., 1. - abs(p.x) * 2.1);
      float core = exp(-r * r * 90.);
      vec3 c = mix(vec3(1., .32, .08), vec3(1., .92, .75), core);
      gl_FragColor = vec4(c * (ray * .9 + core * 1.6) * vA * (vS > .5 ? 1.8 : 1.2), 1.);
    }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
});

// ---------------------------------------------------------------- エフェクト
const rays = new THREE.Mesh(
  new THREE.PlaneGeometry(4, 4),
  new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(ACCENT) }, uI: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `
      varying vec2 vUv; uniform float uTime; uniform vec3 uColor; uniform float uI;
      void main(){
        vec2 p = vUv - .5; float r = length(p); float a = atan(p.y, p.x);
        float s = pow(abs(sin(a*9. + uTime*.35)), 14.) + .6*pow(abs(sin(a*5. - uTime*.22)), 22.);
        float fall = smoothstep(.5, .0, r);
        float core = exp(-r*9.);
        vec3 c = uColor * (s*fall*.55 + core*1.4) * uI;
        gl_FragColor = vec4(c, 1.);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  })
);
rays.visible = false;
scene.add(rays);

// 紙吹雪
const CONF_N = 520;
const confetti = new THREE.InstancedMesh(
  new THREE.PlaneGeometry(0.022, 0.034),
  new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.4, metalness: 0.35, emissive: '#222' }),
  CONF_N
);
confetti.frustumCulled = false;
confetti.visible = false;
scene.add(confetti);
const conf = Array.from({ length: CONF_N }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), alive: false }));
const CONF_COLORS = [ACCENT, ACCENT, '#ffffff', '#0b0b0b', '#c9c9c9', '#f3cf5c'].map((c) => new THREE.Color(c));
// A賞は赤〜オレンジ〜金の紙吹雪（B・C とは一目で違う色に）
const CONF_COLORS_A = ['#ff2f1a', '#ff4a1c', '#ff6a1a', '#ff8f24', '#ffb43a', '#ffd27a', '#c8101e', '#ffffff'].map((c) => new THREE.Color(c));
const dummy = new THREE.Object3D();
function burst(origin, rank) {
  const n = rank === 'A' ? CONF_N : rank === 'B' ? 260 : 200;
  confetti.visible = true;
  conf.forEach((c, i) => {
    c.alive = i < n;
    c.p.copy(origin);
    const a = Math.random() * Math.PI * 2;
    const up = 1.6 + Math.random() * (rank === 'A' ? 2.4 : 1.6);
    const sp = 0.4 + Math.random() * (rank === 'A' ? 1.6 : 1.0);
    c.v.set(Math.cos(a) * sp, up, Math.sin(a) * sp * 0.6 + 0.3);
    c.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    c.w.set((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18);
    const pal = rank === 'A' ? CONF_COLORS_A : CONF_COLORS;
    confetti.setColorAt(i, pal[(Math.random() * pal.length) | 0]);
  });
  confetti.instanceColor.needsUpdate = true;
}
function updateConfetti(dt) {
  if (!confetti.visible) return;
  conf.forEach((c, i) => {
    if (c.alive) {
      c.v.y -= 3.2 * dt;
      c.v.multiplyScalar(1 - 1.6 * dt);
      c.v.y = Math.max(c.v.y, -0.55); // 紙らしくゆっくり落ちる
      c.p.addScaledVector(c.v, dt);
      c.r.x += c.w.x * dt;
      c.r.y += c.w.y * dt;
      c.r.z += c.w.z * dt;
      if (c.p.y < 0.01) c.p.y = 0.01;
      dummy.position.copy(c.p);
      dummy.rotation.copy(c.r);
      dummy.scale.setScalar(1);
    } else {
      dummy.scale.setScalar(0);
    }
    dummy.updateMatrix();
    confetti.setMatrixAt(i, dummy.matrix);
  });
  confetti.instanceMatrix.needsUpdate = true;
}

// ---------------------------------------------------------------- カメラの位置
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const POSE = {
  idle: { pos: V(0, 2.6, 4.25), at: V(0, 2.42, 0) },
  handle: { pos: V(0.62, 1.0, 3.15), at: V(0, 0.64, 0.95) },
  roll: { pos: V(0.35, 0.62, 3.5) },
  reveal: { pos: V(0, 0.8, 4.1), at: V(0, 0.76, 2.05) },
};
const ROLL_FROM = V(0, 0.36, 0.78);
const ROLL_TO = V(0, CAP_R, 1.82);
const PRESENT = V(0, 0.72, 2.05);
const CARD_AT = V(0, 0.8, 2.2);

function idlePose(t) {
  const s = Math.sin(t * 0.23), c = Math.cos(t * 0.17);
  return { pos: POSE.idle.pos.clone().add(V(s * 0.28, c * 0.05, Math.abs(s) * -0.05)), at: POSE.idle.at.clone() };
}

// ---------------------------------------------------------------- 状態と演出
const body = document.body;
let state = 'idle';
let seq = null;
let forced = null;
let elapsed = 0;
const camPos = new THREE.Vector3();
const camAt = new THREE.Vector3();

function setState(s) {
  state = s;
  body.dataset.state = s;
}

let starting = false;
async function start() {
  if (starting) return;
  const res = lottery.draw(forced);
  forced = null;
  if (!res) {
    toast('景品がすべてなくなりました');
    return;
  }
  const isA = res.rank === 'A';
  const style = isA ? ['flame', 'flame'] : [['lime', 'black', 'white', 'chrome'][(Math.random() * 4) | 0], 'clear'];
  starting = true;
  const cap = makeCapsule(style, true);
  cap.position.copy(ROLL_FROM);
  cap.visible = false;
  scene.add(cap);
  const card = await makeCard(res.rank, res.serial);
  renderer.compile(card, camera, scene); // 開いた瞬間にシェーダーの準備で引っかからないよう、先に用意
  card.visible = false;
  scene.add(card);
  // 待ちを短く。B・C はすぐ開け、A賞だけ溜めてから開ける
  const T = { cam: 0.55, turn0: 0.15, turn1: 0.8, roll0: 0.75, roll1: 1.3, lift1: 1.8 };
  T.open = T.lift1 + (isA ? 1.7 : 0.12);
  T.done = T.open + (isA ? 0.9 : 0.65);
  seq = { t0: elapsed, res, cap, card, T, idleFrom: idlePose(elapsed), cues: new Set(), spin: Math.random() * 6, slot: cardSlot() };
  starting = false;
  setState('play'); // seq を作ってから切り替える（カードの用意を待つ間に演出が走らないように）
  rays.material.uniforms.uColor.value.set(isA ? '#ff5a1f' : res.rank === 'B' ? '#ffffff' : ACCENT);
  document.getElementById('result').classList.toggle('rank-a', isA);
  document.getElementById('rRank').textContent = res.prize.label;
  document.getElementById('rName').textContent = res.prize.name;
  document.getElementById('rEn').textContent = res.prize.en;
  document.getElementById('rNo').textContent = `No.${String(res.serial).padStart(4, '0')}`;
  alignInk();
  updateDebug();
}

function cue(name, at, t, fn) {
  if (t >= at && !seq.cues.has(name)) {
    seq.cues.add(name);
    fn();
  }
}

const q0 = new THREE.Quaternion();
const qFace = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.18, 0, 0.12));
const tmpQ = new THREE.Quaternion();

function rollPos(u, out) {
  // 取り出し口から出て、台から床へ落ち、減速しながら転がる
  const z = lerp(ROLL_FROM.z, ROLL_TO.z, E.out(u));
  const edge = 1.1;
  let y = ROLL_FROM.y;
  if (z > edge) {
    const k = (z - edge) / (ROLL_TO.z - edge);
    const fall = Math.min(1, k * 3.2);
    y = lerp(ROLL_FROM.y, CAP_R, fall * fall);
    if (fall >= 1) y = CAP_R + Math.abs(Math.sin((k - 1 / 3.2) * Math.PI * 2.2)) * 0.05 * (1 - k);
  }
  return out.set(0, y, z);
}

function updatePlay(t) {
  const { T, cap, card, res } = seq;
  const isA = res.rank === 'A';
  const pose = { pos: new THREE.Vector3(), at: new THREE.Vector3() };

  // 1. 待機 → ハンドルへ
  const e1 = E.inOut(seg(t, 0, T.cam));
  pose.pos.lerpVectors(seq.idleFrom.pos, POSE.handle.pos, e1);
  pose.at.lerpVectors(seq.idleFrom.at, POSE.handle.at, e1);
  cue('whoosh', 0, t, () => sfx.whoosh());

  // 2. ハンドルを回す・中のカプセルが揺れる
  const tu = seg(t, T.turn0, T.turn1);
  knob.rotation.z = -Math.PI * 2 * E.inOut(tu);
  cue('ratchet', T.turn0, t, () => {
    sfx.ratchet(T.turn1 - T.turn0, 12);
    sfx.rattle(T.turn1 - T.turn0);
  });
  const amp = Math.sin(Math.PI * seg(t, T.turn0, T.turn1 + 0.15)) * 0.035;
  pile.forEach((c) => {
    const ph = c.userData.phase;
    c.position.copy(c.userData.base).add(V(Math.sin(t * 31 + ph) * amp, Math.abs(Math.sin(t * 23 + ph)) * amp * 1.4, Math.cos(t * 27 + ph) * amp));
    c.rotation.set(c.userData.rot.x + Math.sin(t * 9 + ph) * amp * 6, c.userData.rot.y + Math.sin(t * 7 + ph) * amp * 6, c.userData.rot.z);
  });

  // 3. カプセルが出てくる
  const ur = seg(t, T.roll0, T.roll1);
  if (t >= T.roll0) {
    cap.visible = true;
    cue('drop', T.roll0 + 0.12, t, () => sfx.drop());
    cue('roll', T.roll0 + 0.25, t, () => sfx.roll(0.6));
  }
  if (t < T.lift1) {
    rollPos(ur, cap.position);
    const dist = cap.position.z - ROLL_FROM.z;
    cap.quaternion.setFromEuler(new THREE.Euler(dist / CAP_R + seq.spin, seq.spin * 0.3, 0.2));
  }
  if (t >= T.roll0) {
    const e = E.inOut(seg(t, T.roll0, T.roll1));
    pose.pos.lerpVectors(POSE.handle.pos, POSE.roll.pos, e);
    pose.at.lerpVectors(POSE.handle.at, cap.position, E.out(seg(t, T.roll0, T.roll0 + 0.5)));
  }

  // 4. 持ち上がって正面を向く
  if (t >= T.roll1) {
    const e = E.inOut(seg(t, T.roll1, T.lift1));
    const from = rollPos(1, new THREE.Vector3());
    cap.position.lerpVectors(from, PRESENT, e);
    cap.position.y += Math.sin(Math.PI * e) * 0.12;
    if (!seq.qEnd) seq.qEnd = cap.quaternion.clone();
    tmpQ.copy(seq.qEnd).slerp(qFace, e);
    cap.quaternion.copy(tmpQ).multiply(q0.setFromAxisAngle(V(0, 1, 0), (1 - e) * Math.PI * 2.5));
    const rollEnd = { pos: POSE.roll.pos, at: from };
    pose.pos.lerpVectors(rollEnd.pos, POSE.reveal.pos, e);
    pose.at.lerpVectors(rollEnd.at, POSE.reveal.at, e);
    cue('lift', T.roll1, t, () => sfx.whoosh());
  }

  // 5. 揺れて、光が漏れる
  if (t >= T.lift1 && t < T.open) {
    const k = seg(t, T.lift1, T.open);
    const beat = isA ? 0.35 + 0.65 * Math.pow(Math.abs(Math.sin(k * k * Math.PI * 4)), 6) : 1; // だんだん間隔が詰まる鼓動
    const s = Math.pow(k, 1.6) * (isA ? 0.26 : 0.14) * beat;
    cap.position.copy(PRESENT).add(V(Math.sin(t * 70) * s * 0.12, Math.abs(Math.sin(t * 45)) * s * 0.08, 0));
    cap.quaternion.copy(qFace).multiply(q0.setFromEuler(new THREE.Euler(0, 0, Math.sin(t * 60) * s)));
    glow.position.copy(cap.position);
    glow.intensity = Math.pow(k, 2) * (isA ? 4 * beat : 1.6) * LIGHT;
    glow.color.set(isA ? '#ff5a24' : ACCENT);
    if (isA) {
      // 開く前から光が漏れ出し、画面が少しずつ明るくなる
      rays.visible = true;
      rays.position.copy(PRESENT).add(V(0, 0, -0.3));
      rays.scale.setScalar(lerp(0.08, 0.45, E.in(k)));
      rays.material.uniforms.uI.value = 0.35 * k * k * beat;
      bloom.strength = lerp(0.3, 0.75, k * k);
    }
    cue('rattleA', T.lift1, t, () => sfx.rattle(T.open - T.lift1));
  }
  if (t >= T.lift1) {
    pose.pos.copy(POSE.reveal.pos);
    pose.at.copy(POSE.reveal.at);
    // 溜めている間はカメラが少しずつ寄り、開けたら引いてカード全体を見せる
    if (isA) pose.pos.z -= 0.45 * E.inOut(seg(t, T.lift1, T.open)) * (1 - E.inOut(seg(t, T.open, T.done)));
  }

  // 6. パカッと開く
  if (t >= T.open) {
    cue('open', T.open, t, () => {
      sfx.pop(res.rank);
      burst(PRESENT.clone().add(V(0, 0.05, 0)), res.rank);
      openShells(cap, isA);
      rays.visible = true;
      if (isA) flash('#ff7a3a');
    });
    stepShells(t);
    glow.position.copy(PRESENT);
    glow.intensity = ((isA ? 3 : 2) * Math.exp(-(t - T.open) * 4) + 0.4) * LIGHT;

    // カードがせり上がって回転しながら正面で止まる
    const kc = seg(t, T.open + 0.02, T.done);
    const ec = E.outBack(kc);
    card.visible = true;
    card.position.lerpVectors(PRESENT, CARD_AT, E.out(kc));
    card.position.y += Math.sin(elapsed * 1.3) * 0.012 * kc;
    card.scale.setScalar(Math.max(0.02, ec));
    // A賞は大きめにゆっくり傾けて、ホロの反射が面の上を動くのを見せる
    const tilt = isA ? [0.16, 0.3, 0.05] : [0.04, 0.16, 0];
    card.rotation.set(Math.sin(elapsed * 0.9) * tilt[0] * kc, (1 - E.out(kc)) * Math.PI * 4 + Math.sin(elapsed * 0.7) * tilt[1] * kc, Math.sin(elapsed * 0.5) * tilt[2] * kc);

    rays.position.copy(CARD_AT).add(V(0, 0, -0.35));
    rays.scale.setScalar(lerp(0.15, isA ? 0.85 : 0.7, E.out(seg(t, T.open, T.open + 0.8))));
    rays.material.uniforms.uI.value = (isA ? 0.55 : 0.4) * seg(t, T.open, T.open + 0.3) + 0.35 * Math.exp(-(t - T.open) * 6);
    bloom.strength = lerp(0.3, isA ? 0.75 : 0.55, Math.exp(-(t - T.open) * 4));
    // 結果を見せている間、少しずつ寄る
    const drift = seg(t, T.open, T.open + 6);
    pose.pos.add(V(Math.sin(elapsed * 0.4) * 0.08, 0, -0.25 * E.out(drift)));
    if (t >= T.done && state === 'play') setState('result');
    cardLight.intensity = 10 * LIGHT * E.out(seg(t, T.open, T.done));
    const shift = cardShift(pose.pos, seq.slot).multiplyScalar(E.inOut(seg(t, T.open, T.done + 0.4)));
    pose.pos.add(shift);
    pose.at.add(shift);
  }

  camPos.copy(pose.pos);
  camAt.copy(pose.at);
}

// 開いたカプセルの殻: 消さずに、重力・床での跳ね返り・摩擦で動かし、自然に画面の外へ出す
const GRAVITY = 7;
const shells = [];
function openShells(cap, isA) {
  const { top, bottom } = cap.userData;
  const rnd = (a) => (Math.random() - 0.5) * a;
  const make = (obj, dome, v, w) => {
    scene.attach(obj); // 見た目の位置を保ったままカプセルから切り離す
    shells.push({ obj, dome, v, w, landed: false });
  };
  // 上の殻: パカっと跳ね上がり、回りながら奥へ落ちる
  make(top, V(0, 1, 0), V(-0.35 + rnd(0.2), isA ? 2.6 : 2.2, -0.55), V(-7 + rnd(2), rnd(3), 2.5 + rnd(1)));
  // 下の殻: そのまま床へ落ちて弾む
  make(bottom, V(0, -1, 0), V(0.3 + rnd(0.15), 0.35, 0.2), V(3 + rnd(1), rnd(2), -2 + rnd(1)));
}
const _d = new THREE.Vector3();
const _q = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
function stepShells(t) {
  const dt = Math.min(1 / 20, Math.max(0, t - (seq.shellT ?? t)));
  seq.shellT = t;
  for (const sh of shells) {
    const { obj, v, w } = sh;
    v.y -= GRAVITY * dt;
    obj.position.addScaledVector(v, dt);
    _q.setFromEuler(new THREE.Euler(w.x * dt, w.y * dt, w.z * dt));
    obj.quaternion.premultiply(_q);
    // 殻のふくらみの向き（上向きなら縁で、下向きならふくらみで床に着く）
    _d.copy(sh.dome).applyQuaternion(obj.quaternion);
    const floorY = _d.y > 0 ? CAP_R * Math.sqrt(Math.max(0, 1 - _d.y * _d.y)) + 0.004 : CAP_R;
    if (obj.position.y < floorY) {
      obj.position.y = floorY;
      if (v.y < -0.4 && !sh.landed) sfx.clack(Math.min(1, -v.y / 3));
      if (v.y < -0.4) sh.landed = true;
      v.y = -v.y * 0.32; // 跳ね返り
      v.x *= 0.72;
      v.z *= 0.72;
      w.multiplyScalar(0.55);
      // 伏せる・仰向けのどちらか近いほうへ寝かせる
      _q.setFromUnitVectors(_d, _d.y > 0 ? UP : UP.clone().negate());
      obj.quaternion.premultiply(new THREE.Quaternion().slerp(_q, Math.min(1, dt * 10)));
    }
  }
}
function clearShells() {
  for (const sh of shells) scene.remove(sh.obj);
  shells.length = 0;
}

// 結果パネル（左、縦長では上）を除いた領域の中心を、画面上の位置（-1〜1）で返す
function cardSlot() {
  const r = document.getElementById('result').getBoundingClientRect();
  const W = innerWidth, H = innerHeight;
  if (camera.aspect < 1) return { nx: 0, ny: -((r.bottom + H) / 2 / H) * 2 + 1 };
  return { nx: ((r.right + W) / 2 / W) * 2 - 1, ny: 0 };
}
// その位置にカードが見えるよう、カメラ（位置と注視点）を平行にずらす量
function cardShift(pos, slot) {
  const d = pos.distanceTo(CARD_AT);
  const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  return V(-slot.nx * d * tv * camera.aspect, -slot.ny * d * tv, 0);
}

let resetT = null;
function startReset() {
  setState('reset');
  resetT = { t0: elapsed, from: { pos: camera.position.clone(), at: camAt.clone() } };
  sfx.whoosh();
}

function updateReset() {
  const t = elapsed - resetT.t0;
  const k = seg(t, 0, 1.1);
  const e = E.inOut(k);
  const to = idlePose(elapsed);
  camPos.lerpVectors(resetT.from.pos, to.pos, e);
  camAt.lerpVectors(resetT.from.at, to.at, e);
  const f = 1 - seg(t, 0, 0.45);
  seq.card.scale.setScalar(Math.max(0.001, f));
  seq.card.position.y += 0.01;
  rays.material.uniforms.uI.value *= 0.9;
  cardLight.intensity *= 0.85;
  glow.intensity *= 0.9;
  bloom.strength = lerp(bloom.strength, 0.25, 0.08);
  if (k >= 1) {
    scene.remove(seq.cap, seq.card);
    clearShells();
    seq.card.userData.mats.forEach((m) => {
      m.map.dispose();
      m.dispose();
    });
    seq.cap.userData.mats.forEach((m) => m.dispose());
    rays.visible = false;
    confetti.visible = false;
    glow.intensity = 0;
    cardLight.intensity = 0;
    knob.rotation.z = 0;
    seq = null;
    resetT = null;
    setState('idle');
    if (queued) {
      forced = queued;
      queued = null;
      start();
    }
  }
}

// ---------------------------------------------------------------- 入力
function press() {
  if (document.getElementById('bwu-gate')) return; // プロトタイプサイトのパスワード画面の間は回さない
  sfx.unlock();
  if (state === 'idle') hitPress();
  if (state === 'idle') start();
  else if (state === 'result') startReset();
}
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') {
    e.preventDefault();
    press();
  } else if (['Digit1', 'Digit2', 'Digit3'].includes(e.code)) {
    forced = 'ABC'[Number(e.code.slice(-1)) - 1];
    toast(`次の結果を ${SKIN.prizes[forced].label} に固定（デモ）`);
  } else if (e.code === 'KeyM' && SKIN.sound) {
    sfx.unlock();
    toast(sfx.toggleMute() ? '音: オフ' : '音: オン');
  } else if (e.code === 'KeyD') {
    const d = document.getElementById('debug');
    d.style.display = d.style.display === 'block' ? 'none' : 'block';
    updateDebug();
  } else if (e.code === 'KeyF') {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen();
  }
});
addEventListener('pointerdown', (e) => {
  if (!e.target.closest('a, button')) press();
});
// 右上の A/B/C: その賞で回す。結果表示中なら待機に戻してから回す
let queued = null;
// 右上の T1〜T3: 背景の文字の入れ方を切り替える（選んだものは URL と端末に残す）
function markType() {
  document.querySelectorAll('.demo.types button').forEach((b) => b.classList.toggle('on', Number(b.dataset.type) === textType));
}
document.querySelectorAll('.demo.types button').forEach((b) =>
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    b.blur();
    textType = Number(b.dataset.type);
    localStorage.setItem('gacha:type', String(textType));
    const u = new URL(location.href);
    u.searchParams.set('type', String(textType));
    history.replaceState(null, '', u);
    markType();
    rebuildBackdrop(true);
  })
);
markType();
document.querySelectorAll('.demo.prizes button').forEach((b) =>
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    b.blur();
    if (document.getElementById('bwu-gate')) return;
    sfx.unlock();
    if (state === 'idle') {
      forced = b.dataset.rank;
      hitPress();
      start();
    } else if (state === 'result') {
      queued = b.dataset.rank;
      startReset();
    }
  })
);

// START ボタンのキーを一瞬沈ませる（押した手応え）
function hitPress() {
  const el = document.getElementById('press');
  el.classList.add('hit');
  setTimeout(() => el.classList.remove('hit'), 220);
}
let toastTimer;
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.style.opacity = 1;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.style.opacity = 0), 1800);
}
function flash(color = '#fff') {
  const el = document.getElementById('flash');
  el.style.background = color;
  el.animate([{ opacity: 0.55 }, { opacity: 0 }], { duration: 450, easing: 'ease-out' });
}
function updateDebug() {
  const el = document.getElementById('debug');
  if (el.style.display !== 'block') return;
  const r = (k) => `${SKIN.prizes[k].label} 残り ${lottery.remaining(k)} / ${SKIN.prizes[k].stock}`;
  el.textContent = [r('A'), r('B'), r('C'), `回した回数 ${lottery.state.history.length}`, `A賞の確率（今） ${(lottery.probabilityA() * 100).toFixed(2)}%`, `A賞の時間帯 ${SKIN.aWindow.start}〜${SKIN.aWindow.deadline}`].join('\n');
}

// ---------------------------------------------------------------- 起動
// 書体ごとの字の左の余白を打ち消して、和文・欧文・数字の左端をそろえる
function alignInk() {
  const ctx = document.createElement('canvas').getContext('2d');
  document.querySelectorAll('[data-ink]').forEach((el) => {
    el.style.marginLeft = '0px';
    const cs = getComputedStyle(el);
    if (!el.textContent || cs.display === 'none') return;
    ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    el.style.marginLeft = `${ctx.measureText(el.textContent[0]).actualBoundingBoxLeft}px`;
  });
}
function fillText() {
  document.querySelectorAll('[data-text]').forEach((el) => (el.textContent = SKIN[el.dataset.text]));
  document.querySelectorAll('[data-logo]').forEach((el) => (el.innerHTML = LOGO_SVG));
  document.documentElement.style.setProperty('--accent', ACCENT);
}

// ?capture で開くと自動では進まず、window.__step(dt) で 1 フレームずつ進める（動画の書き出し用）
const CAPTURE = new URLSearchParams(location.search).has('capture');
const clock = new THREE.Clock();
function loop() {
  frame(Math.min(clock.getDelta(), 1 / 20));
  requestAnimationFrame(loop);
}
function frame(dt) {
  elapsed += dt;
  if (state === 'idle') {
    const p = idlePose(elapsed);
    camPos.copy(p.pos);
    camAt.copy(p.at);
    bloom.strength = lerp(bloom.strength, 0.25, 0.05);
    pile.forEach((c) => {
      c.position.lerp(c.userData.base, 0.2);
    });
  } else if (state === 'play' || state === 'result') {
    updatePlay(elapsed - seq.t0);
  } else if (state === 'reset') {
    updateReset();
  }
  if (rays.visible) rays.material.uniforms.uTime.value = elapsed;
  FX_TIME.value = elapsed;
  SPARK_MAT.uniforms.uPx.value = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  updateConfetti(dt);
  camera.position.copy(camPos);
  camera.lookAt(camAt);
  if (cardLight.intensity > 0 && seq) {
    cardLight.position.copy(camPos).add(V(0, 0.6, 0.6)); // カメラの少し上・後ろ
    cardLight.target.position.copy(seq.card.position);
  }
  composer.render(dt);
}

function wavBase64(buf) {
  const ch = buf.numberOfChannels, n = buf.length, sr = buf.sampleRate;
  const view = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const str = (o, t) => [...t].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  view.setUint32(4, 36 + n * ch * 2, true);
  str(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, ch, true);
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * ch * 2, true);
  view.setUint16(32, ch * 2, true);
  view.setUint16(34, 16, true);
  str(36, 'data');
  view.setUint32(40, n * ch * 2, true);
  const data = [...Array(ch)].map((_, c) => buf.getChannelData(c));
  for (let i = 0, o = 44; i < n; i++) for (let c = 0; c < ch; c++, o += 2) view.setInt16(o, clamp(data[c][i], -1, 1) * 32767, true);
  let bin = '';
  const bytes = new Uint8Array(view.buffer);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function init() {
  LOGO_SVG = await loadText(SKIN.assets.logo);
  KV_IMG = await loadImage(SKIN.assets.kv);
  fillText();
  await document.fonts.load('900 40px GachaJP', SKIN.titleJp);
  await document.fonts.ready;
  alignInk();
  resize();
  await Promise.all([rebuildBackdrop(), buildMachine(), buildCapsuleMaterials()]);
  buildPile();
  fireCanvas(); // A賞の箔の模様を先に作っておく
  holoPattern();
  const p = idlePose(0);
  camPos.copy(p.pos);
  camAt.copy(p.at);
  renderer.compile(scene, camera);
  if (CAPTURE) {
    window.__step = frame;
    // 動画用の音: 演出の時計に合わせてオフラインで録り、WAV（base64）で返す
    window.__audioStart = (seconds) => {
      const base = elapsed;
      sfx.useOffline(seconds, () => elapsed - base);
    };
    window.__audioWav = async () => (sfx.offline ? wavBase64(await sfx.render()) : null); // 音がオフなら null
  }
  else loop();
  setTimeout(() => body.classList.add('ready'), 150);
}
init();
window.__gacha = { lottery, press, setForced: (r) => (forced = r), scene, ground };
