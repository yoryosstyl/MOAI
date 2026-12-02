'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { useTranslation } from '@/contexts/LanguageContext';
import { useContentTranslation } from '@/hooks/useContentTranslation';
import { collection, query, where, orderBy, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { loadImage } from '@/lib/imageStore';
import FavoriteButton from '@/components/FavoriteButton';
import RatingDisplay from '@/components/RatingDisplay';
import Linkify from '@/components/Linkify';
import { getToolkitFavoriteCount } from '@/utils/favorites';
import { getToolkitAverageRating } from '@/utils/reviews';
import '../projects/stage.css';

const pad = (n) => String(n).padStart(2, '0');

const GRADS = [
  'linear-gradient(135deg,#2563eb,#9333ea)', 'linear-gradient(135deg,#0ea5e9,#2563eb)',
  'linear-gradient(135deg,#9333ea,#db2777)', 'linear-gradient(135deg,#16a34a,#0ea5e9)',
];

const typeBadgeClass = (type) =>
  type === 'Free' ? 'badge-free'
    : type === 'Open Source' ? 'badge-os'
    : type === 'Freemium' ? 'badge-fre'
    : 'badge-paid';

export default function ToolkitsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { t, language } = useTranslation();
  const { translateItems, isTranslating } = useContentTranslation();
  const [toolkits, setToolkits] = useState([]);
  const [filteredToolkits, setFilteredToolkits] = useState([]);
  const [displayToolkits, setDisplayToolkits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchFilters, setSearchFilters] = useState({
    search: '',
    category: '',
    type: '',
    skillLevel: '',
  });
  const [showSubmittedMessage, setShowSubmittedMessage] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [fullLogos, setFullLogos] = useState({}); // toolkitId -> full-size logo data URL

  // Check if user is admin
  const isAdmin = user?.email === 'gstylianopoulos@gmail.com' || user?.email === 'factanonverba2002@gmail.com';

  // Check for submission success message
  useEffect(() => {
    if (searchParams.get('submitted') === 'true') {
      setShowSubmittedMessage(true);
      // Clear the URL parameter after a delay
      setTimeout(() => {
        router.replace('/toolkits');
      }, 100);
    }
  }, [searchParams, router]);

  // Fetch all approved toolkits
  useEffect(() => {
    const fetchToolkits = async () => {
      try {
        const toolkitsRef = collection(db, 'toolkits');
        const q = query(
          toolkitsRef,
          where('status', '==', 'approved'),
          orderBy('createdAt', 'desc')
        );
        const querySnapshot = await getDocs(q);

        const toolkitsData = querySnapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));

        // Fetch favorites and ratings for each toolkit
        const toolkitsWithStats = await Promise.all(
          toolkitsData.map(async (toolkit) => {
            const [favoriteCount, ratingData] = await Promise.all([
              getToolkitFavoriteCount(toolkit.id),
              getToolkitAverageRating(toolkit.id),
            ]);

            return {
              ...toolkit,
              favoriteCount,
              averageRating: ratingData.average,
              reviewCount: ratingData.count,
            };
          })
        );

        setToolkits(toolkitsWithStats);
        setFilteredToolkits(toolkitsWithStats);
        setLoading(false);
      } catch (error) {
        console.error('Error fetching toolkits:', error);
        setLoading(false);
      }
    };

    fetchToolkits();
  }, []);

  // Filter toolkits based on search criteria
  useEffect(() => {
    let filtered = toolkits;

    if (searchFilters.search) {
      filtered = filtered.filter(
        (toolkit) =>
          toolkit.name.toLowerCase().includes(searchFilters.search.toLowerCase()) ||
          toolkit.description?.toLowerCase().includes(searchFilters.search.toLowerCase()) ||
          toolkit.tags?.some((tag) =>
            tag.toLowerCase().includes(searchFilters.search.toLowerCase())
          )
      );
    }

    if (searchFilters.category) {
      filtered = filtered.filter((toolkit) => toolkit.category === searchFilters.category);
    }

    if (searchFilters.type) {
      filtered = filtered.filter((toolkit) => toolkit.type === searchFilters.type);
    }

    if (searchFilters.skillLevel) {
      filtered = filtered.filter((toolkit) => toolkit.skillLevel === searchFilters.skillLevel);
    }

    setFilteredToolkits(filtered);
  }, [searchFilters, toolkits]);

  // Translate content when language is English. Cancelled on re-run so a slow
  // stale request can never overwrite the result of a newer query.
  useEffect(() => {
    let cancelled = false;
    const translateContent = async () => {
      if (filteredToolkits.length === 0) {
        setDisplayToolkits([]);
        return;
      }
      if (language === 'el') {
        setDisplayToolkits(filteredToolkits);
      } else {
        const translated = await translateItems(filteredToolkits, ['name', 'description', 'popularUseCases']);
        if (!cancelled) setDisplayToolkits(translated);
      }
    };
    translateContent();
    return () => { cancelled = true; };
  }, [filteredToolkits, language, translateItems]);

  const handleFilterChange = (filterName, value) => {
    setSearchFilters((prev) => ({ ...prev, [filterName]: value }));
  };

  const categories = [
    '3D & Animation',
    'Photo Editing',
    'Video Editing',
    'Music Production',
    'Graphic Design',
    'Game Development',
    'Web Development',
    'Writing & Publishing',
    'Other',
  ];

  const types = ['Free', 'Paid', 'Freemium', 'Open Source'];
  const skillLevels = ['Beginner-friendly', 'Intermediate', 'Professional/Advanced'];

  // Stats come from the FULL dataset, not the filtered list.
  const stats = useMemo(() => ({
    tools: toolkits.length,
    free: toolkits.filter((x) => x.type === 'Free' || x.type === 'Open Source').length,
    categories: new Set(toolkits.map((x) => x.category).filter(Boolean)).size,
  }), [toolkits]);

  // Lazily upgrade a toolkit to its full-size logo on hover / open.
  const requestedFull = useMemo(() => new Set(), []);
  const ensureFullLogo = (toolkit) => {
    if (!toolkit.logoId || requestedFull.has(toolkit.id)) return;
    requestedFull.add(toolkit.id);
    loadImage(toolkit.logoId).then((full) => {
      if (full) setFullLogos((m) => ({ ...m, [toolkit.id]: full }));
    });
  };

  const toggleOpen = (toolkit) => {
    const next = openId === toolkit.id ? null : toolkit.id;
    setOpenId(next);
    if (next) ensureFullLogo(toolkit);
  };

  const selects = [
    { key: 'category', empty: t('toolkits.allCategories'), options: categories },
    { key: 'type', empty: t('toolkits.allTypes'), options: types },
    { key: 'skillLevel', empty: t('toolkits.allLevels'), options: skillLevels },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <main className="sf">
        {/* Header */}
        <div className="head">
          <h1>{t('toolkits.title')}<span>.</span></h1>
          <dl className="stats">
            <div><dt>{t('toolkits.statTools')}</dt><dd>{pad(stats.tools)}</dd></div>
            <div><dt>{t('toolkits.statFree')}</dt><dd>{pad(stats.free)}</dd></div>
            <div><dt>{t('toolkits.statCategories')}</dt><dd>{pad(stats.categories)}</dd></div>
          </dl>
        </div>

        {/* Submission Success Message */}
        {showSubmittedMessage && (
          <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-6">
            <div className="flex items-start">
              <svg className="w-6 h-6 text-green-600 mr-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div>
                <h3 className="text-sm font-semibold text-green-900 mb-1">{t('toolkits.successTitle')}</h3>
                <p className="text-sm text-green-800">{t('toolkits.successMessage')}</p>
              </div>
              <button onClick={() => setShowSubmittedMessage(false)} className="ml-auto text-green-600 hover:text-green-800">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>
        )}

        {/* Search toolbar: input + the three filters as select pills, one fluid bar */}
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div className="search" style={{ flex: '1 1 420px' }}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" style={{ color: 'var(--sf-muted)' }}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            <label htmlFor="sf-tq" className="sr">{t('toolkits.searchLabel')}</label>
            <input
              id="sf-tq"
              type="search"
              placeholder={t('toolkits.search')}
              autoComplete="off"
              value={searchFilters.search}
              onChange={(e) => handleFilterChange('search', e.target.value)}
            />
            {selects.map((s) => (
              <div key={s.key} className={`fsel ${searchFilters[s.key] ? 'on' : ''}`}>
                <label htmlFor={`fsel-${s.key}`} className="sr">{s.empty}</label>
                <select
                  id={`fsel-${s.key}`}
                  value={searchFilters[s.key]}
                  onChange={(e) => handleFilterChange(s.key, e.target.value)}
                >
                  <option value="">{s.empty}</option>
                  {s.options.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
            ))}
          </div>
          {isAdmin && (
            <Link href="/toolkits/admin/review" className="bg-purple-600 text-white px-5 py-3 rounded-full text-sm font-semibold hover:bg-purple-700 transition whitespace-nowrap">
              {t('toolkits.adminReview')}
            </Link>
          )}
          {user && (
            <Link href="/toolkits/create" className="sf-btn whitespace-nowrap">
              {isAdmin ? t('toolkits.add') : t('toolkits.submit')}
            </Link>
          )}
        </div>

        {/* Loading */}
        {(loading || isTranslating) && (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">{isTranslating ? t('toolkits.translating') || 'Translating...' : t('toolkits.loading')}</p>
          </div>
        )}

        {/* Stage frame */}
        {!loading && !isTranslating && (
          <section className="frame" aria-label={t('toolkits.title')}>
            <div className="frame-bar">
              <span>{pad(displayToolkits.length)} {t('projects.results')}</span>
              <span>{t('projects.hoverHint')}</span>
            </div>
            <ol className="list">
              {displayToolkits.map((toolkit, i) => {
                const logo = fullLogos[toolkit.id] || toolkit.logoThumbnail || toolkit.logoUrl || null;
                const open = openId === toolkit.id;
                return (
                  <li key={toolkit.id} className={`no-img ${open ? 'li-open' : ''}`} onPointerEnter={() => ensureFullLogo(toolkit)}>
                    <button className="row" type="button" aria-expanded={open} aria-controls={`tk-panel-${toolkit.id}`} onClick={() => toggleOpen(toolkit)}>
                      <span className="row-in">
                        <span className="num">{pad(i + 1)}</span>
                        <span className="logo-chip">
                          {logo ? (
                            <img src={logo} alt="" aria-hidden="true" />
                          ) : (
                            <span className="fb2" style={{ background: GRADS[i % GRADS.length] }}>{toolkit.name.charAt(0).toUpperCase()}</span>
                          )}
                        </span>
                        <span className="row-main">
                          <span className="row-title">{toolkit.name}</span>
                          <span className="sub">{toolkit.description}</span>
                        </span>
                        <span className="meta">
                          {toolkit.type && <span className={`badge ${typeBadgeClass(toolkit.type)}`}>{toolkit.type}</span>}
                          <span className="author">
                            {toolkit.reviewCount > 0 ? `★ ${Number(toolkit.averageRating).toFixed(1)} (${toolkit.reviewCount})` : ''}
                            {toolkit.favoriteCount > 0 ? `${toolkit.reviewCount > 0 ? ' · ' : ''}♥ ${toolkit.favoriteCount}` : ''}
                          </span>
                        </span>
                        <span className="chev" aria-hidden="true">
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 9l6 6 6-6" /></svg>
                        </span>
                      </span>
                    </button>
                    <div className="panel" id={`tk-panel-${toolkit.id}`} hidden={!open}>
                      {logo && (
                        <div className="panel-logo"><img src={logo} alt={toolkit.name} /></div>
                      )}
                      <div className="txt">
                        <h2>{toolkit.name}</h2>
                        <p><Linkify text={toolkit.description} /></p>
                        <div className="tags">
                          {toolkit.category && <span>{toolkit.category}</span>}
                          {toolkit.skillLevel && <span>{toolkit.skillLevel}</span>}
                          {(toolkit.tags || []).map((tag, k) => <span key={k}>#{tag}</span>)}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                          <FavoriteButton toolkitId={toolkit.id} showCount={true} favoriteCount={toolkit.favoriteCount || 0} />
                          <RatingDisplay rating={toolkit.averageRating || 0} count={toolkit.reviewCount || 0} size="sm" />
                        </div>
                        <div className="actions">
                          {toolkit.websiteUrl && (
                            <a className="sf-btn" href={toolkit.websiteUrl} target="_blank" rel="noopener noreferrer">
                              {t('toolkits.visitWebsite')}
                            </a>
                          )}
                          <Link className="sf-btn sf-btn-ghost" href={`/toolkits/${toolkit.id}`}>{t('toolkits.viewToolkit')}</Link>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
            {displayToolkits.length === 0 && (
              <p className="empty">
                {toolkits.length === 0 ? t('toolkits.noToolkitsYet') : t('toolkits.adjustFilters')}
              </p>
            )}
          </section>
        )}
      </main>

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
