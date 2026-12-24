import { answerLocal, answerMistral, catalogueOf, plan, position, starting, status, waitForSlot } from '@/lib/assistant/engine';

// The assistant's one address. The page sends a question (and, after a "busy" answer, the
// visitor's choice) and gets back a stream of small events:
//   busy {waiting, full} · source {name} · queue {ahead, starting?, minutes?} · links {list} · text {t} · done {cut} · error {code}
// Questions are never stored or logged.

export const dynamic = 'force-dynamic';

const MAX_CHARS = 500;
const WAIT_MS = 420000; // longer than a first start of our model (about 5½ minutes)
const PER_VISITOR = { count: 10, windowMs: 10 * 60 * 1000 };
const seen = new Map(); // visitor address → times of recent questions, in memory only

function allowed(ip) {
  const now = Date.now();
  const recent = (seen.get(ip) || []).filter((t) => now - t < PER_VISITOR.windowMs);
  if (recent.length >= PER_VISITOR.count) return false;
  recent.push(now);
  seen.set(ip, recent);
  if (seen.size > 5000) for (const [k, v] of seen) if (!v.some((t) => now - t < PER_VISITOR.windowMs)) seen.delete(k);
  return true;
}

const NO_STORE = { 'Cache-Control': 'no-store, max-age=0' };
const json = (body, status = 200) => Response.json(body, { status, headers: NO_STORE });

// The page asks this when it opens the assistant: it also starts loading the catalogue into the model.
export async function GET() {
  try {
    return json(await status());
  } catch {
    return json({ ready: false, error: 'unavailable' }, 503);
  }
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad-request' }, 400);
  }
  const question = String(body?.question ?? '').trim();
  const choice = body?.choice === 'mistral' ? 'mistral' : 'local'; // 'local' waits in line when our model is busy
  if (!question) return json({ error: 'empty' }, 400);
  if (question.length > MAX_CHARS) return json({ error: 'too-long', max: MAX_CHARS }, 400);

  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  if (!allowed(ip)) return json({ error: 'too-many' }, 429);

  let route;
  try {
    route = await plan(choice);
  } catch {
    return json({ error: 'unavailable' }, 503);
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event, data = {}) => {
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          /* the visitor closed the page */
        }
      };
      try {
        if (route.busy) {
          send('busy', { waiting: route.waiting, full: route.full });
          return;
        }
        send('links', { list: route.c.links });
        const onText = (t) => send('text', { t });
        let end;
        if (route.source === 'mistral') {
          send('source', { name: 'mistral' });
          end = await answerMistral(route.c, question, onText, request.signal);
        } else {
          let slot = route.slot;
          if (route.source === 'wait') {
            send('queue', { ahead: position(), ...starting() });
            slot = await waitForSlot(WAIT_MS, request.signal);
            send('links', { list: catalogueOf(slot).links });
          }
          send('source', { name: 'local' });
          end = await answerLocal(slot, question, onText, request.signal);
        }
        send('done', { cut: Boolean(end?.cut) });
      } catch (e) {
        if (!request.signal.aborted) {
          console.error('assistant:', e.message); // the reason only, never the question
          send('error', { code: /credits/.test(e.message) ? 'mistral-empty' : /waited|silent/.test(e.message) ? 'timeout' : 'failed' });
        }
      } finally {
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
  });

  return new Response(stream, {
    headers: { ...NO_STORE, 'Content-Type': 'text/event-stream; charset=utf-8', 'X-Accel-Buffering': 'no' },
  });
}
