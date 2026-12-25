// The painting's shaders: the look is discoelysiumgame/prism.js's, split into passes so that
// each thing is worked out only as finely as it can be seen (prismPasses.ts runs them):
//   FIELD_FRAG  the smooth noise: the glass's slope, each layer's drag, the films. Small, every frame.
//   GLOW_FRAG   each layer's blurred light, and the haze. Small, every frame.
//   GRIT_FRAG   the still grit that breaks up the layers' edges. Full size, once per window size.
//   PRISM_FRAG  the portraits through all of that. Full size, every frame.

// The value noise everything smooth is made of.
const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.07 + 5.3; a *= 0.5; } return s; }
`;

// Where a layer sits: each has its place, and barely leaves it. What moves it is the swell. The
// same for every pixel, so the corners work it out and hand it on.
export const PRISM_VERT = /* glsl */ `
  varying vec2 vUv;
  flat varying vec4 vTurn[3]; // cos and sin of the turn, over the zoom; how far it's swollen
  flat varying vec2 vPan[3];
  uniform float uTime;
  uniform float uSwell;
  uniform vec4 uSound; // what's playing: the music's beat, body and air, and the room
  uniform vec2 uRes;
  uniform float uMedia[3]; // 1: this layer is a picture, video or sound that turned up (prismMedia.ts)
  uniform float uBorn[3];
  uniform float uClear; // the middle of what the text leaves clear, from the window's middle, in heights
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
    for (int n = 0; n < 3; n++) {
      float i = float(n);
      // Depth: nearer layers (higher i) move faster, like parallax.
      float t = uTime * (0.7 + i * 0.35);
      float a = sin(i * 2.1) * 0.3 + sin(t * 0.03 + i * 2.1) * 0.05;
      // Big: the portraits fill the frame.
      // The swell, the nearest layer most, with only a touch of the beat; and a faint breath of its own.
      vTurn[n].zw = vec2(uSwell * (0.15 + 0.04 * i) + uSound.x * 0.012 + 0.012 * (1.0 + sin(uTime * 0.5 + i * 2.1)), 0.0);
      // Its place in the frame, and a slight sway.
      // One that turned up is seen nearly whole, where the text leaves it room; it comes in
      // swollen and settles, then breathes deeper than a portrait does.
      float big = mix(2.7 + 0.05 * sin(t * 0.025 + i * 1.3), 1.25, uMedia[n]);
      vTurn[n].xy = mix(vec2(cos(a), sin(a)), vec2(cos(a * 0.15), sin(a * 0.15)), uMedia[n]) / big;
      vPan[n] = vec2(0.1 * (i - 1.0) * (1.0 - uMedia[n]) + 0.03 * sin(t * 0.021 + i * 4.0), (n == 1 ? -0.05 : 0.035) * (1.0 - uMedia[n]) + 0.02 * cos(t * 0.017 + i * 1.7));
      vPan[n].x -= uMedia[n] * uClear / big;
      float landed = max(0.0, uTime - uBorn[n]);
      vTurn[n].z += uMedia[n] * (0.1 + 0.08 * sin(landed * 0.8) + 0.45 * exp(-landed * 0.7));
    }
  }
`;
const PLACE = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  flat varying vec4 vTurn[3];
  flat varying vec2 vPan[3];
  uniform float uTime;
  uniform vec2 uRes;
  vec2 place(vec2 uv, int n) {
    vec2 p = uv - 0.5;
    p.x *= uRes.x / uRes.y;
    vec2 t = vTurn[n].xy;
    vec2 q = vec2(t.x * p.x + t.y * p.y, t.x * p.y - t.y * p.x) + vPan[n];
    return q * (1.0 - vTurn[n].z * exp(-dot(q, q) * 8.0)); // it swells from the middle of the picture; its edges stay put
  }
`;
const TAP = /* glsl */ `
  // A layer's picture at uv, dragged by drift.
  vec3 tap(sampler2D tex, float i, float aspect, vec2 drift, vec2 uv) {
    vec2 m = place(uv, int(i)) + drift;
    m.x /= aspect;
    m += vec2(0.5, 0.47);
    // The picture's border fades out gradually over its outer quarter, never a hard cut.
    float edge = smoothstep(0.0, 0.28, m.x) * smoothstep(1.0, 0.72, m.x) * smoothstep(0.0, 0.28, m.y) * smoothstep(1.0, 0.72, m.y);
    return texture2D(tex, m).rgb * edge;
  }
`;

