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

  // Check if user is admin
  const isAdmin = user?.email === 'yoryos.styl@gmail.com' || user?.email === 'stavros.roussos@gmail.com';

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
      <div className="min-h-screen bg-gray-50 py-12 flex items-center justify-center">
        <div className="text-gray-600">{isTranslating ? t('toolkitDetail.translating') || 'Translating...' : t('toolkitDetail.loading')}</div>
      </div>
    );
  }

  if (!toolkit || !displayToolkit) {
    return (
      <div className="min-h-screen bg-gray-50 py-12">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">{t('toolkitDetail.notFound')}</h1>
          <Link href="/toolkits" className="text-blue-600 hover:text-blue-800">
            ← {t('toolkitDetail.backToToolkits')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Back Button */}
        <Link
          href="/toolkits"
          className="inline-flex items-center text-blue-600 hover:text-blue-800 mb-6"
        >
          <svg
            className="w-5 h-5 mr-1"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M15 19l-7-7 7-7"
            />
          </svg>
          {t('toolkitDetail.backToToolkits')}
        </Link>

        <div className="bg-white rounded-lg shadow-md overflow-hidden">
          {/* Header with Logo */}
          <div className="bg-gradient-to-br from-blue-500 to-purple-600 p-8">
            <div className="flex items-center gap-6">
              {/* Logo */}
              <div className="w-32 h-32 bg-white rounded-lg flex items-center justify-center">
                {fullLogo ? (
                  <img
                    src={fullLogo}
                    alt={toolkit.name}
                    className="w-28 h-28 object-contain"
                  />
                ) : (
                  <div className="text-blue-600 text-6xl font-bold">
                    {toolkit.name.charAt(0).toUpperCase()}
                  </div>
                )}
              </div>

              {/* Title and Badges */}
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-3 flex-wrap">
                  <span className="px-3 py-1 text-sm font-medium bg-white text-gray-800 rounded">
                    {toolkit.category}
                  </span>
                  <span
                    className={`px-3 py-1 text-sm font-medium rounded ${
                      toolkit.type === 'Free'
                        ? 'bg-green-100 text-green-800'
                        : toolkit.type === 'Open Source'
                        ? 'bg-blue-100 text-blue-800'
                        : toolkit.type === 'Freemium'
                        ? 'bg-yellow-100 text-yellow-800'
                        : 'bg-gray-100 text-gray-800'
                    }`}
                  >
                    {toolkit.type}
                  </span>
                  <span className="px-3 py-1 text-sm font-medium bg-white text-gray-800 rounded">
                    {toolkit.skillLevel}
                  </span>
                </div>

                <h1 className="text-4xl font-bold text-white mb-2">{displayToolkit.name}</h1>

                <div className="flex items-center gap-4 mb-3">
                  <div className="flex items-center gap-2">
                    <FavoriteButton
                      toolkitId={toolkit.id}
                      showCount={true}
                      favoriteCount={favoriteCount}
                    />
                  </div>
                  <div className="bg-white px-3 py-1.5 rounded-md">
                    <RatingDisplay
                      rating={averageRating.average}
                      count={averageRating.count}
                      size="sm"
                    />
                  </div>
                </div>

                <div className="flex items-center text-white text-sm">
                  <span>{t('toolkitDetail.addedBy')} {toolkit.author}</span>
                </div>

              </div>

              {/* Admin Actions */}
              {isAdmin && (
                <div className="flex flex-col gap-2">
                  <Link
                    href={`/toolkits/${toolkit.id}/edit`}
                    className="px-4 py-2 bg-white text-blue-600 rounded-md hover:bg-gray-100 transition text-center"
                  >
                    {t('toolkitDetail.edit')}
                  </Link>
                  <button
                    onClick={handleDelete}
                    className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 transition"
                  >
                    {t('toolkitDetail.delete')}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Content */}
          <div className="p-8">
            {/* Website Link - prominent CTA */}
            {toolkit.websiteUrl && (
              <div className="mb-8 p-4 bg-blue-50 border border-blue-200 rounded-lg flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <svg className="w-6 h-6 text-blue-600 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
                  </svg>
                  <span className="text-gray-700 text-sm truncate">{toolkit.websiteUrl}</span>
                </div>
                <a
                  href={toolkit.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center px-5 py-2.5 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition font-medium text-sm flex-shrink-0 ml-4"
                >
                  {t('toolkitDetail.externalLink')}
                  <svg className="w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                  </svg>
                </a>
              </div>
            )}

            {/* Description */}
            <div className="mb-8">
              <h2 className="text-2xl font-semibold text-gray-900 mb-3">{t('toolkitDetail.description')}</h2>
              <p className="text-gray-700 leading-relaxed whitespace-pre-wrap">{displayToolkit.description}</p>
            </div>

            {/* Platforms */}
            {toolkit.platforms && toolkit.platforms.length > 0 && (
              <div className="mb-8">
                <h2 className="text-2xl font-semibold text-gray-900 mb-3">{t('toolkitDetail.availablePlatforms')}</h2>
                <div className="flex flex-wrap gap-2">
                  {toolkit.platforms.map((platform, index) => (
                    <span
                      key={index}
                      className="px-4 py-2 bg-blue-100 text-blue-800 rounded-md font-medium"
                    >
                      {platform}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Tags */}
            {toolkit.tags && toolkit.tags.length > 0 && (
              <div className="mb-8">
                <h2 className="text-2xl font-semibold text-gray-900 mb-3">{t('toolkitDetail.tags')}</h2>
                <div className="flex flex-wrap gap-2">
                  {toolkit.tags.map((tag, index) => (
                    <span
                      key={index}
                      className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full text-sm"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Popular Use Cases */}
            {displayToolkit.popularUseCases && (
              <div className="mb-8">
                <h2 className="text-2xl font-semibold text-gray-900 mb-3">{t('toolkitDetail.popularUseCases')}</h2>
                <p className="text-gray-700 leading-relaxed whitespace-pre-wrap">
                  {displayToolkit.popularUseCases}
                </p>
              </div>
            )}

            {/* System Requirements */}
            {displayToolkit.systemRequirements && (
              <div className="mb-8">
                <h2 className="text-2xl font-semibold text-gray-900 mb-3">{t('toolkitDetail.systemRequirements')}</h2>
                <p className="text-gray-700 leading-relaxed whitespace-pre-wrap">
                  {displayToolkit.systemRequirements}
                </p>
              </div>
            )}

          </div>
        </div>

        {/* Reviews Section */}
        <div className="mt-8 bg-white rounded-lg shadow-md p-8">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-semibold text-gray-900">{t('toolkitDetail.reviews')}</h2>
            {user && !userReview && !showReviewForm && (
              <button
                onClick={() => setShowReviewForm(true)}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition"
              >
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
                  className="text-sm text-blue-600 hover:text-blue-800"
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
    </div>
  );
}
