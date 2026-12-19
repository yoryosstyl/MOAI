import { doc, getDoc, writeBatch, deleteField, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';

// `users/{uid}` is readable by anyone, so it may hold these fields only while
// their owner has made them public. The complete set always lives in
// `userPrivate/{uid}`, which only the owner can read. firestore.rules enforces both.
const PUBLIC_FLAG = {
  email: 'emailPublic',
  telephone: 'telephonePublic',
  location: 'locationPublic',
  website: 'websitePublic',
};

// The part of `fields` that may be written to the public document. Fields that
// are private are removed from it (`absent` is what "removed" means: a delete
// for updates, nothing for new documents).
export function publicFields(fields, privacy, absent = deleteField) {
  const result = {};
  for (const [field, flag] of Object.entries(PUBLIC_FLAG)) {
    if (!(field in fields)) continue;
    if (privacy?.[flag]) result[field] = fields[field];
    else if (absent) result[field] = absent();
  }
  return result;
}

// The signed-in user's own full profile, or null if there is none yet.
// `privateUnavailable` marks a profile whose private half could not be read:
// it must not be edited, or the missing values would be saved as empty.
export async function loadOwnProfile(uid) {
  const [pub, priv] = await Promise.all([
    getDoc(doc(db, 'users', uid)),
    getDoc(doc(db, 'userPrivate', uid)).catch((error) => {
      console.error('Private profile could not be read:', error);
      return null;
    }),
  ]);
  if (!pub.exists()) return null;
  return {
    ...(priv?.data() || {}),
    ...pub.data(),
    ...(priv ? {} : { privateUnavailable: true }),
  };
}

export async function createProfile({ uid, displayName, email, avatarUrl = '' }) {
  const privacy = { emailPublic: false, telephonePublic: false, locationPublic: false };
  const batch = writeBatch(db);
  batch.set(doc(db, 'users', uid), {
    uid,
    displayName,
    bio: '',
    avatarUrl,
    socialMedia: { linkedin: '', instagram: '', facebook: '' },
    privacy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'userPrivate', uid), {
    email,
    telephone: { countryCode: '+30', number: '' },
    location: { address: '', isVerified: false },
  });
  await batch.commit();
}
