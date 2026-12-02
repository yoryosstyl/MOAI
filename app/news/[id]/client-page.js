'use client';

import { useState, useEffect } from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { useTranslation } from '@/contexts/LanguageContext';
import { useContentTranslation } from '@/hooks/useContentTranslation';
import { doc, getDoc, deleteDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useRouteParams } from '@/hooks/useRouteParams';
import { loadImage, deleteImage } from '@/lib/imageStore';
import Linkify from '@/components/Linkify';
import '../../projects/stage.css';
import { upper } from '@/lib/text';

const firstSentence = (s) => {
  const m = String(s || '').match(/^[^.;·?!]{20,160}[.;?!]/);
  return (m ? m[0] : String(s || '').slice(0, 140) + '…').replace(/[.;]$/, '');
};

export default function NewsDetailPage() {
  const params = useRouteParams('news');
  const router = useRouter();
  const { user } = useAuth();
  const { t, language } = useTranslation();
  const { translateContent, isTranslating } = useContentTranslation();
  const [news, setNews] = useState(null);
  const [displayNews, setDisplayNews] = useState(null);
  const [loading, setLoading] = useState(true);
  const [fullImage, setFullImage] = useState('');

  // Check if user is admin
  const isAdmin = user?.email === 'gstylianopoulos@gmail.com' || user?.email === 'factanonverba2002@gmail.com';

  useEffect(() => {
    const fetchNews = async () => {
      try {
        const newsDoc = await getDoc(doc(db, 'news', params.id));
        if (newsDoc.exists()) {
          setNews({ id: newsDoc.id, ...newsDoc.data() });
        }
        setLoading(false);
      } catch (error) {
        console.error('Error fetching news:', error);
        setLoading(false);
      }
    };

    fetchNews();
  }, [params.id]);

  // Resolve the hero image: show the inline thumbnail immediately, then upgrade
  // to the full-size image once it loads. Legacy items only have imageUrl.
  useEffect(() => {
    if (!news) {
      setFullImage('');
      return;
    }
    setFullImage(news.imageThumbnail || news.imageUrl || '');
    if (news.imageId) {
      loadImage(news.imageId).then((full) => {
        if (full) setFullImage(full);
      });
    }
  }, [news]);

  // Translate content when language is English
  useEffect(() => {
    const translateNewsContent = async () => {
      if (!news) {
        setDisplayNews(null);
        return;
      }

      if (language === 'el') {
        // Greek selected - show original content
        setDisplayNews(news);
      } else {
        // English selected - translate Greek content to English
        const translated = await translateContent(news, ['title', 'description', 'content']);
        setDisplayNews(translated);
      }
    };

    translateNewsContent();
  }, [news, language, translateContent]);

  const handleDelete = async () => {
    if (!confirm(t('newsDetail.deleteConfirm'))) return;

    try {
      if (news?.imageId) {
        await deleteImage(news.imageId);
      }
      await deleteDoc(doc(db, 'news', params.id));
      router.push('/news');
    } catch (error) {
      console.error('Error deleting news:', error);
      alert(t('newsDetail.deleteFailed'));
    }
  };

  const formatDate = (timestamp) => {
    if (!timestamp) return '';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return date.toLocaleDateString(language === 'el' ? 'el-GR' : 'en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  if (loading || isTranslating) {
    return (
      <div className="sfd flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4" style={{ color: 'var(--stage-muted)' }}>{isTranslating ? t('newsDetail.translating') || 'Translating...' : t('newsDetail.loading')}</p>
        </div>
      </div>
    );
  }

  if (!news || !displayNews) {
    return (
      <div className="sfd flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-400 text-lg">{t('newsDetail.notFound')}</p>
          <Link href="/news" className="mt-4 inline-block text-blue-400 hover:text-blue-300">
            ← {t('newsDetail.backToNews')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="sfd">
      {/* Top bar — back pill left, date + admin actions right */}
      <div className="bar">
        <Link href="/news" className="back">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
          {t('newsDetail.backToNews')}
        </Link>
        <span style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          {isAdmin && (
            <>
              <Link href={`/news/${news.id}/edit`} className="bg-blue-600 text-white px-4 py-1.5 rounded-full text-xs font-semibold hover:bg-blue-700 transition">
                {t('newsDetail.edit')}
              </Link>
              <button onClick={handleDelete} className="border border-red-500 text-red-400 px-4 py-1.5 rounded-full text-xs font-semibold hover:bg-red-600 hover:text-white transition">
                {t('newsDetail.delete')}
              </button>
            </>
          )}
          <span className="cat">{upper(formatDate(news.publishedAt))}</span>
        </span>
      </div>

      {/* Hero — graded cover: blue tint, grain, vignette, slight softening.
          Portrait images keep their orientation over a blurred backdrop. */}
      {fullImage && (
        <div className="hero">
          <img className="bg" src={fullImage} alt="" aria-hidden="true" />
          <img
            className="fg"
            src={fullImage}
            alt={news.title}
            onLoad={(e) => {
              const i = e.currentTarget;
              if (i.naturalHeight > i.naturalWidth) i.closest('.hero')?.classList.add('portrait');
            }}
          />
        </div>
      )}

      {/* Title overlapping the hero's fade */}
      <div className={`title-block ${fullImage ? '' : 'no-hero'}`}>
        <h1>{displayNews.title}<span>.</span></h1>
        <div className="byline">
          <span className="date">{formatDate(news.publishedAt)}</span>
          {news.submitterName && <span className="author-link" style={{ cursor: 'default' }}>{news.submitterName}</span>}
        </div>
      </div>

      {/* No image: the blue serif quote carries the opening instead */}
      {!fullImage && (displayNews.description || displayNews.content) && (
        <blockquote className="quote">“{firstSentence(displayNews.description || displayNews.content)}”</blockquote>
      )}

      <div className="body">
        <div className="desc">
          {displayNews.description && <p className="lead"><Linkify text={displayNews.description} /></p>}
          <Linkify text={displayNews.content} />
        </div>

        <aside>
          {news.platforms && news.platforms.length > 0 && (
            <div>
              <p className="label">{t('newsDetail.relevantPlatformsUpper')}</p>
              <div className="tags">
                {news.platforms.map((platform, index) => <span key={index}>{platform}</span>)}
              </div>
            </div>
          )}

          {news.externalLink && (
            <div>
              <p className="label">{upper(t('newsDetail.readMore'))}</p>
              <div className="links">
                <a href={news.externalLink} target="_blank" rel="noopener noreferrer">
                  {(() => { try { return new URL(news.externalLink).hostname.replace(/^www\./, ''); } catch { return news.externalLink; } })()}
                </a>
              </div>
            </div>
          )}

          <div className="owner">
            <p className="label">{upper(t('newsDetail.submittedBy'))}</p>
            <div>
              <span className="name">{news.submitterName || t('newsDetail.unknown')}</span>
              {news.createdAt && (
                <span className="bio">{t('newsDetail.on')} {formatDate(news.createdAt)}</span>
              )}
              {news.updatedAt && news.updatedAt !== news.createdAt && (
                <span className="bio">{t('newsDetail.lastUpdated')} {formatDate(news.updatedAt)}</span>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
