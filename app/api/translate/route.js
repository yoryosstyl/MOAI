import { readFile, rename, writeFile } from 'node:fs/promises';
import { translate } from '@vitalets/google-translate-api';

// Google's free service refuses us when it gets too many requests. So every
// text is translated once and kept in a file for good, new texts are asked for
// one at a time, and after a refusal we leave Google alone for ten minutes.
const FILE = process.env.TRANSLATIONS_FILE || '.next/cache/translations.json';
const REST = 10 * 60 * 1000;
const keyOf = (text, targetLang) => JSON.stringify([targetLang, text]);

let store = null;
let queue = Promise.resolve();
let restUntil = 0;

function load() {
  store ??= readFile(FILE, 'utf8').then(
    (s) => new Map(JSON.parse(s).map((x) => [keyOf(x.text, x.targetLang), x])),
    (e) => {
      if (e.code === 'ENOENT') return new Map();
      store = null;
      throw e;
    }
  );
  return store;
}

async function translateNew(known, text, targetLang) {
  const key = keyOf(text, targetLang);
  if (known.has(key)) return known.get(key);
  if (Date.now() < restUntil) throw new Error('resting after a refusal');
  let result;
  try {
    result = await translate(text, { to: targetLang });
  } catch (error) {
    restUntil = Date.now() + REST;
    console.error('Translation refused:', error.name, '- next try in 10 minutes');
    throw error;
  }
  const entry = { text, targetLang, translatedText: result.text, detectedLanguage: result.raw?.src || 'unknown' };
  known.set(key, entry);
  await writeFile(`${FILE}.new`, JSON.stringify([...known.values()]));
  await rename(`${FILE}.new`, FILE);
  return entry;
}

export async function POST(request) {
  const { text, targetLang } = await request.json().catch(() => ({}));
  if (typeof text !== 'string' || !text || !['en', 'el'].includes(targetLang) || text.length > 20000) {
    return Response.json({ error: 'Missing text or targetLang parameter' }, { status: 400 });
  }
  if (!text.trim()) return Response.json({ translatedText: text });

  try {
    const known = await load();
    let entry = known.get(keyOf(text, targetLang));
    if (!entry) {
      const turn = queue.then(() => translateNew(known, text, targetLang));
      queue = turn.catch(() => {});
      entry = await turn;
    }
    return Response.json({ translatedText: entry.translatedText, detectedLanguage: entry.detectedLanguage });
  } catch {
    // The page shows the original text.
    return Response.json({ error: 'Translation not available right now' }, { status: 503 });
  }
}
