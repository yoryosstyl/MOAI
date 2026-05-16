'use client';

import { collection, addDoc, doc, getDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';
import { compressImageToDataUrl } from './imageUpload';

// Save an image as its own Firestore document and also generate two inline
// previews to store on the *parent* doc (news/toolkit/project/user):
//   - `thumbnail` (~30KB, 240px) — small spots (avatar chips, grid entries)
//   - `card`      (~100KB, 720px) — listing hero cards on retina screens
// The detail page upgrades to the full-size data URL via loadImage(id).
// Persisting both keeps parent docs well under Firestore's 1MB limit while
// letting listings look sharp without extra reads.
export async function saveImage(file, preset = 'newsImage') {
  if (!file) return null;

  const [full, thumbnail, card] = await Promise.all([
    compressImageToDataUrl(file, preset),
    compressImageToDataUrl(file, 'thumbnail'),
    compressImageToDataUrl(file, 'card'),
  ]);

  const ref = await addDoc(collection(db, 'images'), {
    data: full,
    createdAt: serverTimestamp(),
  });

  return { id: ref.id, thumbnail, card };
}

export async function loadImage(id) {
  if (!id) return null;
  const snap = await getDoc(doc(db, 'images', id));
  return snap.exists() ? snap.data().data : null;
}

export async function deleteImage(id) {
  if (!id) return;
  try {
    await deleteDoc(doc(db, 'images', id));
  } catch (err) {
    // Image cleanup is best-effort — orphaned image docs are wasteful but harmless.
    console.warn('Failed to delete image doc', id, err);
  }
}
