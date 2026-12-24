'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslation } from '@/contexts/LanguageContext';
import { upper } from '@/lib/text';
import '@/app/projects/stage.css';

// MOAI's assistant: a button in the corner and a small chat panel. It looks like the site's
// messages (same .sfd.msgs bubbles and composer); its own layout lives under .sfx in stage.css.

const HIDDEN_ON = ['/messages']; // the messages composer sits where the button would

// Our pages may come back as /projects/abc or https://moaiart.net/projects/abc: both count.
const ownPath = (url) => {
  const m = String(url).match(/^(?:https?:\/\/(?:www\.)?moaiart\.net)?(\/[A-Za-z0-9/_-]*)$/);
  return m ? m[1] : null;
};

// Shows the answer with **bold**, *italics* and [text](link); a link is clickable only if it is one of
// MOAI's own catalogue pages, otherwise only its text is shown. A bare page path such as
// (/projects/abc) becomes a short "open" link.
const PAGE = '(?:https?:\\/\\/(?:www\\.)?moaiart\\.net)?\\/(?:projects|news|toolkits)\\/[A-Za-z0-9]+';
function Answer({ text, links, open }) {
  // While the answer is still being written (or was stopped), a ** may have no partner yet: hide it.
  const pairs = text.split('**').length - 1;
  const shown = pairs % 2 ? text.slice(0, text.lastIndexOf('**')) + text.slice(text.lastIndexOf('**') + 2) : text;
  return render(shown, links, open, 'a');
}
function render(text, links, open, key) {
  const parts = [];
  const re = new RegExp(`\\[([^\\]\\n]+)\\]\\(([^)\\s]+)\\)|\\*\\*([^*\\n]+)\\*\\*|\\*([^*\\n]+)\\*|\\(?(${PAGE})\\)?`, 'g');
  let last = 0;
  let m;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const k = `${key}${m.index}`;
    if (m[3]) parts.push(<strong key={k}>{render(m[3], links, open, `${k}-`)}</strong>); // bold may hold a link
    else if (m[4]) parts.push(<em key={k}>{render(m[4], links, open, `${k}-`)}</em>);
    else if (m[5]) {
      const path = ownPath(m[5]);
      parts.push(path && links.includes(path) ? <Link key={k} href={path} className="sfx-page">{open}</Link> : '');
    } else {
      const path = ownPath(m[2]);
      parts.push(
        path && links.includes(path) ? (
          <Link key={k} href={path}>{m[1].replace(/\*\*/g, '')}</Link>
        ) : (
          m[1]
        )
      );
    }
    last = re.lastIndex;
  }
  parts.push(text.slice(last));
  return parts;
}

async function* events(response) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buf += decoder.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const name = block.match(/^event: (.*)$/m)?.[1];
      const data = block.match(/^data: (.*)$/m)?.[1];
      if (name) yield { name, data: data ? JSON.parse(data) : {} };
    }
  }
}

