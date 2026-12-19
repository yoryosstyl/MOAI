import PocketBase, { ClientResponseError } from 'pocketbase';

// Our own database server. In production it answers on the site's own address
// under /pb; on a developer's machine .env.local points at the local one.
export const pb = new PocketBase(process.env.NEXT_PUBLIC_POCKETBASE_URL || '/pb');
pb.autoCancellation(false);

const DATE_FIELDS = ['createdAt', 'updatedAt', 'publishedAt', 'reviewedAt', 'lastMessageTimestamp', 'readAt'];
const toDate = (value) => (value ? new Date(String(value).replace(' ', 'T')) : null);

// The server makes the small versions itself (240 and 720 pixels wide).
const picture = (record, name) => ({
  thumbnail: name ? pb.files.getURL(record, name, { thumb: '240x0' }) : '',
  card: name ? pb.files.getURL(record, name, { thumb: '720x0' }) : '',
  full: name ? pb.files.getURL(record, name) : '',
});

// Turns a database record into the shape the pages use: real dates, and
// ready-to-show picture addresses instead of file names.
export function fromRecord(record) {
  if (!record) return null;
  const item = { ...record };
  DATE_FIELDS.forEach((f) => { if (f in item) item[f] = toDate(item[f]); });

  switch (record.collectionName) {
    case 'users': {
      const p = picture(record, record.avatar);
      Object.assign(item, { uid: record.id, avatarThumbnail: p.thumbnail, avatarFull: p.full });
      break;
    }
    case 'projects':
      item.images = (record.images || []).map((name) => ({ id: name, ...picture(record, name) }));
      item.owner = fromRecord(record.expand?.ownerId);
      break;
    case 'news': {
      const p = picture(record, record.image);
      Object.assign(item, { imageThumbnail: p.card, imageFull: p.full });
      break;
    }
    case 'toolkits': {
      const p = picture(record, record.logo);
      Object.assign(item, { logoThumbnail: p.card, logoFull: p.full });
      break;
    }
    case 'conversations':
      item.deletedAt = Object.fromEntries(
        Object.entries(record.deletedAt || {}).map(([uid, at]) => [uid, toDate(at)])
      );
      item.participantData = Object.fromEntries(
        (record.expand?.participants || []).map(fromRecord).map((u) => [
          u.uid,
          { name: u.displayName || u.email || null, email: u.email || null, photoURL: u.avatarThumbnail || null },
        ])
      );
      break;
    case 'messages':
      item.senderPhotoURL = fromRecord(record.expand?.senderId)?.avatarThumbnail || null;
      break;
  }
  if (item.expand?.submittedBy) item.submitterEmail = item.expand.submittedBy.email || '';
  return item;
}

export const isNotFound = (error) => error instanceof ClientResponseError && error.status === 404;

// Every matching record. `values` fills the {:name} placeholders of `filter` safely.
export async function list(collection, { filter, values, ...options } = {}) {
  const records = await pb.collection(collection).getFullList({
    ...options,
    ...(filter ? { filter: pb.filter(filter, values) } : {}),
  });
  return records.map(fromRecord);
}

// One record, or null if it does not exist (or this visitor may not see it).
export async function get(collection, id, options) {
  try {
    return fromRecord(await pb.collection(collection).getOne(id, options));
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

export const create = async (collection, data) => fromRecord(await pb.collection(collection).create(data));
export const update = async (collection, id, data) => fromRecord(await pb.collection(collection).update(id, data));
export const remove = (collection, id) => pb.collection(collection).delete(id);

// Saves a project together with its pictures, in the order shown on screen.
// `pictures` mixes saved ones ({ id }) with newly chosen ones ({ file }).
export async function saveProject(id, data, pictures) {
  const saved = await update('projects', id, { ...data, images: pictures.map((p) => p.file || p.id) });
  const names = saved.images.map((p) => p.id);
  // The server puts new files after the saved ones, so restore the chosen order.
  const kept = pictures.filter((p) => !p.file).map((p) => p.id);
  const added = names.filter((name) => !kept.includes(name));
  const order = pictures.map((p) => (p.file ? added.shift() : p.id));
  return order.join() === names.join() ? saved : update('projects', id, { images: order });
}

// The most specific message the server gave, e.g. about one field of a form.
export function errorText(error) {
  const fields = Object.values(error?.response?.data || {});
  return fields.find((f) => f?.message)?.message || error?.message || String(error);
}
