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
import FavoriteButton from '@/components/FavoriteButton';
import RatingDisplay from '@/components/RatingDisplay';
import ReviewForm from '@/components/ReviewForm';
import ReviewList from '@/components/ReviewList';
import { getToolkitFavoriteCount } from '@/utils/favorites';
import { getToolkitReviews, getUserReview, getToolkitAverageRating } from '@/utils/reviews';
import Linkify from '@/components/Linkify';
import { upper } from '@/lib/text';
import '../../projects/stage.css';

const typeBadgeClass = (type) =>
  type === 'Free' ? 'badge-free'
    : type === 'Open Source' ? 'badge-os'
    : type === 'Freemium' ? 'badge-fre'
    : 'badge-paid';

export default function ToolkitDetailPage() {
  const params = useRouteParams('toolkits');
  const router = useRouter();
  const { user } = useAuth();
  const { t, language } = useTranslation();
  const { translateContent, isTranslating } = useContentTranslation();
  const [toolkit, setToolkit] = useState(null);
  const [displayToolkit, setDisplayToolkit] = useState(null);
  const [loading, setLoading] = useState(true);
  const [favoriteCount, setFavoriteCount] = useState(0);
  const [averageRating, setAverageRating] = useState({ average: 0, count: 0 });
  const [reviews, setReviews] = useState([]);
  const [userReview, setUserReview] = useState(null);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [editingReview, setEditingReview] = useState(null);
  const [fullLogo, setFullLogo] = useState('');

  // Check if user is admin (same accounts as the rest of the site)
  const isAdmin = user?.email === 'gstylianopoulos@gmail.com' || user?.email === 'factanonverba2002@gmail.com';

  useEffect(() => {
    const fetchToolkitData = async () => {
      try {
        // Fetch toolkit
        const toolkitDoc = await getDoc(doc(db, 'toolkits', params.id));
        if (toolkitDoc.exists()) {
          setToolkit({ id: toolkitDoc.id, ...toolkitDoc.data() });
        }

        // Fetch favorites count
        const favCount = await getToolkitFavoriteCount(params.id);
        setFavoriteCount(favCount);

        // Fetch average rating
        const avgRating = await getToolkitAverageRating(params.id);
        setAverageRating(avgRating);

        // Fetch reviews
        await loadReviews();

        setLoading(false);
      } catch (error) {
        console.error('Error fetching toolkit data:', error);
        setLoading(false);
      }
    };

    if (params.id) {
      fetchToolkitData();
    }
  }, [params.id]);

  // Show inline thumbnail immediately; upgrade to the full logo once it loads.
  useEffect(() => {
    if (!toolkit) {
      setFullLogo('');
      return;
    }
    setFullLogo(toolkit.logoThumbnail || toolkit.logoUrl || '');
    if (toolkit.logoId) {
      loadImage(toolkit.logoId).then((full) => {
        if (full) setFullLogo(full);
      });
    }
  }, [toolkit]);

  // Translate content when language is English
  useEffect(() => {
    const translateToolkitContent = async () => {
      if (!toolkit) {
        setDisplayToolkit(null);
        return;
      }

      if (language === 'el') {
        // Greek selected - show original content
        setDisplayToolkit(toolkit);
      } else {
        // English selected - translate Greek content to English
        const translated = await translateContent(toolkit, ['name', 'description', 'popularUseCases', 'systemRequirements']);
        setDisplayToolkit(translated);
      }
    };

    translateToolkitContent();
  }, [toolkit, language, translateContent]);

  // Fetch user's review when user changes
  useEffect(() => {
    const fetchUserReview = async () => {
      if (user && params.id) {
        const review = await getUserReview(user.uid, params.id);
        setUserReview(review);
      } else {
        setUserReview(null);
      }
    };

    fetchUserReview();
  }, [user, params.id]);

  const loadReviews = async () => {
    const toolkitReviews = await getToolkitReviews(params.id);
    setReviews(toolkitReviews);
  };

  const handleReviewSubmitted = async () => {
    // Reload reviews and ratings
    await loadReviews();
    const avgRating = await getToolkitAverageRating(params.id);
    setAverageRating(avgRating);

    // Refresh user review
    if (user) {
      const review = await getUserReview(user.uid, params.id);
      setUserReview(review);
    }

    setShowReviewForm(false);
    setEditingReview(null);
  };

  const handleEditReview = (review) => {
    setEditingReview(review);
    setShowReviewForm(true);
  };

  const handleDelete = async () => {
    if (!confirm(t('toolkitDetail.deleteConfirm'))) return;

    try {
      if (toolkit?.logoId) {
        await deleteImage(toolkit.logoId);
      }
      await deleteDoc(doc(db, 'toolkits', params.id));
      router.push('/toolkits');
    } catch (error) {
      console.error('Error deleting toolkit:', error);
      alert(t('toolkitDetail.deleteFailed'));
    }
  };

  if (loading || isTranslating) {
    return (
      <div className="sfd flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4" style={{ color: 'var(--stage-muted)' }}>{isTranslating ? t('toolkitDetail.translating') || 'Translating...' : t('toolkitDetail.loading')}</p>
        </div>
      </div>
    );
  }

  if (!toolkit || !displayToolkit) {
    return (
      <div className="sfd flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-400 text-lg">{t('toolkitDetail.notFound')}</p>
          <Link href="/toolkits" className="mt-4 inline-block text-blue-400 hover:text-blue-300">
            ← {t('toolkitDetail.backToToolkits')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="sfd">
      {/* Top bar — back pill left, category/type + admin actions right */}
      <div className="bar">
        <Link href="/toolkits" className="back">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
          {t('toolkitDetail.backToToolkits')}
        </Link>
        <span style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          {isAdmin && (
            <>
              <Link href={`/toolkits/${toolkit.id}/edit`} className="bg-blue-600 text-white px-4 py-1.5 rounded-full text-xs font-semibold hover:bg-blue-700 transition">
                {t('toolkitDetail.edit')}
              </Link>
              <button onClick={handleDelete} className="border border-red-500 text-red-400 px-4 py-1.5 rounded-full text-xs font-semibold hover:bg-red-600 hover:text-white transition">
                {t('toolkitDetail.delete')}
              </button>
            </>
          )}
          <span className="cat">{upper(toolkit.category || '')}{toolkit.type ? ` · ${upper(toolkit.type)}` : ''}</span>
        </span>
      </div>

      {/* Header: logo beside the title */}
      <div className="title-block no-hero tk-head">
        <div className="tk-logo">
          {fullLogo ? (
            <img src={fullLogo} alt={toolkit.name} />
          ) : (
            <span className="fb">{toolkit.name.charAt(0).toUpperCase()}</span>
          )}
        </div>
        <div className="tk-main">
          <h1>{displayToolkit.name}<span>.</span></h1>
          <div className="byline">
            {toolkit.type && <span className={`badge ${typeBadgeClass(toolkit.type)}`}>{toolkit.type}</span>}
            {toolkit.category && <span className="chip">{toolkit.category}</span>}
            {toolkit.skillLevel && <span className="chip">{toolkit.skillLevel}</span>}
          </div>
          <div className="byline" style={{ marginTop: '14px', gap: '16px' }}>
            <FavoriteButton toolkitId={toolkit.id} showCount={true} favoriteCount={favoriteCount} />
            <RatingDisplay rating={averageRating.average} count={averageRating.count} size="sm" />
            {toolkit.author && (
              <span className="author-link" style={{ cursor: 'default' }}>
                {t('toolkitDetail.addedBy')} {toolkit.author}
              </span>
            )}
          </div>
          {/* The link is the most important element — always visible up top */}
          {toolkit.websiteUrl && (
            <div className="byline" style={{ marginTop: '18px', gap: '14px' }}>
              <a className="visit" href={toolkit.websiteUrl} target="_blank" rel="noopener noreferrer">
                {t('toolkitDetail.externalLink')}
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
              </a>
              <span className="mono-host">
                {(() => { try { return new URL(toolkit.websiteUrl).hostname.replace(/^www\./, ''); } catch { return toolkit.websiteUrl; } })()}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="body">
        <div className="desc">
          <p className="label">{upper(t('toolkitDetail.description'))}</p>
          <div className="tb"><Linkify text={displayToolkit.description} /></div>

          {displayToolkit.popularUseCases && (
            <>
              <p className="label">{upper(t('toolkitDetail.popularUseCases'))}</p>
              <div className="tb"><Linkify text={displayToolkit.popularUseCases} /></div>
            </>
          )}

          {displayToolkit.systemRequirements && (
            <>
              <p className="label">{upper(t('toolkitDetail.systemRequirements'))}</p>
              <div className="tb"><Linkify text={displayToolkit.systemRequirements} /></div>
            </>
          )}
        </div>

        <aside>
          {toolkit.platforms && toolkit.platforms.length > 0 && (
            <div>
              <p className="label">{upper(t('toolkitDetail.availablePlatforms'))}</p>
              <div className="tags">
                {toolkit.platforms.map((platform, index) => <span key={index}>{platform}</span>)}
              </div>
            </div>
          )}

          {toolkit.tags && toolkit.tags.length > 0 && (
            <div>
              <p className="label">{upper(t('toolkitDetail.tags'))}</p>
              <div className="tags">
                {toolkit.tags.map((tag, index) => <span key={index}>#{tag}</span>)}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Reviews */}
      <div className="reviews">
        <div className="rev-head">
          <p className="label" style={{ margin: 0 }}>{upper(t('toolkitDetail.reviews'))}</p>
          {user && !userReview && !showReviewForm && (
            <button onClick={() => setShowReviewForm(true)} className="bg-blue-600 text-white px-5 py-2 rounded-full text-sm font-semibold hover:bg-blue-700 transition">
              {t('toolkitDetail.writeReview')}
            </button>
          )}
        </div>

        {/* Review Form */}
        {showReviewForm && (
          <div className="mb-6">
            <ReviewForm
              toolkitId={toolkit.id}
              existingReview={editingReview || userReview}
              onReviewSubmitted={handleReviewSubmitted}
              onCancel={() => {
                setShowReviewForm(false);
                setEditingReview(null);
              }}
            />
          </div>
        )}

        {/* User's existing review (collapsed) */}
        {userReview && !showReviewForm && (
          <div className="mb-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-900 mb-1">{t('toolkitDetail.yourReview')}</p>
                <RatingDisplay rating={userReview.rating} size="sm" />
                {userReview.review && (
                  <p className="text-sm text-gray-700 mt-2">{userReview.review}</p>
                )}
              </div>
              <button
                onClick={() => handleEditReview(userReview)}
                className="text-sm text-blue-400 hover:text-blue-300"
              >
                {t('toolkitDetail.edit')}
              </button>
            </div>
          </div>
        )}

        {/* Reviews List */}
        <ReviewList
          reviews={reviews}
          currentUserId={user?.uid}
          onEditReview={handleEditReview}
        />
      </div>
    </div>
  );
}
