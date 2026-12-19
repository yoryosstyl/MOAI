// Resolves to `url` once the browser has the picture, so a small preview can
// stay visible until then. Resolves to null if it cannot be loaded.
export function loadImage(url) {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(url);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}
