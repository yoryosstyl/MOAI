'use client';

import imageCompression from 'browser-image-compression';

// Pictures are made smaller in the browser before they are sent.
export const ImagePresets = {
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

// Compresses a chosen picture and returns a File ready to send to the database.
// `preset` is a key of ImagePresets.
export async function compressImage(file, preset) {
  if (!file) return null;
  // Browsers (outside Safari) can't decode HEIC into a canvas, so the compressor
  // fails with an opaque image load error. Reject up front with a useful message.
  if (isHeic(file)) {
    throw new Error('HEIC/HEIF images are not supported. Please convert to JPG or PNG first.');
  }
  const options = ImagePresets[preset];
  if (!options) throw new Error(`Unknown image preset: ${preset}`);

  const blob = await imageCompression(file, options);
  const type = blob.type || options.fileType;
  return new File([blob], `${preset}.${type === 'image/png' ? 'png' : 'jpg'}`, { type });
}
