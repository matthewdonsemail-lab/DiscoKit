// The check result haze: a full-screen WebGL layer over everything, added as light
// (screen blend). Shape, colour and timing measured from the reference video with numpy
// (see checkfxShader). It flashes, hazes, then settles into a tint along the bottom that
// fades out slowly, gone by ~11 s; a new pick (clearTint) fades what's left over 0.6 s.
// mountCheckFx(canvas) gives it its canvas (the CheckFx component).
import { CHECK_VERT, CHECK_FRAG } from './checkfxShader';

const COLORS = {
  win: { a: [0.09, 0.42, 0.26], b: [0.35, 1.0, 0.87] },
  lose: { a: [0.46, 0.14, 0.03], b: [1.0, 0.56, 0.2] },
};

type Loc = Record<'rest' | 'res' | 't' | 'a' | 'b', WebGLUniformLocation | null>;
let canvas: HTMLCanvasElement | null = null;
let gl: WebGLRenderingContext | null = null;
let loc: Loc | null = null;
let raf = 0;
let fadeFrom: number | null = null;

export function mountCheckFx(el: HTMLCanvasElement): () => void {
  canvas = el;
  gl = el.getContext('webgl', { premultipliedAlpha: true, alpha: true });
  if (gl) {
    const g = gl;
    const sh = (type: number, src: string) => {
      const s = g.createShader(type)!;
      g.shaderSource(s, src);
      g.compileShader(s);
      if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    const prog = g.createProgram()!;
    g.attachShader(prog, sh(g.VERTEX_SHADER, CHECK_VERT));
    g.attachShader(prog, sh(g.FRAGMENT_SHADER, CHECK_FRAG));
    g.linkProgram(prog);
    g.useProgram(prog);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    const p = g.getAttribLocation(prog, 'p');
    g.enableVertexAttribArray(p);
    g.vertexAttribPointer(p, 2, g.FLOAT, false, 0, 0);
    loc = { rest: g.getUniformLocation(prog, 'rest'), res: g.getUniformLocation(prog, 'res'), t: g.getUniformLocation(prog, 't'), a: g.getUniformLocation(prog, 'colA'), b: g.getUniformLocation(prog, 'colB') };
  }
  return () => {
    cancelAnimationFrame(raf);
    canvas = null;
    gl = null;
    loc = null;
  };
}

// The haze for a result. false when there's no WebGL (the caller falls back).
export function burst(success = true, freezeAt: number | null = null): boolean {
  if (!canvas || !gl || !loc) return false;
  const g = gl, c = canvas, l = loc;
  cancelAnimationFrame(raf);
  fadeFrom = null;
  const scale = Math.min(devicePixelRatio, 2) * 0.5; // half resolution: soft glow, light on the GPU
  c.width = Math.round(innerWidth * scale);
  c.height = Math.round(innerHeight * scale);
  g.viewport(0, 0, c.width, c.height);
  const col = COLORS[success ? 'win' : 'lose'];
  g.uniform2f(l.res, c.width, c.height);
  g.uniform3fv(l.a, col.a);
  g.uniform3fv(l.b, col.b);
  c.style.display = 'block';
  const start = performance.now();
  const ss = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  const frame = (now: number) => {
    const t = freezeAt ?? (now - start) / 1000;
    // The tint along the bottom swells in as the haze thins, then fades out slowly.
    let rest = ss(1.0, 2.6, t) * (1 - ss(4.0, 11.0, t));
    const hide = () => { g.clear(g.COLOR_BUFFER_BIT); c.style.display = 'none'; };
    if (freezeAt == null && t > 11.2 && fadeFrom == null) return hide();
    if (fadeFrom != null) {
      const k = Math.min(1, (now - fadeFrom) / 600);
      rest *= 1 - k;
      if (k >= 1) return hide();
    }
    g.uniform1f(l.t, t);
    g.uniform1f(l.rest, rest);
    g.drawArrays(g.TRIANGLES, 0, 3);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return true;
}

// Fade the haze and tint out (a new pick).
export function clearTint() {
  if (canvas && canvas.style.display !== 'none' && fadeFrom == null) fadeFrom = performance.now();
}
