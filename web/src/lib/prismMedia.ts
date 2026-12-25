// The likeness of a picture, video or sound (server/media.ts), as a texture for the painting. A
// video goes frame by frame through a small canvas, so its colours are read as a picture's are,
// and only as often as the painting draws; when nobody sees the painting, it isn't drawn at all.
import * as THREE from 'three';
import type { MediaKind } from './mediaPaths';

export type Likeness = { tex: THREE.Texture; draw: () => void; stop: () => void };
const WAIT = 60_000; // it may be made for this long before it's given up on

const textureOf = (source: HTMLCanvasElement | HTMLImageElement): THREE.Texture => {
  const tex = new THREE.Texture(source);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
};

export async function loadLikeness(src: string, kind: MediaKind): Promise<Likeness | null> {
  if (kind !== 'video') {
    const img = new Image();
    img.src = src;
    const ok = await img.decode().then(() => true, () => false);
    return ok ? { tex: textureOf(img), draw: () => {}, stop: () => {} } : null;
  }
  const video = document.createElement('video');
  Object.assign(video, { muted: true, loop: true, playsInline: true, preload: 'auto', src });
  const stop = () => { video.pause(); video.removeAttribute('src'); video.load(); };
  const ok = await new Promise<boolean>((done) => {
    video.onloadeddata = () => done(true);
    video.onerror = () => done(false);
    setTimeout(() => done(false), WAIT);
  });
  if (!ok || !video.videoWidth) { stop(); return null; }
  const frame = Object.assign(document.createElement('canvas'), { width: video.videoWidth, height: video.videoHeight });
  const ink = frame.getContext('2d', { alpha: false })!;
  ink.drawImage(video, 0, 0);
  const tex = textureOf(frame);
  let shown = video.currentTime;
  let rest: ReturnType<typeof setTimeout> | undefined;
  return {
    tex,
    // It plays while it's drawn, and stops soon after it isn't.
    draw: () => {
      clearTimeout(rest);
      rest = setTimeout(() => video.pause(), 1000);
      if (video.paused) void video.play().catch(() => {}); // held back (low power mode): it stays on its first frame
      if (video.currentTime === shown || video.readyState < 2) return;
      shown = video.currentTime;
      ink.drawImage(video, 0, 0);
      tex.needsUpdate = true;
    },
    stop: () => { clearTimeout(rest); stop(); },
  };
}
