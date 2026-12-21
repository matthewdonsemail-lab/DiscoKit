// The painting's shaders (see ../prism.ts for what it draws and how the game drives it).

export const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export const fragmentShader = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uTex0, uTex1, uTex2;
  uniform vec3 uColor[3];
  uniform float uAspect[3], uBorn[3], uFocus[3];
  uniform float uTime;
  uniform vec2 uRes;
  uniform float uEnergy, uPulse, uVoice;
  uniform vec3 uPulseColor;

  vec2 U;   // this pixel
  vec2 N;   // the glass's slope here: which way it bends the light
  vec2 FLOW; // the direction the glass smudges along

  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.07 + 5.3; a *= 0.5; } return s; }
  vec3 spectral(float x) { x = fract(x); return clamp(vec3(abs(x * 6.0 - 3.0) - 1.0, 2.0 - abs(x * 6.0 - 2.0), 2.0 - abs(x * 6.0 - 4.0)), 0.0, 1.0); }

  // Each layer moves its own way: a slow orbit, a turn and a breathing zoom.
  vec2 move(vec2 uv, float i, float aspect) {
    // Depth: nearer layers (higher i) move faster, like parallax.
    float t = uTime * (0.7 + i * 0.35);
    vec2 p = uv - 0.5;
    p.x *= uRes.x / uRes.y;
    float a = sin(t * 0.03 + i * 2.1) * 0.35 + t * 0.004 * (i - 1.0);
    p = mat2(cos(a), -sin(a), sin(a), cos(a)) * p;
    // A slow camera push in and back out, never quite still.
    p /= 1.3 + 0.35 * sin(t * 0.025 + i * 1.3);
    // Wide slow pans, each layer on its own path across the frame.
    p += vec2(0.32 * sin(t * 0.021 + i * 4.0) + 0.08 * sin(t * 0.06 + i), 0.22 * cos(t * 0.017 + i * 1.7));
    // Smoky drag: the paint smears along a slowly turning direction.
    float ang = fbm(p * 1.6 + i * 7.0 + uTime * 0.02) * 6.2831;
    vec2 dir = vec2(cos(ang), sin(ang));
    p += dir * (fbm(p * 3.0 + uTime * 0.03 + i) - 0.5) * 0.06;
    p.x /= aspect;
    return p + vec2(0.5, 0.47);
  }
  vec3 tap(sampler2D tex, float i, float aspect, vec2 uv) {
    vec2 m = move(uv, i, aspect);
    float edge = smoothstep(0.0, 0.1, m.x) * smoothstep(1.0, 0.9, m.x) * smoothstep(0.0, 0.1, m.y) * smoothstep(1.0, 0.9, m.y);
    return texture2D(tex, m).rgb * edge;
  }

  // The glass: a smooth, slowly churning surface, warped by turbulence and
  // folded into a few soft prism faces. Its slope bends whatever is behind it.
  float surface(vec2 p) {
    float t = uTime;
    vec2 w = vec2(fbm(p * 0.7 + vec2(t * 0.035, 0.0)), fbm(p * 0.7 + vec2(4.1, -t * 0.03)));
    float h = fbm(p * 0.9 + w * 0.7 + t * 0.015);
    h += 0.12 * sin(p.x * 2.2 + t * 0.25 + w.y * 3.0) + 0.1 * sin(p.y * 1.7 - t * 0.2 + w.x * 3.0);
    // Prism faces: two soft ridges, rounded so the cuts bend light without hard lines.
    vec2 q = mat2(0.8, -0.6, 0.6, 0.8) * p;
    h += 0.22 * smoothstep(0.0, 1.0, abs(fract(q.x * 0.55 + t * 0.01) - 0.5) * 2.0);
    h += 0.16 * smoothstep(0.0, 1.0, abs(fract(q.y * 0.45 - t * 0.008) - 0.5) * 2.0);
    return h;
  }
  void glass(vec2 uv) {
    vec2 p = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0) * 2.0;
    float e = 0.02;
    N = vec2(surface(p + vec2(e, 0.0)) - surface(p - vec2(e, 0.0)), surface(p + vec2(0.0, e)) - surface(p - vec2(0.0, e))) / (2.0 * e);
    N *= 1.0 + uEnergy * 0.9 + uVoice * 1.4;
    // A pulse: a ring of bent glass running out from the middle as it fades.
    float d = length(p);
    float ring = sin(d * 9.0 - (1.0 - uPulse) * 14.0) * exp(-abs(d - (1.0 - uPulse) * 2.2) * 3.0);
    N += normalize(p + 1e-4) * ring * uPulse * 3.0;
    FLOW = normalize(vec2(-N.y, N.x) + 1e-4);
  }

  // One layer: seen through the glass, its glow, and how much of it shows.
  vec4 layer(sampler2D tex, float i, float aspect, float born, float focus, out float lumOut, out vec3 glowOut, out float sprayOut) {
    // Prism refraction: each colour bends a little further than the last, so edges
    // fringe into soft spectra. Then a smudge along the glass's flow.
    // Only the edges refract: find where this painting's brightness changes, and
    // bend the glass there. The middle of each shape stays clear enough to read.
    vec2 m = vec2(1.5) / uRes;
    float lc = dot(tap(tex, i, aspect, U), vec3(0.333));
    float edgeAmt = abs(dot(tap(tex, i, aspect, U + vec2(m.x * 3.0, 0.0)), vec3(0.333)) - lc)
                  + abs(dot(tap(tex, i, aspect, U + vec2(0.0, m.y * 3.0)), vec3(0.333)) - lc);
    float atEdge = smoothstep(0.02, 0.12, edgeAmt);
    vec2 bend = N * 0.022 * atEdge;
    float r = tap(tex, i, aspect, U + bend * 0.85).r;
    float b = tap(tex, i, aspect, U + bend * 1.3).b;
    vec3 img = vec3(0.0);
    for (int k = -2; k <= 2; k++) img += tap(tex, i, aspect, U + bend * 1.05 + FLOW * float(k) * 0.004 * atEdge);
    img /= 5.0;
    img.r = mix(img.r, r, 0.75);
    img.b = mix(img.b, b, 0.75);
    float lum = clamp(dot(img, vec3(0.299, 0.587, 0.114)) * 1.8, 0.0, 1.0);
    lumOut = lum;

    // Glow: the layer blurred on a ring, so bright paint bleeds light around itself.
    vec3 glow = vec3(0.0);
    for (int k = 0; k < 6; k++) {
      float a = float(k) * 1.0472 + i;
      glow += tap(tex, i, aspect, U + N * 0.035 + vec2(cos(a), sin(a)) * 0.035);
    }
    glowOut = glow / 6.0;

    // The key: brightness against a level that rises and falls, broken by grit.
    float grit = fbm(U * vec2(70.0, 55.0) + i * 13.0) * 0.6 + noise(U * uRes * 0.25 + i * 9.0) * 0.4;
    float breathe = 0.5 + 0.5 * sin(uTime * (0.05 + i * 0.017) + i * 2.4);
    float arrive = smoothstep(0.0, 4.0, uTime - born);
    // The layers stay on screen and only swell gently; they don't blink away.
    float thresh = mix(0.95, mix(0.4, 0.14, breathe), arrive) - focus * 0.2;
    float key = smoothstep(thresh, thresh + 0.2, lum + (grit - 0.5) * 0.45);
    // Spray: along the key's edge the paint breaks into loose specks.
    sprayOut = (1.0 - abs(key * 2.0 - 1.0)) * step(0.8, hash(floor(U * uRes * 0.5) + i)) * lum;

    // Sepia grade: warm highlights, cool, crushed shadows.
    vec3 grade = mix(vec3(lum), img * 1.6, 0.4);
    grade = pow(grade, vec3(1.2)) * vec3(1.08, 0.94, 0.76);
    return vec4(grade, key);
  }


  void main() {
    U = vUv;
    glass(U);

    float l0, l1, l2, s0, s1, s2;
    vec3 g0, g1, g2;
    vec4 a = layer(uTex0, 0.0, uAspect[0], uBorn[0], uFocus[0], l0, g0, s0);
    vec4 b = layer(uTex1, 1.0, uAspect[1], uBorn[1], uFocus[1], l1, g1, s1);
    vec4 c = layer(uTex2, 2.0, uAspect[2], uBorn[2], uFocus[2], l2, g2, s2);

    // Screen the keyed layers over black: where they overlap they add light.
    vec3 col = vec3(0.0);
    col = 1.0 - (1.0 - col) * (1.0 - a.rgb * a.a);
    col = 1.0 - (1.0 - col) * (1.0 - b.rgb * b.a);
    col = 1.0 - (1.0 - col) * (1.0 - c.rgb * c.a);
    float L = dot(col, vec3(0.299, 0.587, 0.114));
    vec3 tint = (uColor[0] * a.a * l0 + uColor[1] * b.a * l1 + uColor[2] * c.a * l2) / max(a.a * l0 + b.a * l1 + c.a * l2, 0.001);

    // Bloom: warm gold light bleeding from the brightest paint.
    vec3 glow = g0 * a.a + g1 * b.a + g2 * c.a;
    float gl = dot(glow, vec3(0.333));
    col += vec3(1.0, 0.72, 0.38) * pow(gl, 2.2) * (1.6 + uEnergy * 1.2 + uVoice * 2.5 + uPulse * 2.0);
    // Hot cores blow out to near-white gold.
    col += vec3(1.0, 0.85, 0.55) * smoothstep(0.62, 0.95, L) * 0.6;

    // Heat shimmer in the highlights, tinted by the skill lighting them.
    float hot = smoothstep(0.5, 0.9, L) * smoothstep(0.35, 0.8, fbm(U * 40.0 + uTime * 0.05));
    col = mix(col, mix(spectral(L * 0.8 + 0.55 + 0.05 * sin(uTime)), tint, 0.4), hot * 0.3);

    // Particle spray: the dissolving edges scatter into specks of split colour.
    float spray = s0 + s1 + s2;
    col += spectral(hash(floor(U * uRes * 0.5)) + dot(N, vec2(0.3))) * spray * 0.6;

    // Light caught in the glass: soft bright caustics where it curves hardest, in split colour.
    float bendAmt = length(N);
    col += spectral(bendAmt * 0.35 + U.x * 0.3 + uTime * 0.01) * smoothstep(0.9, 2.2, bendAmt) * (0.04 + gl * 0.5);

    // Smoke: soft drifting haze lit by the paintings.
    float haze = fbm(U * vec2(2.5, 3.5) + vec2(uTime * 0.01, -uTime * 0.025));
    col += vec3(0.55, 0.45, 0.38) * haze * haze * (0.06 + gl * 0.35) * (1.0 + uEnergy * 1.5);
    // The pulse's own light: a wash in the colour of whatever landed, strongest mid-screen.
    col += uPulseColor * uPulse * (0.25 + 0.75 * uPulse) * 0.8 * smoothstep(1.6, 0.0, length((vUv - 0.5) * vec2(uRes.x / uRes.y, 1.0)));
    // And the whole painting lifts with it, brightest at the kick.
    col *= 1.0 + uPulse * 0.6 + uEnergy * 0.25;


    // Grain, a purple-black floor, and a vignette.
    // Grain: per-frame film noise over everything.
    col += (hash(gl_FragCoord.xy + fract(uTime * 37.0) * 613.0) - 0.5) * 0.08;
    vec2 v = vUv - 0.5;
    float vig = smoothstep(0.95, 0.2, length(v * vec2(1.0, 1.3)));
    col = mix(vec3(0.025, 0.012, 0.04), col, vig);
    gl_FragColor = vec4(max(col, 0.0), 1.0);
  }
`;
