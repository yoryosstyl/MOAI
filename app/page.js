'use client';

import Link from 'next/link';
import { useTranslation } from '@/contexts/LanguageContext';
import './projects/stage.css';
import { upper } from '@/lib/text';

const pad = (n) => String(n).padStart(2, '0');

// Renders the hero text with typographic structure, without changing a word:
// first block = lead; a short block ending in ':' becomes a mono eyebrow whose
// following short blocks form the offering cards; a final "label: names" block
// becomes the credits line; everything else is a normal paragraph.
function IntroRich({ text }) {
  const blocks = String(text || '').split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
  const out = [];
  let num = 0;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (i === 0) { out.push(<p key={i} className="lead">{b}</p>); continue; }
    if (b.length < 70 && b.endsWith(':')) {
      out.push(<p key={i} className="eyebrow">{upper(b)}</p>);
      const items = [];
      while (i + 1 < blocks.length && blocks[i + 1].length < 180) {
        const item = blocks[++i];
        const m = item.match(/^([^:]{2,40}):\s*(.+)$/s);
        items.push(
          <div key={i} className="offer">
            <span className="n">{pad(++num)}</span>
            {m ? (<><span className="term">{m[1]}: </span><span className="txt">{m[2]}</span></>)
               : (<span className="txt">{item}</span>)}
          </div>
        );
      }
      out.push(<div key={`g${i}`} className="offers">{items}</div>);
      continue;
    }
    const credit = i === blocks.length - 1 && b.match(/^([^:]{2,60}):\s*(.+)$/s);
    if (credit) {
      out.push(<p key={i} className="credits">{upper(credit[1])} · <b>{credit[2]}</b></p>);
      continue;
    }
    out.push(<p key={i} className="para">{b}</p>);
  }
  return <div className="introx">{out}</div>;
}

export default function Home() {
  const { t } = useTranslation();

  const entrances = [
    { href: '/projects', title: t('landing.features.projects.title'), desc: t('landing.features.projects.description') },
    { href: '/toolkits', title: t('landing.features.toolkits.title'), desc: t('landing.features.toolkits.description') },
    { href: '/login', title: t('landing.features.community.title'), desc: t('landing.features.community.description') },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <main className="sf">
        {/* Hero */}
        <div className="head">
          <h1>{t('landing.hero.title')}<span>.</span></h1>
        </div>
        <IntroRich text={t('landing.hero.subtitle')} />

        {/* The three entrances as stage rows */}
        <section className="frame" aria-label="MOAI">
          <div className="frame-bar">
            <span>MOAI</span>
            <span>{t('landing.clickToEnter')}</span>
          </div>
          <ol className="list">
            {entrances.map((e, i) => (
              <li key={e.href} className="no-img">
                <Link className="row" href={e.href}>
                  <span className="row-in">
                    <span className="num">{pad(i + 1)}</span>
                    <span className="row-main">
                      <span className="row-title">{e.title}</span>
                      <span className="sub">{e.desc}</span>
                    </span>
                    <span className="chev" aria-hidden="true">
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      </main>

      {/* Support Section */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-8">
        <div className="bg-white rounded-lg shadow-sm p-6 flex items-center justify-center gap-6 flex-wrap">
          {/* Light theme logo (visible on white background) */}
          <img
            src="/support_lightTheme.png"
            alt="Ministry of Culture Support"
            className="h-16 w-auto object-contain dark:hidden"
          />
          {/* Dark theme logo (visible on dark background) */}
          <img
            src="/support_darkTheme.png"
            alt="Ministry of Culture Support"
            className="h-16 w-auto object-contain hidden dark:block"
          />
          <p className="text-gray-600 text-sm text-center max-w-md">
            {t('landing.euFunding.text')}
          </p>
        </div>
      </div>
    </div>
  );
}
