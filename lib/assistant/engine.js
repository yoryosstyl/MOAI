// Runs the assistant: our own model first (two places, "slots"), Mistral only when the visitor chooses it.
// Questions are never written to disk or to the logs.
import { createHash } from 'node:crypto';
import { readdir, readFile, unlink } from 'node:fs/promises';
import { buildCatalogue, instructions } from './catalogue';

const LLM = process.env.ASSISTANT_LLM_URL || 'http://llm:8080';
const MISTRAL_URL = 'https://api.eu.mistral.ai/v1/chat/completions';
const MISTRAL_MODEL = process.env.MISTRAL_MODEL || 'ministral-8b-2512';
const KEY_FILE = process.env.MISTRAL_KEY_FILE || '/run/secrets/mistral';
// The model's saved catalogues, named after their fingerprint, so a file always matches its name.
// The site sees the same folder to know which exist and to delete old ones; unset (on a laptop) means "try".
const SLOTS_DIR = process.env.ASSISTANT_SLOTS_DIR || '';
const slotFile = (hash) => `catalogue-${hash}.bin`;
const SILENCE_MS = 90000; // an answer stops only if nothing at all arrives for this long
const SLOTS = [0, 1];
const MAX_WAITING = 4;
const REFRESH_MS = Number(process.env.ASSISTANT_REFRESH_MS) || 10 * 60 * 1000;
const ANSWER_TOKENS = 220;

const state = {
  latest: null, // newest catalogue read from the database: { text, hash, links, count, system }
  checkedAt: 0,
  slotCat: {}, // per slot, the catalogue it holds in memory right now (null while it is being loaded)
  warming: null, // while one slot reads a new catalogue fresh (about 5 minutes): { since }
  retry: null, // timer for the next attempt after a failed load
  busy: new Set(), // slots handed out to a visitor (or to the loader)
  saved: null, // fingerprints of the catalogues saved in the model's folder
  waiting: [], // visitors who chose to wait for our model, first come first served
};

async function call(path, body, timeout) {
  const r = await fetch(LLM + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  });
  if (!r.ok) throw new Error(`model ${path.split('?')[0]} answered ${r.status}`);
  await r.arrayBuffer();
}

async function latest() {
  if (state.latest && Date.now() - state.checkedAt < REFRESH_MS) return state.latest;
  if (!state.saved) await readSaved();
  state.saved ??= new Set();
  try {
    const c = await buildCatalogue();
    const system = instructions(c.text);
    // The fingerprint covers the instructions too, so changing them also makes a fresh copy.
    state.latest = { ...c, system, hash: createHash('sha256').update(system).digest('hex').slice(0, 16) };
    state.checkedAt = Date.now();
  } catch (e) {
    if (!state.latest) throw e; // keep the last good one if the database hiccups
    console.error('assistant: catalogue refresh failed:', e.message);
  }
  return state.latest;
}

// Aborts when nothing has arrived for `ms`; every piece of the answer resets it.
function watchdog(ms) {
  const controller = new AbortController();
  let timer;
  const reset = () => {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(new Error('the model went silent')), ms);
  };
  reset();
  return { signal: controller.signal, reset, stop: () => clearTimeout(timer) };
}

// Which saved catalogues exist, read from the shared folder once and then kept up to date here.
function existsQuick(hash) {
  return state.saved.has(hash);
}
async function readSaved() {
  if (!SLOTS_DIR) return;
  const names = await readdir(SLOTS_DIR).catch(() => []);
  state.saved = new Set(names.map((n) => n.match(/^catalogue-([0-9a-f]{16})\.bin$/)?.[1]).filter(Boolean));
}
async function removeOld(keep) {
  if (!SLOTS_DIR) return;
  for (const n of await readdir(SLOTS_DIR).catch(() => [])) {
    if (/^catalogue-[0-9a-f]{16}\.bin$/.test(n) && n !== slotFile(keep)) await unlink(`${SLOTS_DIR}/${n}`).catch(() => {});
  }
  state.saved = new Set([keep]);
}

