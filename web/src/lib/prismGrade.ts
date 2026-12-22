// The grade pass: the painting through the LUT, then a thermogram's vignette. The heat sits
// in one patch around the cabinet and bleeds out into the cold through drifting noise, as a
// thermal camera reads them cold; it never fades the whole frame, and nothing goes black.
export const GRADE_FRAG = /* glsl */ `
  precision highp float;
  precision highp sampler3D;
  varying vec2 vUv;
  uniform sampler2D tPicture;
  uniform sampler2D tField2; // its smooth noise, already drawn small (prismShader.ts)
  uniform sampler3D tLut;
  uniform float uSize;
  uniform float uTime;
  uniform vec2 uRes;
  uniform float uWarm; // 0 → 1 as the cabinet opens: the heat comes up out of the cold
  uniform float uGame;  // 1 on the game screen: the heat in the speaker's hue, swelling with the voice
  uniform vec3 uHue;    // the speaker's colour
  uniform float uVoice; // how loud the voice is right now, 0..1
  uniform float uPulse; // something just landed
  uniform float uThermal; // how far into the thermogram: the Cabinet always, the game while voices speak
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main() {
    vec3 c = clamp(texture2D(tPicture, vUv).rgb, 0.0, 1.0);
    vec3 at = c * ((uSize - 1.0) / uSize) + 0.5 / uSize; // sample cell centres
    vec3 heat = texture(tLut, at).rgb;
    // In the game the heat keeps the photo's own colours, richer, leaning only a little
    // towards the speaker's hue, and burning towards white where it's hottest.
    float lc = dot(c, vec3(0.2126, 0.7152, 0.0722));
    vec3 own = clamp(mix(vec3(lc), c, 1.8) * 1.5, 0.0, 1.0);
    vec3 warmed = mix(own, own * (0.55 + uHue * 0.9), 0.3);
    warmed = mix(warmed, vec3(1.0, 0.96, 0.9), smoothstep(0.75, 1.0, lc) * 0.5);
    heat = mix(heat, warmed, uGame);
    // Distance from the hot patch (left of centre, behind the lattice), in screen proportions.
    vec2 p = vUv - vec2(0.36 - uGame * 0.06 + 0.03 * sin(uTime * 0.11), 0.47 + 0.03 * cos(uTime * 0.09));
    p.x *= uRes.x / max(uRes.y, 1.0);
    vec2 drawn = texture2D(tField2, vUv).zw; // its ragged edge, its blotches
    float d = length(p) + drawn.x - 0.36;
    // In the game the patch is small and cool while it's quiet, and blooms as the voice talks.
    float swell = uGame * 0.0; // steady: the patch doesn't pump with the voice's peaks
    float mask = 1.0 - smoothstep(0.05, 0.42 + uGame * 0.35, d + (1.0 - uWarm) * 0.6 + swell); // in the game, a wider, softer patch
    // Blotches inside the patch go cold too, at random.
    mask *= smoothstep(0.18, 0.42, drawn.y);
    // Outside the patch it's still a thermogram, only cold: the same picture on the bottom of
    // thermograph_orange's ramp, (30,8,4) to (120,30,10) and a touch of (215,80,20).
    float l = dot(heat, vec3(0.2126, 0.7152, 0.0722));
    vec3 cold = mix(vec3(0.118, 0.031, 0.016), vec3(0.47, 0.118, 0.039), smoothstep(0.15, 0.85, l));
    cold = mix(cold, vec3(0.84, 0.31, 0.08), smoothstep(0.8, 1.0, l) * 0.35);
    // The game's cold: the photo's colours too, deep and dark enough for the text over it,
    // with a shade of the speaker's hue in the shadows.
    vec3 coldOwn = mix(vec3(lc), c, 1.4) * 0.68 + uHue * 0.05; // still the picture, only a little cooler
    cold = mix(cold, coldOwn, uGame);
    vec3 col = mix(cold, heat, mask);
    col += (hash(vUv * uRes + uTime) - 0.5) * 0.035; // sensor grain
    gl_FragColor = vec4(mix(c, col, uThermal), 1.0);
  }
`;
