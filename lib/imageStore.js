'use client';

import { collection, addDoc, doc, getDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';
import { compressImageToDataUrl } from './imageUpload';

// Save an image as its own Firestore document and also generate a small
// inline thumbnail to store on the *parent* doc (news/toolkit/project/user).
// Listings render from the thumbnail; the detail page calls loadImage(id) to
// pull the full-size data URL on demand. This keeps parent docs small enough
// to stay under Firestore's 1MB-per-document limit.
//
// Returns { id, thumbnail }. Store both on the parent doc; pass `id` back to
// loadImage / deleteImage later.
export async function saveImage(file, preset = 'newsImage') {
  if (!file) return null;

  const [full, thumbnail] = await Promise.all([
    compressImageToDataUrl(file, preset),
    compressImageToDataUrl(file, 'thumbnail'),
  ]);

  const ref = await addDoc(collection(db, 'images'), {
    data: full,
    createdAt: serverTimestamp(),
  });

  return { id: ref.id, thumbnail };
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