// Puts the newest catalogue into the slots, one slot at a time and only when that slot is free.
// From the saved file a slot takes under a second; a new catalogue is read fresh by ONE slot (about
// 5 minutes) while the other keeps answering from the previous catalogue, then copies the saved file.
// A timer also puts it back every ten minutes, so a restarted model gets its memory back quickly.
const FRESH_MS = 330000; // measured: 325 s for the 3,144-token catalogue (24/12/26)
function refreshModel(c, { periodic = false } = {}) {
  for (const s of SLOTS) {
    if (state.busy.has(s)) continue;
    const stale = state.slotCat[s]?.hash !== c.hash;
    const quick = SLOTS_DIR ? state.saved.has(c.hash) : true; // on a laptop: just try
    if (!stale && !(periodic && quick)) continue;
    if (!quick && state.warming) continue; // one slot reads it fresh; this one keeps answering meanwhile
    state.busy.add(s);
    loadSlot(s, c, quick)
      .then(
        (done) => done && latest().then((n) => refreshModel(n), () => {}), // the next slot can now copy it
        (e) => {
          console.error('assistant: loading the catalogue into the model failed:', e.message);
          clearTimeout(state.retry);
          state.retry = setTimeout(() => latest().then((n) => refreshModel(n), () => {}), 15000);
          state.retry.unref?.();
        }
      )
      .finally(() => {
        state.busy.delete(s);
        hand();
      });
    if (!quick) break;
  }
}
async function loadSlot(s, c, quick) {
  state.slotCat[s] = null; // its memory is about to change: never answer from a half-loaded slot
  if (quick) {
    try {
      await call(`/slots/${s}?action=restore`, { filename: slotFile(c.hash) }, 60000);
      state.slotCat[s] = c;
      return true;
    } catch {
      /* no file, or made with other settings: read it fresh below */
    }
  }
  if (state.warming) return false; // another slot is reading it; this one copies the file afterwards
  state.warming = { since: Date.now() };
  try {
    await call('/v1/chat/completions', {
      messages: [{ role: 'system', content: c.system }, { role: 'user', content: '.' }],
      max_tokens: 1, id_slot: s, cache_prompt: true,
    }, 900000);
    await call(`/slots/${s}?action=save`, { filename: slotFile(c.hash) }, 60000);
    state.saved.add(c.hash);
    await removeOld(c.hash);
    state.slotCat[s] = c;
    return true;
  } finally {
    state.warming = null;
  }
}

// Every ten minutes, put the catalogue back into each free slot (under a second each).
const timer = setInterval(() => {
  if (state.latest) latest().then((c) => refreshModel(c, { periodic: true }), () => {});
}, REFRESH_MS);
timer.unref?.();

const ready = () => SLOTS.some((s) => state.slotCat[s]);
function freeSlot() {
  return SLOTS.find((s) => !state.busy.has(s) && state.slotCat[s]);
}

// The catalogue a slot holds: answers in that slot must use exactly it, or the model rereads everything.
export const catalogueOf = (slot) => state.slotCat[slot];

// While no slot is ready yet (first start, or a model restart without a saved file): about how long.
export function starting() {
  if (ready()) return {};
  const left = state.warming ? Math.ceil((state.warming.since + FRESH_MS - Date.now()) / 60000) : 0;
  return { starting: true, minutes: left > 1 ? left : null };
}

// What a visitor gets right now. A local slot is reserved here, so two visitors never share one.
export async function plan(choice) {
  const c = await latest();
  refreshModel(c);
  // The visitor chooses before each question (or once per chat): Mistral, or our own model.
  if (choice === 'mistral') return { source: 'mistral', c };
  const free = state.waiting.length === 0 ? freeSlot() : undefined;
  if (free !== undefined) {
    state.busy.add(free);
    return { source: 'local', slot: free, c: state.slotCat[free] };
  }
  if (state.waiting.length < MAX_WAITING) return { source: 'wait', c };
  return { busy: true, waiting: state.waiting.length, full: true };
}

