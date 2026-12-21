// The check result haze: a full-screen WebGL layer over everything, added as light
// (screen blend). Its shape, colour and timing are measured from the reference
// video with numpy (references/skill-checks-beats/success): the light the haze adds
// over a clean frame of the same shot.
//   - Full strength within a frame (0.05 s), then fades with a ~0.9 s time constant:
//     half by 0.7 s, a quarter by 1.3 s, nearly gone by 2.5 s.
//   - A continuous glow filling the bottom-right quadrant: flat out to ~0.5 of the
//     screen diagonal from the corner, falling to nothing by ~0.8; a smoke band along
//     the whole bottom edge; a plume up the right edge, which thins out first, while
//     the bottom-left part lingers longest.
//   - Colour of the added light: mean rgb(36,255,155) scaled, highlights rgb(88,255,223),
//     peaking around rgb(35,103,90) added. A failure is the same haze in orange.
// burst() returns false when WebGL isn't available, so the caller can fall back.

import { FRAG, VERT } from './shaders/checkfx.ts';
import { smoothstep } from '../utils/math.ts';

type Vec3 = [number, number, number];

// Added-light colours (0-1). Success from the measurement; failure the game's orange.
const COLORS: Record<'win' | 'lose', { a: Vec3; b: Vec3 }> = {
  win: { a: [0.09, 0.42, 0.26], b: [0.35, 1.0, 0.87] },
  lose: { a: [0.46, 0.14, 0.03], b: [1.0, 0.56, 0.2] },
};

interface Haze {
  gl: WebGLRenderingContext;
  canvas: HTMLCanvasElement;
  loc: Record<'rest' | 'res' | 't' | 'a' | 'b', WebGLUniformLocation | null>;
}
let haze: Haze | null = null;
let canvas: HTMLCanvasElement | null = null;
let raf = 0;

// Make the canvas and the program, once. Null when WebGL isn't available.
function setup(): Haze | null {
  canvas = document.createElement('canvas');
  canvas.id = 'checkfx';
  Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', zIndex: '5', pointerEvents: 'none', mixBlendMode: 'screen', display: 'none' });
  document.body.appendChild(canvas);
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true });
  if (!gl) return null;
  const sh = (type: GLenum, src: string) => {
    const s = gl.createShader(type);
    if (!s) throw new Error('createShader failed');
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader failed');
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  const loc = { rest: gl.getUniformLocation(prog, 'rest'), res: gl.getUniformLocation(prog, 'res'), t: gl.getUniformLocation(prog, 't'), a: gl.getUniformLocation(prog, 'colA'), b: gl.getUniformLocation(prog, 'colB') };
  return { gl, canvas, loc };
}

// The burst plays over everything and fades slowly: the haze over ~1.5 s, then a tint
// along the bottom that swells in and fades out by ~11 s. A new pick (clearTint)
// fades whatever is left over 0.6 s.
// freezeAt: hold at that many seconds, for checking a frame; normally unset.
let fadeFrom: number | null = null;
export function burst(success = true, freezeAt: number | null = null): boolean {
  try {
    haze ??= setup();
    if (!haze) return false;
  } catch {
    return false;
  }
  const { gl, canvas, loc } = haze;
  cancelAnimationFrame(raf);
  fadeFrom = null;
  const scale = Math.min(devicePixelRatio, 2) * 0.5; // half resolution: soft glow, light on the GPU
  canvas.width = Math.round(innerWidth * scale);
  canvas.height = Math.round(innerHeight * scale);
  gl.viewport(0, 0, canvas.width, canvas.height);
  const c = COLORS[success ? 'win' : 'lose'];
  gl.uniform2f(loc.res, canvas.width, canvas.height);
  gl.uniform3fv(loc.a, c.a);
  gl.uniform3fv(loc.b, c.b);
  canvas.style.zIndex = '5';
  canvas.style.opacity = '1';
  canvas.style.display = 'block';
  const start = performance.now();
  const frame = (now: number) => {
    const t = freezeAt ?? (now - start) / 1000;
    // The tint along the bottom swells in as the haze thins, then fades out slowly, gone by ~11 s.
    let rest = smoothstep(1.0, 2.6, t) * (1 - smoothstep(4.0, 11.0, t));
    if (freezeAt == null && t > 11.2 && fadeFrom == null) { gl.clear(gl.COLOR_BUFFER_BIT); canvas.style.display = 'none'; return; }
    if (fadeFrom != null) {
      const k = Math.min(1, (now - fadeFrom) / 600);
      rest *= 1 - k;
      if (k >= 1) { gl.clear(gl.COLOR_BUFFER_BIT); canvas.style.display = 'none'; return; }
    }
    gl.uniform1f(loc.t, t);
    gl.uniform1f(loc.rest, rest);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return true;
}

// Fade the settled tint out (and the burst, if it's still going).
export function clearTint() {
  if (canvas && canvas.style.display !== 'none' && fadeFrom == null) fadeFrom = performance.now();
}