export const FIELD_FRAG = /* glsl */ `
  layout(location = 0) out highp vec4 outField0; // the glass's slope, layer 0's drag
  layout(location = 1) out highp vec4 outField1; // layers 1 and 2's drag
  layout(location = 2) out highp vec4 outField2; // the two films' thickness, the grade's edge and blotches
  ${PLACE}
  uniform float uEnergy;
  uniform vec4 uSound;
  ${NOISE}
  // The glass: a smooth, slowly churning surface, warped by turbulence and
  // folded into a few soft prism faces. Its slope bends whatever is behind it.
  float surface(vec2 p) {
    float t = uTime;
    vec2 w = vec2(fbm(p * 0.7 + vec2(t * 0.014, 0.0)), fbm(p * 0.7 + vec2(4.1, -t * 0.012)));
    float h = fbm(p * 0.9 + w * 0.7 + t * 0.006);
    h += 0.12 * sin(p.x * 2.2 + t * 0.09 + w.y * 3.0) + 0.1 * sin(p.y * 1.7 - t * 0.07 + w.x * 3.0);
    // Prism faces: two soft ridges, rounded so the cuts bend light without hard lines.
    vec2 q = mat2(0.8, -0.6, 0.6, 0.8) * p;
    h += 0.22 * smoothstep(0.0, 1.0, abs(fract(q.x * 0.55 + t * 0.004) - 0.5) * 2.0);
    h += 0.16 * smoothstep(0.0, 1.0, abs(fract(q.y * 0.45 - t * 0.003) - 0.5) * 2.0);
    return h;
  }
  vec2 glass(vec2 uv) {
    vec2 p = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0) * 2.0;
    float e = 0.02;
    vec2 n = vec2(surface(p + vec2(e, 0.0)) - surface(p - vec2(e, 0.0)), surface(p + vec2(0.0, e)) - surface(p - vec2(0.0, e))) / (2.0 * e);
    return n * (0.7 + uEnergy * 0.4); // gentle; the voice and pulses don't ripple it
  }
  // Smoky drag: the paint smears along a slowly turning direction.
  vec2 drag(int n) {
    float i = float(n);
    vec2 p = place(vUv, n);
    float ang = fbm(p * 1.6 + i * 7.0 + uTime * 0.008) * 6.2831;
    return vec2(cos(ang), sin(ang)) * (fbm(p * 3.0 + uTime * 0.012 + i) - 0.5) * 0.06 * (1.0 + uSound.y * 0.25); // a little further, the fuller the music
  }
  // The grade's noise (prismGrade.ts): its own, so the heat's patch keeps its shape.
  float gradeHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float gradeNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(gradeHash(i), gradeHash(i + vec2(1, 0)), u.x), mix(gradeHash(i + vec2(0, 1)), gradeHash(i + vec2(1, 1)), u.x), u.y);
  }
  float gradeFbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * gradeNoise(p); p *= 2.03; a *= 0.5; } return v; }
  void main() {
    outField0 = vec4(glass(vUv), drag(0));
    outField1 = vec4(drag(1), drag(2));
    float t = uTime * 0.04;
    outField2 = vec4(
      fbm(vUv * 3.0 + vec2(uTime * 0.02, -uTime * 0.015)),
      fbm(vUv * 2.2 + vec2(-uTime * 0.017, uTime * 0.012)),
      gradeFbm(vUv * 3.2 + vec2(t, -t * 0.7)) * 0.55 + gradeFbm(vUv * 9.0 - t) * 0.18,
      gradeFbm(vUv * 5.0 + vec2(-t * 1.3, t)));
  }
`;