export default function Assistant() {
  const { t } = useTranslation();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]); // { who: 'me'|'moai', text, source?, state? }
  const [draft, setDraft] = useState('');
  const [working, setWorking] = useState(false);
  const [links, setLinks] = useState([]);
  const pending = useRef(null); // the question waiting for the visitor's choice
  const [always, setAlways] = useState(null); // 'local' | 'mistral' once the visitor ticks "don't ask again"
  const [tick, setTick] = useState(false);
  const stop = useRef(null);
  const end = useRef(null);
  const input = useRef(null);

  useEffect(() => {
    if (!open) return;
    fetch('/api/assistant', { cache: 'no-store' }).catch(() => {}); // starts readying our model
    input.current?.focus();
  }, [open]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [items]);
  useEffect(() => () => stop.current?.abort(), []);
  // Escape stops the answer being written (or leaves the waiting line); the visitor can then ask again.
  const halt = useRef(() => {});
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && halt.current();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  if (HIDDEN_ON.some((p) => pathname?.startsWith(p))) return null;

  const update = (fn) => setItems((list) => [...list.slice(0, -1), fn(list[list.length - 1])]);

  async function ask(question, choice) {
    setWorking(true);
    const controller = new AbortController();
    stop.current = controller;
    setItems((list) => [...list, { who: 'moai', text: '', state: 'thinking' }]);
    try {
      const r = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, choice }),
        signal: controller.signal,
      });
      if (!r.ok) {
        const { error } = await r.json().catch(() => ({}));
        update((x) => ({ ...x, state: 'error', error: t(`assistant.errors.${error || 'failed'}`) }));
        return;
      }
      for await (const ev of events(r)) {
        if (ev.name === 'busy') {
          pending.current = question;
          update((x) => ({ ...x, state: 'full' }));
        } else if (ev.name === 'links') setLinks(ev.data.list || []);
        else if (ev.name === 'queue') {
          if (ev.data.starting) pending.current = question; // offered Mistral while our model starts
          update((x) => ({ ...x, state: 'queue', ahead: ev.data.ahead, starting: ev.data.starting, minutes: ev.data.minutes }));
        } else if (ev.name === 'source') update((x) => ({ ...x, state: 'thinking', starting: false, source: ev.data.name }));
        else if (ev.name === 'text') update((x) => ({ ...x, state: 'writing', text: x.text + ev.data.t }));
        else if (ev.name === 'done') update((x) => ({ ...x, state: 'done', cut: Boolean(ev.data?.cut), text: ev.data?.cut ? x.text.trimEnd() + ' …' : x.text }));
        else if (ev.name === 'error') update((x) => ({ ...x, state: 'error', error: t(`assistant.errors.${ev.data.code}`) }));
      }
    } catch {
      if (!controller.signal.aborted) update((x) => ({ ...x, state: 'error', error: t('assistant.errors.failed') }));
    } finally {
      if (stop.current === controller) setWorking(false); // not when the visitor switched to Mistral meanwhile
    }
  }

  function send(e) {
    e?.preventDefault();
    const question = draft.trim();
    if (!question || working) return;
    setDraft('');
    pending.current = null;
    const list = (l) => [...l.filter((x) => !['pick', 'full'].includes(x.state)), { who: 'me', text: question }];
    if (always) {
      setItems(list);
      ask(question, always);
    } else {
      // Unless the visitor ticked "don't ask again", every question asks which model should answer.
      pending.current = question;
      setTick(false);
      setItems((l) => [...list(l), { who: 'moai', text: '', state: 'pick' }]);
    }
  }

  halt.current = () => {
    if (!working) return;
    stop.current?.abort(); // the server sees the visitor leave and stops our model at once
    pending.current = null;
    update((x) => (x.who === 'moai' ? { ...x, state: 'done', stopped: true, starting: false } : x));
    setWorking(false);
  };

  function choose(choice) {
    const question = pending.current;
    pending.current = null;
    if (tick) setAlways(choice);
    stop.current?.abort(); // leaves the waiting line, if this question was in it
    setItems((list) => list.slice(0, -1));
    ask(question, choice);
  }

  const status = (x) => {
    if (x.state === 'thinking') return t('assistant.thinking');
    if (x.state === 'error') return null;
    if (x.state === 'queue' && x.starting) return x.minutes ? t('assistant.starting').replace('{n}', x.minutes) : t('assistant.startingSoon');
    if (x.state === 'queue') return x.ahead ? t('assistant.queue').replace('{n}', x.ahead) : t('assistant.queueNext');
    return null;
  };

  return (
    <>
      {!open && (
        <button type="button" className="sfx-open" onClick={() => setOpen(true)} aria-haspopup="dialog">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
          </svg>
          {upper(t('assistant.button'))}
        </button>
      )}
      {open && (
        <section className="sfd msgs sfx" role="dialog" aria-label={t('assistant.title')}>
          <div className="msgs-head sfx-head">
            <h1>{upper(t('assistant.title'))}</h1>
            <button type="button" className="sfx-close" onClick={() => { halt.current(); setOpen(false); }} aria-label={t('assistant.close')}>
              ×
            </button>
          </div>

          <div className="sfx-thread" aria-live="polite">
            <div className="text-left">
              <div className="inline-block px-4 py-2 rounded-2xl break-words bg-gray-200 text-gray-900">
                <p className="text-sm whitespace-pre-wrap msg-text">{t('assistant.hello')}</p>
              </div>
            </div>
            {items.map((x, i) => (
              <div key={i} className={x.who === 'me' ? 'text-right' : 'text-left'}>
                {(x.text || status(x)) && (
                  <div className={`inline-block px-4 py-2 rounded-2xl break-words ${x.who === 'me' ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-900'}`}>
                    <p className={`text-sm whitespace-pre-wrap msg-text${status(x) && !x.text ? ' sfx-wait' : ''}`}>
                      {x.who === 'me' ? x.text : x.text ? <Answer text={x.text} links={links} open={t('assistant.open')} /> : status(x)}
                    </p>
                  </div>
                )}
                {x.state === 'pick' && (
                  <div className="sfx-choice">
                    <p>{t('assistant.pick')}</p>
                    <button type="button" onClick={() => choose('local')}>
                      <strong>{t('assistant.local')}</strong>
                      <span>{t('assistant.localNote')}</span>
                    </button>
                    <button type="button" onClick={() => choose('mistral')}>
                      <strong>{t('assistant.mistral')}</strong>
                      <span>{t('assistant.mistralNote')}</span>
                    </button>
                    <label className="sfx-tick">
                      <input type="checkbox" checked={tick} onChange={(e) => setTick(e.target.checked)} />
                      {t('assistant.remember')}
                    </label>
                  </div>
                )}
                {(x.state === 'full' || (x.state === 'queue' && x.starting)) && (
                  <div className="sfx-choice">
                    <p>{t(x.state === 'full' ? 'assistant.full' : 'assistant.instead')}</p>
                    <button type="button" onClick={() => choose('mistral')}>
                      <strong>{t('assistant.mistral')}</strong>
                      <span>{t('assistant.mistralNote')}</span>
                    </button>
                  </div>
                )}
                {x.cut && <small className="sfx-source">{t('assistant.cut')}</small>}
                {x.error && <p className="sfx-error" role="alert">{x.error}</p>}
                {x.stopped && <small className="sfx-source">{t('assistant.stopped')}</small>}
                {x.who === 'moai' && x.state === 'done' && !x.stopped && (
                  <small className="sfx-source">{t(x.source === 'mistral' ? 'assistant.byMistral' : 'assistant.byMoai')}</small>
                )}
              </div>
            ))}
            <div ref={end} />
          </div>

          <form onSubmit={send} className="sfx-compose">
            <div className="flex gap-2 items-end">
              <textarea
                ref={input}
                value={draft}
                maxLength={500}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) send(e);
                }}
                placeholder={t('assistant.placeholder')}
                rows="1"
                className="flex-1 px-4 py-2 resize-none"
              />
              {working ? (
                <button
                  type="button"
                  onClick={() => halt.current()}
                  title={t('assistant.stopHint')}
                  className="px-5 py-2 bg-blue-600 text-white hover:bg-blue-700 transition font-medium"
                >
                  {t('assistant.stop')}
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  className="px-5 py-2 bg-blue-600 text-white hover:bg-blue-700 transition disabled:opacity-50 disabled:cursor-not-allowed font-medium"
                >
                  {t('assistant.send')}
                </button>
              )}
            </div>
            {always && (
              <p className="sfx-note">
                {t('assistant.using')} {t(always === 'mistral' ? 'assistant.mistral' : 'assistant.local')} ·{' '}
                <button type="button" className="sfx-change" onClick={() => setAlways(null)}>{t('assistant.change')}</button>
              </p>
            )}
            <p className="sfx-note">{t('assistant.privacy')}</p>
          </form>
        </section>
      )}
    </>
  );
}
