// The lens over the card rows: straight in the middle, bending only toward the edges (about
// what a 90° field of view does there), each colour bent a little differently, so the edges
// split into an iridescent fringe that slowly shifts.
export const LENS_FRAG = /* glsl */ `
uniform sampler2D tScene;
uniform vec2 uRes;
uniform float uTime;
uniform float uWarp;     // how far the edges bend
uniform float uSplit;    // how far the colours part at the edges
varying vec2 vUv;

// How much of the lens a point gets: none in the middle, all of it at the corners.
float edgeOf(vec2 p) { return smoothstep(0.55, 1.9, dot(p, p)); }

vec2 bend(vec2 uv, float k) {
  float aspect = uRes.x / uRes.y;
  vec2 p = uv * 2.0 - 1.0;
  p.x *= aspect;
  float r2 = dot(p, p) / (aspect * aspect * 0.5 + 0.5);
  p *= 1.0 - k * edgeOf(p / vec2(aspect, 1.0)) * r2;
  p.x /= aspect;
  return p * 0.5 + 0.5;
}

vec4 sampleAt(vec2 uv) {
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0);
  return texture2D(tScene, uv);
}

// A thin-film shimmer: a hue that turns with the angle round the centre and with time.
vec3 iridescence(vec2 p, float t) {
  float a = atan(p.y, p.x) * 1.5 + length(p) * 3.0 - t * 0.25;
  return 0.5 + 0.5 * cos(a + vec3(0.0, 2.094, 4.188));
}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float edge = edgeOf(p);
  vec4 r = sampleAt(bend(vUv, uWarp * (1.0 + uSplit)));
  vec4 g = sampleAt(bend(vUv, uWarp));
  vec4 b = sampleAt(bend(vUv, uWarp * (1.0 - uSplit)));
  vec3 col = vec3(r.r, g.g, b.b);
  float alpha = max(max(r.a, g.a), b.a);
  // The fringe picks up the shimmer where the lens is strongest.
  col = mix(col, col * (0.6 + 0.9 * iridescence(p, uTime)), edge * 0.55);
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}
`;