export const GLOW_FRAG = /* glsl */ `
  layout(location = 0) out highp vec4 outGlow0; // layer 0's glow, and the haze
  layout(location = 1) out highp vec4 outGlow1;
  layout(location = 2) out highp vec4 outGlow2;
  ${PLACE}
  uniform sampler2D uTex0, uTex1, uTex2, tField0, tField1;
  uniform float uAspect[3];
  ${NOISE}
  ${TAP}
  // The layer blurred on a ring, so bright paint bleeds light around itself.
  vec3 glow(sampler2D tex, float i, float aspect, vec2 drift, vec2 slope) {
    vec3 sum = vec3(0.0);
    // Offset and drifting, like a light leak: the glow sits a little off its paint.
    vec2 off = vec2(sin(uTime * 0.07 + i * 2.0), cos(uTime * 0.053 + i * 1.3)) * 0.03;
    for (int k = 0; k < 6; k++) {
      float a = float(k) * 1.0472 + i;
      sum += tap(tex, i, aspect, drift, vUv + off + slope * 0.015 + vec2(cos(a), sin(a)) * 0.04);
    }
    return sum / 6.0;
  }
  void main() {
    vec4 f0 = texture2D(tField0, vUv), f1 = texture2D(tField1, vUv);
    float haze = fbm(vUv * vec2(2.5, 3.5) + vec2(uTime * 0.01, -uTime * 0.025));
    outGlow0 = vec4(glow(uTex0, 0.0, uAspect[0], f0.zw, f0.xy), haze);
    outGlow1 = vec4(glow(uTex1, 1.0, uAspect[1], f1.xy, f0.xy), 1.0);
    outGlow2 = vec4(glow(uTex2, 2.0, uAspect[2], f1.zw, f0.xy), 1.0);
  }
`;

export const GRIT_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform vec2 uRes;
  ${NOISE}
  float grit(float i) { return fbm(vUv * vec2(70.0, 55.0) + i * 13.0) * 0.6 + noise(vUv * uRes * 0.25 + i * 9.0) * 0.4; }
  void main() { gl_FragColor = vec4(grit(0.0), grit(1.0), grit(2.0), 1.0); }
