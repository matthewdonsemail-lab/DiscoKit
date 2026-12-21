// The skills' cards behind the sign-in: three tilted rows sliding across, each its own way,
// drawn flat, then through a lens (cardLensShader.ts) that bends only the edges and splits
// them into an iridescent fringe. Transparent around the cards, so the brown shows through.
import * as THREE from 'three';
import { LENS_FRAG } from './cardLensShader';
import { optimized } from './img';

// The skill editor's cards (skill-editor/src/content/images/skills), as the Character sheet shows them.
const CARDS = [
  'logic', 'encyclopedia', 'rhetoric', 'drama', 'conceptualization', 'visual-calculus',
  'volition', 'inland-empire', 'empathy', 'authority', 'esprit-de-corps', 'suggestion',
  'endurance', 'pain-threshold', 'physical-instrument', 'electrochemistry', 'shivers', 'half-light',
  'hand-eye-coordination', 'perception', 'reaction-speed', 'savoir-faire', 'interfacing', 'composure',
];
// Through Next's optimizer, at about the size they're drawn: WebP or AVIF, not the 230 KB PNGs.
const cardUrl = (name: string) => optimized(`/assets/editor/images/skills/${name}.png`);

// As the rows were in CSS: cards 38% of the screen's height, the rows 12° off level.
const CARD_H = 0.38; // of the height
const CARD_GAP = 0.022;
const ROW_GAP = 0.032;
const TILT = THREE.MathUtils.degToRad(12);
// Each row: where in the deck it starts, and how fast it slides (screen heights a second; minus is leftward).
const ROWS = [
  { offset: 0, speed: -0.034 },
  { offset: 9, speed: 0.043 },
  { offset: 17, speed: -0.03 },
];
// Brighter than the picture: overexposed, before the painting burns into them.
const EXPOSURE = 1.45;
// The lens: the edges bend this much, and the colours part this much there.
const WARP = 0.06;
const SPLIT = 0.12;

export function mountCardLens(canvas: HTMLCanvasElement, onReady: () => void): () => void {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, premultipliedAlpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  // The flat rows, in screen pixels (y up).
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  const world = new THREE.Group();
  world.rotation.z = TILT;
  scene.add(world);

  const loader = new THREE.TextureLoader();
  let loaded = 0;
  const textures = CARDS.map((name) => {
    const t = loader.load(cardUrl(name), () => {
      if (++loaded === CARDS.length) onReady();
    });
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
  const materials = textures.map((map) => new THREE.MeshBasicMaterial({ map, color: new THREE.Color(EXPOSURE, EXPOSURE, EXPOSURE), toneMapped: false, transparent: true }));
  const geometry = new THREE.PlaneGeometry(1, 1);

  // Each row's cards, laid along it and wrapped round as they slide off one end.
  type Row = { group: THREE.Group; cards: THREE.Mesh[]; span: number; step: number; shift: number };
  let rows: Row[] = [];
  let size = { w: 1, h: 1 };
  const build = () => {
    for (const r of rows) world.remove(r.group);
    const { w, h } = size;
    const cardH = CARD_H * h, cardW = cardH * (368 / 512);
    const step = cardW + CARD_GAP * h;
    // Long enough to cross the screen at the tilt, with a card spare each side.
    const need = Math.hypot(w, h) * 1.15 + step * 2;
    const count = Math.ceil(need / step);
    rows = ROWS.map(({ offset }, r) => {
      const group = new THREE.Group();
      group.position.y = (1 - r) * (cardH + ROW_GAP * h);
      const cards = Array.from({ length: count }, (_, i) => {
        const card = new THREE.Mesh(geometry, materials[(i + offset) % CARDS.length]);
        card.scale.set(cardW, cardH, 1);
        group.add(card);
        return card;
      });
      world.add(group);
      return { group, cards, span: count * step, step, shift: 0 };
    });
  };

  // The lens pass: the rows drawn to a texture, then bent on the way to the screen.
  const target = new THREE.WebGLRenderTarget(1, 1, { colorSpace: THREE.SRGBColorSpace });
  const lensUniforms = { tScene: { value: target.texture }, uRes: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 }, uWarp: { value: WARP }, uSplit: { value: SPLIT } };
  const lens = new THREE.ShaderMaterial({
    uniforms: lensUniforms,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: LENS_FRAG,
    transparent: true,
  });
  const lensScene = new THREE.Scene();
  lensScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lens));
  const lensCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || (w === size.w && h === size.h)) return;
    size = { w, h };
    renderer.setSize(w, h, false);
    const ratio = renderer.getPixelRatio();
    target.setSize(Math.round(w * ratio), Math.round(h * ratio));
    lensUniforms.uRes.value.set(w, h);
    Object.assign(camera, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 });
    camera.updateProjectionMatrix();
    build();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let frame = 0;
  let last = performance.now();
  const tick = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    lensUniforms.uTime.value = now / 1000;
    rows.forEach((row, r) => {
      if (!still) row.shift += ROWS[r].speed * size.h * dt;
      row.cards.forEach((card, i) => {
        // Wrapped into [-span/2, span/2): a card leaving one end comes back at the other.
        const x = (((i * row.step + row.shift) % row.span) + row.span) % row.span;
        card.position.x = x - row.span / 2;
      });
    });
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.clear();
    renderer.render(lensScene, lensCamera);
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    geometry.dispose();
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
    target.dispose();
    lens.dispose();
    renderer.dispose();
  };
}