export async function status() {
  const c = await latest();
  refreshModel(c);
  return { ready: ready(), free: freeSlot() !== undefined, waiting: state.waiting.length };
}

// Waits for a free slot (first come, first served), already reserved when it arrives. Gives up after `ms`.
export function waitForSlot(ms, signal) {
  return new Promise((resolve, reject) => {
    const leave = (why) => {
      state.waiting = state.waiting.filter((x) => x !== entry);
      clearTimeout(entry.timer);
      reject(new Error(why));
    };
    const entry = { resolve, timer: setTimeout(() => leave('waited too long'), ms) };
    signal?.addEventListener('abort', () => leave('left the queue'), { once: true });
    state.waiting.push(entry);
    hand();
  });
}
function hand() {
  while (state.waiting.length) {
    const free = freeSlot();
    if (free === undefined) return;
    const entry = state.waiting.shift();
    clearTimeout(entry.timer);
    state.busy.add(free);
    entry.resolve(free);
  }
}
export const position = () => state.waiting.length;

// The question goes in alone: every extra word costs our model about 0.15 s before the first word
// (measured 23/12/26), and the instructions already say to answer in the question's language.
const messages = (c, question) => [
  { role: 'system', content: c.system },
  { role: 'user', content: question },
];

// Reads an OpenAI-style event stream and hands each piece of text to `onText`.
// Returns { cut: true } when the answer stopped at ANSWER_TOKENS instead of ending by itself.
async function pump(response, onText, silence) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  let finish = null;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return { cut: finish === 'length' };
    silence.reset();
    buf += decoder.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line.startsWith('data:') || line === 'data: [DONE]') continue;
      const choice = JSON.parse(line.slice(5)).choices?.[0];
      if (choice?.finish_reason) finish = choice.finish_reason;
      if (choice?.delta?.content) onText(choice.delta.content);
    }
  }
}

// `slot` must already be reserved (by plan or waitForSlot); it is released here, whatever happens.
export async function answerLocal(slot, question, onText, signal) {
  const silence = watchdog(SILENCE_MS);
  try {
    const c = state.slotCat[slot]; // exactly what this slot holds (the old catalogue, during a reload)
    const r = await fetch(`${LLM}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: messages(c, question), max_tokens: ANSWER_TOKENS, temperature: 0.3,
        repeat_penalty: 1.1, cache_prompt: true, stream: true, id_slot: slot }),
      signal: AbortSignal.any([signal, silence.signal]),
    });
    if (!r.ok) throw new Error(`model answered ${r.status}`);
    return await pump(r, onText, silence);
  } finally {
    silence.stop();
    state.busy.delete(slot);
    hand();
  }
}

// Mistral gets the question with e-mail addresses, phone numbers and web addresses hidden,
// plus the public catalogue. No name, account or IP address.
export const hidePersonal = (s) =>
  s.replace(/\S+@\S+\.\S+/g, '[…]').replace(/https?:\/\/\S+|www\.\S+/gi, '[…]').replace(/\+?\d[\d\s().-]{6,}\d/g, '[…]');

export async function answerMistral(c, question, onText, signal) {
  const key = (await readFile(KEY_FILE, 'utf8')).trim();
  const silence = watchdog(SILENCE_MS);
  const r = await fetch(MISTRAL_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: MISTRAL_MODEL, messages: messages(c, hidePersonal(question)),
      max_tokens: ANSWER_TOKENS, temperature: 0.3, stream: true }),
    signal: AbortSignal.any([signal, silence.signal]),
  });
  try {
    if (!r.ok) throw new Error(r.status === 402 ? 'mistral credits used up' : `mistral answered ${r.status}`);
    return await pump(r, onText, silence);
  } finally {
    silence.stop();
  }
}
