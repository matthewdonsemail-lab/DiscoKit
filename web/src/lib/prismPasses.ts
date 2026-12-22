// Draws the painting in passes (prismShader.ts): the smooth parts into small textures, then the
// portraits through them at full size, then, with a colour table, the thermogram's grade.
import * as THREE from 'three';
import { FIELD_FRAG, GLOW_FRAG, GRIT_FRAG, PRISM_FRAG, PRISM_VERT } from './prismShader';
import { GRADE_FRAG } from './prismGrade';

// The smooth parts are drawn at a quarter of the width and height: a sixteenth of the pixels.
const SMALL = 4;

export type Uniforms = Record<string, THREE.IUniform>;

export function createPasses(renderer: THREE.WebGLRenderer, uniforms: Uniforms) {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const plane = new THREE.PlaneGeometry(2, 2);
  const linear = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
  const fields = new THREE.WebGLRenderTarget(1, 1, { ...linear, count: 3, type: THREE.HalfFloatType });
  const glow = new THREE.WebGLRenderTarget(1, 1, { ...linear, count: 3 });
  const grit = new THREE.WebGLRenderTarget(1, 1, linear);
  let picture: THREE.WebGLRenderTarget | null = null; // the painting before its grade
  let lut: THREE.Data3DTexture | null = null;

  const tex = (value: THREE.Texture) => ({ value });
  const tFields = { tField0: tex(fields.textures[0]), tField1: tex(fields.textures[1]), tField2: tex(fields.textures[2]) };
  const pass = (fragmentShader: string, own: Uniforms = {}, many = false) => {
    const scene = new THREE.Scene();
    const material = new THREE.ShaderMaterial({ uniforms: { ...uniforms, ...own }, vertexShader: PRISM_VERT, fragmentShader, depthTest: false, depthWrite: false, ...(many ? { glslVersion: THREE.GLSL3 } : {}) });
    scene.add(new THREE.Mesh(plane, material));
    return { scene, material };
  };
  const fieldPass = pass(FIELD_FRAG, {}, true);
  const glowPass = pass(GLOW_FRAG, tFields, true);
  const gritPass = pass(GRIT_FRAG);
  const paint = pass(PRISM_FRAG, { ...tFields, tGlow0: tex(glow.textures[0]), tGlow1: tex(glow.textures[1]), tGlow2: tex(glow.textures[2]), tGrit: tex(grit.texture) });
  let grade: ReturnType<typeof pass> | null = null;

  const draw = (scene: THREE.Scene, to: THREE.WebGLRenderTarget | null) => {
    renderer.setRenderTarget(to);
    renderer.render(scene, camera);
  };

  return {
    // From now on, graded through this table; own: the grade's uniforms.
    gradeWith(table: THREE.Data3DTexture, own: Uniforms) {
      lut = table;
      picture = new THREE.WebGLRenderTarget(1, 1, { ...linear, generateMipmaps: false });
      grade = pass(GRADE_FRAG, { tPicture: tex(picture.texture), tLut: { value: table }, uSize: { value: table.image.width }, tField2: tFields.tField2, ...own });
    },
    // One frame. graded: false skips the grade, when none of it would show.
    render(graded: boolean) {
      const { x: w, y: h } = uniforms.uRes.value as THREE.Vector2;
      const sw = Math.ceil(w / SMALL), sh = Math.ceil(h / SMALL);
      if (grit.width !== w || grit.height !== h || fields.width !== sw || fields.height !== sh) {
        fields.setSize(sw, sh);
        glow.setSize(sw, sh);
        grit.setSize(w, h);
        draw(gritPass.scene, grit);
      }
      draw(fieldPass.scene, fields);
      draw(glowPass.scene, glow);
      if (graded && grade && picture) {
        if (picture.width !== w || picture.height !== h) picture.setSize(w, h);
        draw(paint.scene, picture);
        draw(grade.scene, null);
      } else draw(paint.scene, null);
    },
    dispose() {
      plane.dispose();
      for (const p of [fieldPass, glowPass, gritPass, paint, grade]) p?.material.dispose();
      for (const t of [fields, glow, grit, picture]) t?.dispose();
      lut?.dispose();
    },
  };
}
