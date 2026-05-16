'use client';

import imageCompression from 'browser-image-compression';

// Compression presets sized so the resulting base64 stays well under
// Firestore's 1MB-per-document limit (base64 is ~33% larger than raw bytes).
// `thumbnail` is the small inline preview that lives on parent docs for fast
// list rendering; the full-size variants live in a separate `images` doc.
export const ImagePresets = {
  thumbnail: {
    maxSizeMB: 0.04,
    maxWidthOrHeight: 240,
    useWebWorker: true,
    fileType: 'image/jpeg',
  },
  // Bigger inline preview used by listing cards (news, toolkit logo, project
  // cover) where the image is displayed at hero size — typical retina widths
  // are ~800–1200px, so source must exceed that to look crisp.
  card: {
    maxSizeMB: 0.18,
    maxWidthOrHeight: 1024,
    useWebWorker: true,
    fileType: 'image/jpeg',
  },
  avatar: {
    maxSizeMB: 0.5,
    maxWidthOrHeight: 400,
    useWebWorker: true,
    fileType: 'image/jpeg',
  },
  logo: {
    maxSizeMB: 0.5,
    maxWidthOrHeight: 512,
    useWebWorker: true,
    fileType: 'image/png',
  },
  newsImage: {
    maxSizeMB: 0.6,
    maxWidthOrHeight: 1600,
    useWebWorker: true,
    fileType: 'image/jpeg',
  },
  projectImage: {
    maxSizeMB: 0.4,
    maxWidthOrHeight: 800,
    useWebWorker: true,
    fileType: 'image/jpeg',
  },
};

function isHeic(file) {
  const type = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  return (
    type === 'image/heic' ||
    type === 'image/heif' ||
    name.endsWith('.heic') ||
    name.endsWith('.heif')
  );
}

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

// Compress a File and return a base64 data URL ready to store in Firestore.
// `preset` is either a key of ImagePresets or a raw browser-image-compression
// options object for one-off cases.
export async function compressImageToDataUrl(file, preset = 'newsImage') {
  if (!file) return null;
  // Browsers (outside Safari) can't decode HEIC into a canvas, so the compressor
  // fails with an opaque image load error. Reject up front with a useful message.
  if (isHeic(file)) {
    throw new Error('HEIC/HEIF images are not supported. Please convert to JPG or PNG first.');
  }
  const options = typeof preset === 'string' ? ImagePresets[preset] : preset;
  if (!options) throw new Error(`Unknown image preset: ${preset}`);

  const compressed = await imageCompression(file, options);
  return fileToDataUrl(compressed);
}
