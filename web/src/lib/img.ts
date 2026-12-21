// An image through Next's optimizer: WebP or AVIF at a given width, instead of the full file.
// The width must be one Next allows (its device and image sizes: 384, 640, 1080, 1920...).
// The demo build is static, with no optimizer: there, the file as it is (already WebP).
import { STATIC_SITE } from './demo/flag';

export const optimized = (url: string, width: 384 | 640 | 1080 | 1920 = 384, quality: 75 | 90 = 75): string =>
  STATIC_SITE ? url : `/_next/image?url=${encodeURIComponent(url)}&w=${width}&q=${quality}`;
