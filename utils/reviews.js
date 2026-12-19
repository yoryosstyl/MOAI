import { list, create, update, remove } from '@/lib/pb';

export async function getToolkitReviews(toolkitId) {
  try {
    return await list('reviews', { filter: 'toolkitId = {:toolkitId}', values: { toolkitId }, sort: '-createdAt' });
  } catch (error) {
    console.error('Error fetching reviews:', error);
    return [];
  }
}

// The person's own review of this toolkit, or null.
export async function getUserReview(userId, toolkitId) {
  try {
    const found = await list('reviews', {
      filter: 'userId = {:userId} && toolkitId = {:toolkitId}',
      values: { userId, toolkitId },
    });
    return found[0] || null;
  } catch (error) {
    console.error('Error fetching user review:', error);
    return null;
  }
}

export async function saveReview({ userId, toolkitId, rating, review, existingReviewId = null }) {
  const data = { userId, toolkitId, rating, review: review || '' };
  const saved = existingReviewId ? await update('reviews', existingReviewId, data) : await create('reviews', data);
  return saved.id;
}

export const deleteReview = (reviewId) => remove('reviews', reviewId);

export function averageRating(reviews) {
  if (reviews.length === 0) return { average: 0, count: 0 };
  const total = reviews.reduce((sum, r) => sum + (r.rating || 0), 0);
  return { average: Math.round((total / reviews.length) * 10) / 10, count: reviews.length };
}

export const getToolkitAverageRating = async (toolkitId) => averageRating(await getToolkitReviews(toolkitId));
