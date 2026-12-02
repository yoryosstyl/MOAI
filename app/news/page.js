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
import Linkify from '@/components/Linkify';
import '../projects/stage.css';

const pad = (n) => String(n).padStart(2, '0');

const firstSentence = (s) => {
  const m = String(s || '').match(/^[^.;·?!]{20,160}[.;?!]/);
  return (m ? m[0] : String(s || '').slice(0, 140) + '…').replace(/[.;]$/, '');
};

export default function NewsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { t, language } = useTranslation();
  const { translateItems, isTranslating } = useContentTranslation();
  const [news, setNews] = useState([]);
  const [filteredNews, setFilteredNews] = useState([]);
  const [displayNews, setDisplayNews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSubmittedMessage, setShowSubmittedMessage] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [fullImages, setFullImages] = useState({}); // newsId -> full-size data URL

  // Check if user is admin
  const isAdmin = user?.email === 'gstylianopoulos@gmail.com' || user?.email === 'factanonverba2002@gmail.com';

  // Check for submission success message
  useEffect(() => {
    if (searchParams.get('submitted') === 'true') {
      setShowSubmittedMessage(true);
      // Clear the URL parameter after a delay
      setTimeout(() => {
        router.replace('/news');
      }, 100);
    }
  }, [searchParams, router]);

  // Fetch all approved news
  useEffect(() => {
    const fetchNews = async () => {
      try {
        const newsRef = collection(db, 'news');
        const q = query(
          newsRef,
          where('status', '==', 'approved'),
          orderBy('publishedAt', 'desc')
        );
        const querySnapshot = await getDocs(q);

        const newsData = querySnapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));

        setNews(newsData);
        setFilteredNews(newsData);
        setLoading(false);
      } catch (error) {
        console.error('Error fetching news:', error);
        setLoading(false);
      }
    };

    fetchNews();
  }, []);

  // Filter news based on search query
  useEffect(() => {
    if (searchQuery) {
      const filtered = news.filter(
        (item) =>
          item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          item.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          item.content?.toLowerCase().includes(searchQuery.toLowerCase())
      );
      setFilteredNews(filtered);
    } else {
      setFilteredNews(news);
    }
  }, [searchQuery, news]);

  // Translate content when language is English. Cancelled on re-run so a slow
  // stale request can never overwrite the result of a newer query.
  useEffect(() => {
    let cancelled = false;
    const translateContent = async () => {
      if (filteredNews.length === 0) {
        setDisplayNews([]);
        return;
      }
      if (language === 'el') {
        setDisplayNews(filteredNews);
      } else {
        const translated = await translateItems(filteredNews, ['title', 'description', 'content']);
        if (!cancelled) setDisplayNews(translated);
      }
    };
    translateContent();
    return () => { cancelled = true; };
  }, [filteredNews, language, translateItems]);

  const formatDate = (timestamp) => {
    if (!timestamp) return '';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return date.toLocaleDateString(language === 'el' ? 'el-GR' : 'en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  // Stats come from the FULL dataset, not the filtered list.
  const stats = useMemo(() => {
    const year = new Date().getFullYear();
    return {
      items: news.length,
      thisYear: news.filter((n) => {
        const d = n.publishedAt?.toDate ? n.publishedAt.toDate() : null;
        return d && d.getFullYear() === year;
      }).length,
    };
  }, [news]);

  // Lazily upgrade an item to its full-size image on hover / open.
  const requestedFull = useMemo(() => new Set(), []);
  const ensureFullImage = (item) => {
    if (!item.imageId || requestedFull.has(item.id)) return;
    requestedFull.add(item.id);
    loadImage(item.imageId).then((full) => {
      if (full) setFullImages((m) => ({ ...m, [item.id]: full }));
    });
  };

  const toggleOpen = (item) => {
    const next = openId === item.id ? null : item.id;
    setOpenId(next);
    if (next) ensureFullImage(item);
  };

  // Spotlight follows the cursor via CSS variables — no re-render on mouse move.
  const handlePointerMove = (e) => {
    const row = e.target.closest('.row');
    const zone = row?.querySelector('.zone');
    if (!zone) return;
    const r = zone.getBoundingClientRect();
    zone.style.setProperty('--cx', `${e.clientX - r.left}px`);
    zone.style.setProperty('--cy', `${e.clientY - r.top}px`);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <main className="sf">
        {/* Header */}
        <div className="head">
          <h1>{t('news.title')}<span>.</span></h1>
          <dl className="stats">
            <div><dt>{t('news.statItems')}</dt><dd>{pad(stats.items)}</dd></div>
            <div><dt>{t('news.statThisYear')}</dt><dd>{pad(stats.thisYear)}</dd></div>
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
                <h3 className="text-sm font-semibold text-green-900 mb-1">{t('news.successTitle')}</h3>
                <p className="text-sm text-green-800">{t('news.successMessage')}</p>
              </div>
              <button onClick={() => setShowSubmittedMessage(false)} className="ml-auto text-green-600 hover:text-green-800">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>
        )}

        {/* Search pill + actions */}
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div className="search" style={{ flex: '1 1 320px' }}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" style={{ color: 'var(--sf-muted)' }}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            <label htmlFor="sf-nq" className="sr">{t('news.search')}</label>
            <input
              id="sf-nq"
              type="search"
              placeholder={t('news.search')}
              autoComplete="off"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          {isAdmin && (
            <Link href="/news/admin/review" className="bg-purple-600 text-white px-5 py-3 rounded-full text-sm font-semibold hover:bg-purple-700 transition whitespace-nowrap">
              {t('news.adminReview')}
            </Link>
          )}
          {user && (
            <Link href="/news/create" className="sf-btn whitespace-nowrap">
              {isAdmin ? t('news.add') : t('news.submit')}
            </Link>
          )}
        </div>

        {/* Loading */}
        {(loading || isTranslating) && (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">{isTranslating ? t('news.translating') || 'Translating...' : t('news.loading')}</p>
          </div>
        )}

        {/* Stage frame */}
        {!loading && !isTranslating && (
          <section className="frame" aria-label={t('news.title')}>
            <div className="frame-bar">
              <span>{pad(displayNews.length)} {t('projects.results')}</span>
              <span>{t('projects.hoverHint')}</span>
            </div>
            <ol className="list" onPointerMove={handlePointerMove}>
              {displayNews.map((item, i) => {
                const img = item.imageThumbnail || item.imageUrl || null;
                const open = openId === item.id;
                const panelImg = fullImages[item.id] || img;
                return (
                  <li key={item.id} className={`${img ? 'has-img' : 'no-img'} ${open ? 'li-open' : ''}`} onPointerEnter={img ? () => ensureFullImage(item) : undefined}>
                    <button className="row" type="button" aria-expanded={open} aria-controls={`news-panel-${item.id}`} onClick={() => toggleOpen(item)}>
                      {img && (
                        <span className="zone" aria-hidden="true">
                          <img className="base" src={panelImg} alt="" />
                          <img className="lit" src={panelImg} alt="" />
                        </span>
                      )}
                      <span className="row-in">
                        <span className="num">{pad(i + 1)}</span>
                        <span className="row-main">
                          <span className="row-title">{item.title}</span>
                          <span className="sub">{item.description}</span>
                        </span>
                        <span className="meta">
                          <span className="date">{formatDate(item.publishedAt)}</span>
                        </span>
                        <span className="chev" aria-hidden="true">
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 9l6 6 6-6" /></svg>
                        </span>
                      </span>
                    </button>
                    <div className="panel" id={`news-panel-${item.id}`} hidden={!open}>
                      {panelImg ? (
                        <img
                          className="panel-img"
                          src={panelImg}
                          alt={item.title}
                          onLoad={(e) => {
                            const im = e.currentTarget;
                            if (im.naturalHeight > im.naturalWidth) im.classList.add('portrait');
                          }}
                        />
                      ) : (
                        <blockquote>“{firstSentence(item.description || item.content)}”</blockquote>
                      )}
                      <div className="txt">
                        <h2>{item.title}</h2>
                        <p><Linkify text={item.description} /></p>
                        {item.platforms && item.platforms.length > 0 && (
                          <div className="tags">{item.platforms.map((p, k) => <span key={k}>{p}</span>)}</div>
                        )}
                        <div className="actions">
                          <Link className="sf-btn" href={`/news/${item.id}`}>{t('news.readArticle')}</Link>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
            {displayNews.length === 0 && (
              <p className="empty">
                {news.length === 0
                  ? t('news.noNewsYet')
                  : `${t('projects.emptyNothing')} “${searchQuery}”. ${t('news.adjustSearch')}`}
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