`;

export const PRISM_FRAG = /* glsl */ `
  ${PLACE}
  uniform sampler2D uTex0, uTex1, uTex2;
  uniform sampler2D tField0, tField1, tField2, tGlow0, tGlow1, tGlow2, tGrit;
  uniform vec3 uColor[3];
  uniform float uAspect[3], uBorn[3], uFocus[3], uLeave[3];
  uniform vec4 uSound; // the music's beat, body and air, and the room: each 0..1
  uniform float uVoice; // the voice speaking, 0..1
  uniform float uSwell; // the slow rise and fall of what's playing, 0..1
  uniform float uMedia[3]; // 1: a picture, video or sound that turned up

  vec2 U;   // this pixel
  vec2 N;   // the glass's slope here: which way it bends the light
  vec2 FLOW; // the direction the glass smudges along

  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  // The thermogram's ramp (listeningkit's thermograph_orange): dark ember to white heat.
  vec3 thermal(float x) {
    x = clamp(x, 0.0, 1.0);
    vec3 c0 = vec3(0.118, 0.031, 0.016), c1 = vec3(0.47, 0.118, 0.039), c2 = vec3(0.843, 0.314, 0.078);
    vec3 c3 = vec3(0.961, 0.588, 0.176), c4 = vec3(0.988, 0.863, 0.431), c5 = vec3(1.0, 0.98, 0.882);
    if (x < 0.2) return mix(c0, c1, x / 0.2);
    if (x < 0.4) return mix(c1, c2, (x - 0.2) / 0.2);
    if (x < 0.6) return mix(c2, c3, (x - 0.4) / 0.2);
    if (x < 0.8) return mix(c3, c4, (x - 0.6) / 0.2);
    return mix(c4, c5, (x - 0.8) / 0.2);
  }
  // A wavelength's colour, 0 = red end to 1 = violet end: smooth bands that sum to grey.
  vec3 wavelength(float w) {
    return clamp(vec3(
      smoothstep(0.55, 0.0, w) + 0.25 * smoothstep(0.85, 1.0, w),
      1.0 - abs(w - 0.45) * 2.4,
      smoothstep(0.4, 0.95, w)
    ), 0.0, 1.0);
  }
  // Thin-film interference: reflected colour of a film d nanometres thick (index 1.4), seen
  // at cosT, from the optical path difference 2·n·d·cos θ at red, green and blue wavelengths.
  vec3 thinFilm(float d, float cosT) {
    vec3 lambda = vec3(650.0, 532.0, 450.0);
    vec3 phase = 6.2831853 * 2.0 * 1.4 * d * cosT / lambda + 3.14159265; // + half-wave shift
    return 0.5 + 0.5 * cos(phase);
  }
  ${TAP}

  // One layer: seen through the glass, and how much of it shows.
  vec4 layer(sampler2D tex, float i, float aspect, vec2 drift, float born, float focus, float leave, float media, out float lumOut, float grit) {
    // Prism refraction: each colour bends a little further than the last, so edges
    // fringe into soft spectra. Then a smudge along the glass's flow.
    // Only the edges refract: find where this painting's brightness changes, and
    // bend the glass there. The middle of each shape stays clear enough to read.
    vec2 m = vec2(1.5) / uRes;
    float lc = dot(tap(tex, i, aspect, drift, U), vec3(0.333));
    float edgeAmt = abs(dot(tap(tex, i, aspect, drift, U + vec2(m.x * 3.0, 0.0)), vec3(0.333)) - lc)
                  + abs(dot(tap(tex, i, aspect, drift, U + vec2(0.0, m.y * 3.0)), vec3(0.333)) - lc);
    // Only where the picture is lit: the ripple and the colour split ride the bright paint
    // and fade to nothing in its dark, so black never fringes with colour.
    float lit = smoothstep(0.06, 0.4, lc * 1.8);
    float atEdge = smoothstep(0.02, 0.12, edgeAmt) * lit;
    // Spectral dispersion, as a prism does it: the picture is seen through the glass at 8
    // wavelengths, each bent a little more than the last (red least, violet most), and the
    // samples are summed by their colour so white stays white (after Filament's SPECGEN and
    // Maxime Heckel's dispersion write-up). It bends across the whole picture through the
    // glass's prism faces, more at its edges, and most where the paint is lit.
    vec2 bend = N * (0.012 + 0.03 * atEdge) * (0.35 + 0.65 * lit);
    vec2 spread = N * (0.006 + 0.022 * lit) * (1.0 + uSound.z * 1.2); // the music's top end splits the light wider
    vec3 img = vec3(0.0), wsum = vec3(0.0);
    for (int k = 0; k < 8; k++) {
      float w = (float(k) + 0.5) / 8.0;
      vec3 wc = wavelength(w);
      vec2 at = U + bend + spread * (w - 0.5) * 2.0 + FLOW * (w - 0.5) * 0.006 * atEdge;
      img += tap(tex, i, aspect, drift, at) * wc;
      wsum += wc;
    }
    img /= max(wsum, vec3(0.001));
    float lum = clamp(dot(img, vec3(0.299, 0.587, 0.114)) * 1.8, 0.0, 1.0);
    lumOut = lum;

    // The key: brightness against a level that rises and falls, broken by grit.
    float breathe = 0.5 + 0.5 * sin(uTime * (0.05 + i * 0.017) + i * 2.4);
    float arrive = smoothstep(0.0, 4.0, uTime - born);
    // The layers stay on screen and only swell gently; they don't blink away.
    // Shown by its own lightness (luma): the brighter a part of the picture, the more of it
    // shows, over a wide, soft ramp, so the cut-out fades out gradually, never a hard edge.
    arrive = mix(arrive, smoothstep(0.0, 2.2, uTime - born), media); // what turned up is here now, not in four seconds
    float thresh = mix(0.9, mix(0.1, 0.0, breathe), arrive) - focus * 0.12 - media * 0.1;
    float key = smoothstep(thresh - 0.1, thresh + 0.55, lum + (grit - 0.5) * 0.12);

    // The photo's own colours, richer: saturation well up, brighter, a gentle contrast
    // curve, and only a breath of warmth, so each portrait keeps the colours it has.
    float gy = dot(img, vec3(0.299, 0.587, 0.114));
    vec3 grade = clamp(mix(vec3(gy), img, 1.7) * 1.45, 0.0, 1.0);
    grade = pow(grade, vec3(1.12)) * vec3(1.03, 1.0, 0.97);
    // Footage is far brighter than a portrait: held down, so its bright walls and skies keep their shape.
    grade = mix(grade, pow(grade, vec3(1.35)) * 0.52, media);
    // In and out, never a cut: it fades in as it arrives, and fades out over two seconds
    // before its slot takes a new picture.
    float vis = arrive * (leave < 0.0 ? 1.0 : 1.0 - smoothstep(leave, leave + 2.0, uTime));
    return vec4(grade * vis, key * vis);
  }


  void main() {
    U = vUv;
    vec4 f0 = texture2D(tField0, U), f1 = texture2D(tField1, U);
    vec2 smoke = texture2D(tField2, U).xy; // the two films' thickness
    N = f0.xy;
    FLOW = normalize(vec2(-N.y, N.x) + 1e-4);
    vec4 g0h = texture2D(tGlow0, U);
    vec3 g0 = g0h.rgb, g1 = texture2D(tGlow1, U).rgb, g2 = texture2D(tGlow2, U).rgb;
    vec3 grit = texture2D(tGrit, U).rgb;

    float l0, l1, l2;
    vec4 a = layer(uTex0, 0.0, uAspect[0], f0.zw, uBorn[0], uFocus[0], uLeave[0], uMedia[0], l0, grit.r);
    vec4 b = layer(uTex1, 1.0, uAspect[1], f1.xy, uBorn[1], uFocus[1], uLeave[1], uMedia[1], l1, grit.g);
    vec4 c = layer(uTex2, 2.0, uAspect[2], f1.zw, uBorn[2], uFocus[2], uLeave[2], uMedia[2], l2, grit.b);

    // Screen the keyed layers over a faint underlay of the pictures themselves (their
    // darker parts too, dimmed), so there's no black void between them.
    vec3 col = (a.rgb + b.rgb + c.rgb) * 0.2;
    col = 1.0 - (1.0 - col) * (1.0 - a.rgb * a.a);
    col = 1.0 - (1.0 - col) * (1.0 - b.rgb * b.a);
    col = 1.0 - (1.0 - col) * (1.0 - c.rgb * c.a);
    // Where the portraits pass over each other: colour burn, the way wet paint layers burn
    // into each other (deep, saturated, the lighter one cutting into the darker), then an
    // iridescent sheen on the overlap, like oil on water, shifting with the glass and time.
    float ab = a.a * b.a, ac = a.a * c.a, bc = b.a * c.a;
    float overlap = clamp(ab + ac + bc, 0.0, 1.0);
    if (overlap > 0.001) {
      vec3 burnAB = 1.0 - clamp((1.0 - a.rgb) / max(b.rgb, vec3(0.08)), 0.0, 1.0);
      vec3 burnAC = 1.0 - clamp((1.0 - a.rgb) / max(c.rgb, vec3(0.08)), 0.0, 1.0);
      vec3 burnBC = 1.0 - clamp((1.0 - b.rgb) / max(c.rgb, vec3(0.08)), 0.0, 1.0);
      vec3 burn = (burnAB * ab + burnAC * ac + burnBC * bc) / max(ab + ac + bc, 0.001);
      // Burn darkens a lot: lift it, and push its colour, so it reads rich rather than muddy.
      float bl = dot(burn, vec3(0.299, 0.587, 0.114));
      burn = clamp(mix(vec3(bl), burn, 1.6) * 1.5, 0.0, 1.0);
      col = mix(col, burn, smoothstep(0.0, 0.6, overlap) * 0.75);
      // The sheen: thin-film colours from the overlap's lightness, the glass's slope and time.
      // Film thickness drifts across the overlap; the angle follows the glass's slope.
      float thick = 260.0 + 520.0 * smoke.x + 180.0 * dot(col, vec3(0.333));
      float cosT = clamp(1.0 - length(N) * 0.18, 0.35, 1.0);
      vec3 sheen = thinFilm(thick, cosT);
      col = 1.0 - (1.0 - col) * (1.0 - sheen * smoothstep(0.05, 0.7, overlap) * (0.3 + 0.6 * dot(col, vec3(0.333))));
    }
    // What turned up is burnt in wherever it's lit, not only where it crosses a portrait: the
    // same oil on water, over the whole of it, so it's a thing in the painting and not a screen.
    float turned = clamp(a.a * uMedia[0] + b.a * uMedia[1] + c.a * uMedia[2], 0.0, 1.0);
    if (turned > 0.001) {
      float ml = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 film = thinFilm(240.0 + 620.0 * smoke.y + 260.0 * ml, clamp(1.0 - length(N) * 0.18, 0.35, 1.0));
      vec3 burnt = 1.0 - clamp((1.0 - col) / max(film, vec3(0.25)), 0.0, 1.0);
      col = mix(col, burnt * 1.25, turned * 0.45);
      col = 1.0 - (1.0 - col) * (1.0 - film * turned * (0.08 + 0.3 * ml));
    }
    float L = dot(col, vec3(0.299, 0.587, 0.114));
    vec3 tint = (uColor[0] * a.a * l0 + uColor[1] * b.a * l1 + uColor[2] * c.a * l2) / max(a.a * l0 + b.a * l1 + c.a * l2, 0.001);

    // Bloom: light bleeding from the brightest paint, in that paint's own colour.
    // The glow comes from whoever is speaking: the focused portrait (set as its line plays,
    // fading over about 20 s) gives off most of the light; the others barely any.
    vec3 fw = (vec3(0.15) + vec3(uFocus[0], uFocus[1], uFocus[2]) * 1.8) * (1.0 - 0.75 * vec3(uMedia[0], uMedia[1], uMedia[2]));
    vec3 glow = g0 * a.a * fw.x + g1 * b.a * fw.y + g2 * c.a * fw.z;
    float speakingGlow = max(uFocus[0] * a.a, max(uFocus[1] * b.a, uFocus[2] * c.a));
    float gl = dot(glow, vec3(0.333));
    vec3 glowHue = clamp(glow / max(gl, 0.001) * 0.55, 0.0, 1.6);
    // Glow keyed by lightness: only the brightest paint gives off light, offset a little and
    // drifting, screened over the picture in its own colour.
    float glowKey = smoothstep(0.22, 0.65, gl);
    // Light out of the dark: the bloom lands mostly where the frame is dark, so it reads as
    // a glow rising from the blackness around the speaker's portrait.
    float darkHere = 1.0 - smoothstep(0.05, 0.5, dot(col, vec3(0.299, 0.587, 0.114)));
    vec3 bloom = mix(vec3(1.0, 0.85, 0.65), glowHue, 0.7) * glowKey * gl * (0.8 + 1.6 * speakingGlow) * (0.6 + 0.8 * darkHere);
    bloom *= 1.0 + uSwell * 1.1 + uSound.x * 0.2 + uVoice * 1.3; // it glows with what's heard, a voice most of all
    col = 1.0 - (1.0 - col) * (1.0 - clamp(bloom, 0.0, 1.0));

    // (No shimmer, specks or caustics laid over them: the pictures as they are.)

    // Smoke: soft drifting haze lit by the paintings.
    float haze = g0h.a;
    col += vec3(0.55, 0.45, 0.38) * haze * haze * (0.06 + 0.16 * uSound.w); // the room's sound stirs it
    col = col * (1.3 + uSwell * 0.3 + uSound.x * 0.08 + uVoice * 0.25); // lifted, but the blacks stay black: the glow comes out of the dark
    // The prominent colours (strong and lit) lean into the thermogram's heat palette.
    float Lc = dot(col, vec3(0.299, 0.587, 0.114));
    float sat = max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b));
    float prominent = smoothstep(0.22, 0.55, sat) * smoothstep(0.18, 0.6, Lc);
    col = mix(col, thermal(0.42 + Lc * 0.7) * max(1.0, Lc * 1.6), prominent * 0.55); // the dominant colours, well into the heat palette
    // Stronger curves: an S-curve on top, deeper darks, brighter lights.
    // Strong curves, pivoted low (these are dark paintings): contrast around 0.22, so the
    // darks deepen without vanishing and the lit paint jumps; then a soft shoulder at the top.
    col = (col - 0.22) * 1.45 + 0.22;
    col = max(col, 0.0);
    col = col / (1.0 + max(col - 0.85, 0.0) * 1.2);
    // Iridescence in the highlights too: thin-film colour where the paint is brightest.
    float Lh = dot(col, vec3(0.299, 0.587, 0.114));
    float thickH = 300.0 + 600.0 * smoke.y + 200.0 * Lh;
    vec3 film = thinFilm(thickH, clamp(1.0 - length(N) * 0.18, 0.35, 1.0));
    col = 1.0 - (1.0 - col) * (1.0 - film * smoothstep(0.4, 0.9, Lh) * (0.35 + 0.4 * uSound.z));


    // Grain, a purple-black floor, and a vignette.
    // Grain: per-frame film noise over everything.
    col += (hash(gl_FragCoord.xy + fract(uTime * 37.0) * 613.0) - 0.5) * 0.05;
    vec2 v = vUv - 0.5;
    float vig = smoothstep(1.35, 0.45, length(v * vec2(1.0, 1.2))); // only the far corners darken
    col = mix(vec3(0.05, 0.035, 0.06), col, mix(0.55, 1.0, vig));
    gl_FragColor = vec4(max(col, 0.0), 1.0);
  }
`;
