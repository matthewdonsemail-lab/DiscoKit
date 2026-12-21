// The check haze's shaders, as they were in discoelysiumgame/checkfx.js.
export const CHECK_VERT = `attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;
export const CHECK_FRAG = `
precision highp float;
uniform vec2 res;
uniform float t;      // seconds since the burst started
uniform vec3 colA;    // body of the haze
uniform vec3 colB;    // its bright highlights and the bokeh
uniform float rest;   // 0..1: the settled tint along the bottom, behind the column

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
  return v;
}

void main() {
  vec2 uv = gl_FragCoord.xy / res;            // 0,0 bottom-left
  vec2 q = vec2(uv.x * res.x / res.y, uv.y);   // square units for the noise

  // Envelope: up in a frame, then the measured exponential fade.
  float env = smoothstep(0.0, 0.06, t) * exp(-max(t - 0.06, 0.0) / 1.5); // slow fade, never a cut

  // Where the light is. r: distance from the bottom-right corner in screen units.
  float r = length(vec2(1.0 - uv.x, uv.y));
  float corner = 1.0 - smoothstep(0.42, 0.82, r);                 // flat to ~0.5, gone by ~0.8
  float band = (1.0 - smoothstep(0.0, 0.26, uv.y)) * smoothstep(0.02, 0.3, uv.x) * 0.75;
  float plumeLife = exp(-t / 0.55);                               // the plume thins first
  float plume = (1.0 - smoothstep(0.0, 0.16, 1.0 - uv.x)) * (1.0 - smoothstep(0.2, 0.62, uv.y)) * 0.8 * plumeLife;
  float bl = (1.0 - smoothstep(0.0, 0.2, uv.y)) * (1.0 - smoothstep(0.0, 0.45, uv.x)) * 0.45
           * (0.6 + 0.4 * smoothstep(0.3, 1.6, t));               // bottom-left lingers
  float mask = clamp(max(max(corner, band), max(plume, bl)), 0.0, 1.0);

  // Smoke texture modulates the glow; it never punches holes in it.
  vec2 drift = vec2(0.04 * t, -0.18 * t);
  float w = fbm(q * 1.8 + drift);
  float smoke = fbm(q * 2.6 + vec2(w * 1.4, w * 0.7) + drift * 1.5);
  float body = mask * (0.62 + 0.55 * (smoke - 0.5));
  float hi = mask * smoothstep(0.55, 0.9, smoke);

  vec3 col = colA * body + colB * hi * 0.55;

  // Bokeh: soft cyan discs with brighter rims, mostly in the corner, drifting up.
  vec3 bok = vec3(0.0);
  for (int k = 0; k < 2; k++) {
    float s = k == 0 ? 6.0 : 11.0;
    vec2 g = q * s + vec2(0.0, -t * (0.35 + float(k) * 0.3) * s * 0.1);
    vec2 cell = floor(g);
    vec2 f = fract(g) - 0.5;
    float h = hash(cell + float(k) * 17.0);
    if (h > 0.7) {
      vec2 off = vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5;
      float rad = 0.14 + 0.22 * hash(cell + 1.3);
      float d = length(f - off * 0.5);
      float disc = smoothstep(rad, rad * 0.7, d) * (0.55 + 0.45 * smoothstep(rad * 0.6, rad * 0.95, d));
      bok += colB * disc * (0.4 + 0.6 * h);
    }
  }
  col += bok * 0.5 * corner;

  vec3 outc = col * env;

  // The light-bulb flash: a bright pop the instant the check lands, gone in ~0.15 s.
  float flash = smoothstep(0.0, 0.02, t) * exp(-t / 0.07);
  outc += (colB * (0.35 + 0.65 * corner) + vec3(0.22)) * flash;

  // Afterwards the haze settles into a tint floating along the bottom of the scene,
  // slow and wavy, with film grain, and stays until the next pick.
  float rt = 0.06 * t;
  float wave = fbm(q * 1.3 + vec2(rt, -rt * 0.6) + fbm(q * 0.8 - rt) * 1.2);
  float low = (1.0 - smoothstep(0.0, 0.42, uv.y - (wave - 0.5) * 0.18)) * (0.55 + 0.45 * smoothstep(0.1, 1.0, uv.x));
  float grain = hash(gl_FragCoord.xy + fract(t * 23.0) * 91.7) - 0.5;
  vec3 tint = colA * low * (0.5 + 0.7 * wave) * 0.95 + vec3(grain) * 0.09 * low;
  outc += max(tint, 0.0) * rest;

  gl_FragColor = vec4(outc, max(max(outc.r, outc.g), outc.b));
}`;
