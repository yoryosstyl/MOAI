'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { collection, getDocs, doc, getDoc, query, orderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { loadImage } from '@/lib/imageStore';
import { useTranslation } from '@/contexts/LanguageContext';
import { useContentTranslation } from '@/hooks/useContentTranslation';
import MessageProjectButton from '@/components/MessageProjectButton';
import Linkify from '@/components/Linkify';
import Link from 'next/link';
import './stage.css';

const pad = (n) => String(n).padStart(2, '0');

// Tags are sometimes stored as one comma-joined string — normalize to a flat list.
const normTags = (p) =>
  (p.tags || [])
    .flatMap((t) => String(t).split(','))
    .map((t) => t.trim())
    .filter(Boolean);

const firstSentence = (s) => {
  const m = String(s || '').match(/^[^.;·?!]{20,160}[.;?!]/);
  return (m ? m[0] : String(s || '').slice(0, 140) + '…').replace(/[.;]$/, '');
};

// Listing image: card (720px) > thumbnail > legacy string > thumbnailUrl.
const cardImage = (p) => {
  const first = p.images?.[0];
  if (first && typeof first === 'object') return first.card || first.thumbnail || p.thumbnailUrl || null;
  if (typeof first === 'string' && first) return first;
  return p.thumbnailUrl || null;
};

