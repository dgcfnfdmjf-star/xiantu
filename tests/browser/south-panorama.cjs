'use strict';
module.exports = async function useSouthPanorama(page) {
  // These coordinates refer to the painted panorama retained for devices without WebGL.
  await page.addInitScript(() => {
    const native = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      return type.includes('webgl') ? null : native.call(this, type, ...args);
    };
  });
};
