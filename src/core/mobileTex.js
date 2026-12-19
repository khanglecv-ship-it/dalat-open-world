import * as THREE from 'three';
// Phone only (device.js MOBILE): loaded image textures (material photos: kit, foliage, GLB textures) are scaled down to
// `max` px as soon as they are decoded, before any upload: ~130 textures of 1024² were ~650 MB of VRAM. Canvas textures
// (signs, murals: text must stay readable) are not loaded through these loaders and keep renderer.capabilities.maxTextureSize.
export function capLoadedTextures(max) {
  const fit = (w, h) => { const s = max / Math.max(w, h); return s >= 1 ? null : [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))]; };
  const IB = THREE.ImageBitmapLoader.prototype, ibLoad = IB.load;   // GLTFLoader textures
  IB.load = function (url, onLoad, onProgress, onError) {
    return ibLoad.call(this, url, bmp => {
      const r = bmp && fit(bmp.width, bmp.height); if (!r) return onLoad && onLoad(bmp);
      // the original bitmap may be shared through the loader cache: never close() it
      createImageBitmap(bmp, { resizeWidth: r[0], resizeHeight: r[1], resizeQuality: 'high' }).then(b => onLoad && onLoad(b), () => onLoad && onLoad(bmp));
    }, onProgress, onError);
  };
  const IL = THREE.ImageLoader.prototype, ilLoad = IL.load;   // TextureLoader textures
  IL.load = function (url, onLoad, onProgress, onError) {
    return ilLoad.call(this, url, img => {
      const r = img && fit(img.width, img.height); if (!r) return onLoad && onLoad(img);
      const c = document.createElement('canvas'); c.width = r[0]; c.height = r[1];
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, r[0], r[1]);
      onLoad && onLoad(c);
    }, onProgress, onError);
  };
}