export default function ProjectsPage() {
  const router = useRouter();
  const { t, language } = useTranslation();
  const { translateItems, isTranslating } = useContentTranslation();
  const [projects, setProjects] = useState([]);
  const [projectOwners, setProjectOwners] = useState({});
  const [loading, setLoading] = useState(true);
  const [displayProjects, setDisplayProjects] = useState([]);
  const [q, setQ] = useState('');
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'educational' | 'performative'
  const [openId, setOpenId] = useState(null);
  const [fullImages, setFullImages] = useState({}); // projectId -> full-size data URL

  useEffect(() => {
    const fetchProjects = async () => {
      try {
        const qy = query(collection(db, 'projects'), orderBy('createdAt', 'desc'));
        const querySnapshot = await getDocs(qy);
        const projectsData = querySnapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        setProjects(projectsData);

        const owners = {};
        for (const project of projectsData) {
          if (project.ownerId && !owners[project.ownerId]) {
            try {
              const ownerDoc = await getDoc(doc(db, 'users', project.ownerId));
              if (ownerDoc.exists()) {
                owners[project.ownerId] = { uid: ownerDoc.id, ...ownerDoc.data() };
              }
            } catch (err) {
              console.error(`Error fetching owner ${project.ownerId}:`, err);
            }
          }
        }
        setProjectOwners(owners);
        setLoading(false);
      } catch (error) {
        console.error('Error fetching projects:', error);
        setLoading(false);
      }
    };
    fetchProjects();
  }, []);

  const authorName = (p) =>
    projectOwners[p.ownerId]?.displayName || p.ownerName || '—';

  // Stats come from the FULL dataset, not the filtered list.
  const stats = useMemo(() => ({
    works: projects.length,
    edu: projects.filter((p) => p.category === 'educational').length,
    perf: projects.filter((p) => p.category === 'performative').length,
    artists: new Set(projects.map((p) => p.ownerId || p.ownerName)).size,
  }), [projects]);

  // "Try" suggestions: the most frequent tags across all projects.
  const suggestions = useMemo(() => {
    const freq = {};
    projects.forEach((p) => normTags(p).forEach((tag) => {
      const k = tag.toLowerCase();
      freq[k] = freq[k] || { tag, n: 0 };
      freq[k].n += 1;
    }));
    return Object.values(freq)
      .sort((a, b) => b.n - a.n)
      .slice(0, 5)
      .map((x) => x.tag);
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return projects.filter((p) => {
      const matchesType =
        typeFilter === 'all' ||
        (typeFilter === 'educational' && p.category === 'educational') ||
        (typeFilter === 'performative' && p.category === 'performative');
      if (!matchesType) return false;
      if (!needle) return true;
      return [p.name, p.description, p.location, authorName(p), normTags(p).join(' ')]
        .join(' ')
        .toLowerCase()
        .includes(needle);
    });
  }, [projects, projectOwners, q, typeFilter]);

  // Translate content when language is English. Cancelled on re-run so a slow
  // stale request can never overwrite the result of a newer query.
  useEffect(() => {
    let cancelled = false;
    const translateContent = async () => {
      if (filteredProjects.length === 0) {
        setDisplayProjects([]);
        return;
      }
      if (language === 'el') {
        setDisplayProjects(filteredProjects);
      } else {
        const translated = await translateItems(filteredProjects, ['name', 'description']);
        if (!cancelled) setDisplayProjects(translated);
      }
    };
    translateContent();
    return () => { cancelled = true; };
  }, [filteredProjects, language]);

  // Lazily upgrade a project to its full-size image (images collection) the
  // first time it is needed — on hover for the spotlight zone, on open for the
  // panel. The small card/thumbnail stays visible until the full one arrives.
  const requestedFull = useMemo(() => new Set(), []);
  const ensureFullImage = (p) => {
    const first = p.images?.[0];
    if (!first || typeof first !== 'object' || !first.id || requestedFull.has(p.id)) return;
    requestedFull.add(p.id);
    loadImage(first.id).then((full) => {
      if (full) setFullImages((m) => ({ ...m, [p.id]: full }));
    });
  };

  // Accordion: one open at a time.
  const toggleOpen = (p) => {
    const next = openId === p.id ? null : p.id;
    setOpenId(next);
    if (next) ensureFullImage(p);
  };

  // Spotlight follows the cursor via CSS variables on the zone — no React state,
  // so the list never re-renders on mouse move.
  const handlePointerMove = (e) => {
    const row = e.target.closest('.row');
    const zone = row?.querySelector('.zone');
    if (!zone) return;
    const r = zone.getBoundingClientRect();
    zone.style.setProperty('--cx', `${e.clientX - r.left}px`);
    zone.style.setProperty('--cy', `${e.clientY - r.top}px`);
  };

  const typeOptions = [
    { key: 'all', label: t('projects.all'), n: stats.works },
    { key: 'educational', label: t('projects.educational'), n: stats.edu },
    { key: 'performative', label: t('projects.performative'), n: stats.perf },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <main className="sf">
        {/* Header */}
        <div className="head">
          <h1>{t('projects.title')}<span>.</span></h1>
          <dl className="stats">
            <div><dt>{t('projects.statWorks')}</dt><dd>{pad(stats.works)}</dd></div>
            <div><dt>{t('projects.statEducational')}</dt><dd>{pad(stats.edu)}</dd></div>
            <div><dt>{t('projects.statPerformative')}</dt><dd>{pad(stats.perf)}</dd></div>
            <div><dt>{t('projects.statArtists')}</dt><dd>{pad(stats.artists)}</dd></div>
          </dl>
        </div>

        {/* Search pill + type segments */}
        <div className="search">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" style={{ color: 'var(--sf-muted)' }}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          <label htmlFor="sf-q" className="sr">{t('projects.search')}</label>
          <input
            id="sf-q"
            type="search"
            placeholder={t('projects.searchAll')}
            autoComplete="off"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <div className="seg" role="group" aria-label={t('projects.category')}>
            {typeOptions.map((o) => (
              <button key={o.key} type="button" aria-pressed={typeFilter === o.key} onClick={() => setTypeFilter(o.key)}>
                {o.label} <small>{o.n}</small>
              </button>
            ))}
          </div>
        </div>

        {/* "Try" suggestions */}
        {suggestions.length > 0 && (
          <div className="try">
            <span>{t('projects.try')}</span>
            {suggestions.map((s) => (
              <button key={s} type="button" aria-pressed={q === s} onClick={() => setQ(q === s ? '' : s)}>
                {s}
              </button>
            ))}
          </div>
        )}

        {/* Loading state */}
        {(loading || isTranslating) && (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">{isTranslating ? t('projects.translating') || 'Translating...' : t('projects.loading')}</p>
          </div>
        )}

        {/* Stage frame */}
        {!loading && !isTranslating && (
          <section className="frame" aria-label={t('projects.title')}>
            <div className="frame-bar">
              <span>{pad(displayProjects.length)} {t('projects.results')}</span>
              <span>{t('projects.hoverHint')}</span>
            </div>
            <ol className="list" onPointerMove={handlePointerMove}>
              {displayProjects.map((p, i) => {
                const img = cardImage(p);
                const open = openId === p.id;
                const author = authorName(p);
                const tags = normTags(p);
                const panelImg = fullImages[p.id] || img;
                return (
                  <li key={p.id} className={`${img ? 'has-img' : 'no-img'} ${open ? 'li-open' : ''}`} onPointerEnter={img ? () => ensureFullImage(p) : undefined}>
                    <button className="row" type="button" aria-expanded={open} aria-controls={`panel-${p.id}`} onClick={() => toggleOpen(p)}>
                      {img && (
                        <span className="zone" aria-hidden="true">
                          <img className="base" src={panelImg} alt="" />
                          <img className="lit" src={panelImg} alt="" />
                        </span>
                      )}
                      <span className="row-in">
                        <span className="num">{pad(i + 1)}</span>
                        <span className="row-main">
                          <span className="row-title">{p.name || t('projects.untitledProject')}</span>
                          <span className="sub">{p.description || t('projects.noDescription')}</span>
                        </span>
                        <span className="meta">
                          {p.category && (
                            <span className={`badge ${p.category === 'educational' ? 'badge-edu' : 'badge-per'}`}>
                              {p.category === 'educational' ? t('projects.educational') : t('projects.performative')}
                            </span>
                          )}
                          <span className="author">{author}</span>
                        </span>
                        <span className="chev" aria-hidden="true">
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 9l6 6 6-6" /></svg>
                        </span>
                      </span>
                    </button>
                    <div className="panel" id={`panel-${p.id}`} hidden={!open}>
                      {panelImg ? (
                        <img
                          className="panel-img"
                          src={panelImg}
                          alt={p.name || ''}
                          onLoad={(e) => {
                            const im = e.currentTarget;
                            if (im.naturalHeight > im.naturalWidth) im.classList.add('portrait');
                          }}
                        />
                      ) : (
                        <blockquote>“{firstSentence(p.description)}”</blockquote>
                      )}
                      <div className="txt">
                        <h2>{p.name || t('projects.untitledProject')}</h2>
                        <p>{p.description ? <Linkify text={p.description} /> : t('projects.noDescription')}</p>
                        {tags.length > 0 && (
                          <div className="tags">{tags.map((tag, k) => <span key={k}>#{tag}</span>)}</div>
                        )}
                        <div className="actions">
                          <Link className="sf-btn" href={`/projects/${p.id}`}>{t('projects.viewProject')}</Link>
                          {p.ownerId && (
                            <MessageProjectButton
                              ownerId={p.ownerId}
                              ownerData={projectOwners[p.ownerId] || null}
                              showAvatar={false}
                              buttonText={`${t('projects.messageAuthor')} ${author}`}
                              className="sf-btn sf-btn-ghost"
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
            {displayProjects.length === 0 && (
              <p className="empty">
                {projects.length === 0
                  ? t('projects.noProjectsYet')
                  : `${t('projects.emptyNothing')} “${q}”. ${t('projects.emptyTry')}`}
              </p>
            )}
          </section>
        )}
      </main>

      {/* Add Project Button (fixed bottom right) */}
      <Link
        href="/projects/create"
        className="fixed bottom-8 right-8 bg-blue-600 text-white p-4 rounded-full shadow-lg hover:bg-blue-700 transition"
      >
        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
        </svg>
      </Link>

      {/* Support Section */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-8">
        <div className="bg-white rounded-lg shadow-sm p-6 flex items-center justify-center gap-6 flex-wrap">
          <img
            src="/support_lightTheme.png"
            alt="Ministry of Culture Support"
            className="h-16 w-auto object-contain dark:hidden"
          />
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
