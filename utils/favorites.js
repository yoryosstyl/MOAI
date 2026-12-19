import { list, create, remove } from '@/lib/pb';

// The id of the person's favorite for this toolkit, or null.
export async function checkIsFavorited(userId, toolkitId) {
  try {
    const found = await list('favorites', {
      filter: 'userId = {:userId} && toolkitId = {:toolkitId}',
      values: { userId, toolkitId },
    });
    return found[0]?.id || null;
  } catch (error) {
    console.error('Error checking favorite status:', error);
    return null;
  }
}

export const addFavorite = async (userId, toolkitId) => (await create('favorites', { userId, toolkitId })).id;

export const removeFavorite = (favoriteId) => remove('favorites', favoriteId);

export async function getToolkitFavoriteCount(toolkitId) {
  try {
    return (await list('favorites', { filter: 'toolkitId = {:toolkitId}', values: { toolkitId } })).length;
  } catch (error) {
    console.error('Error getting favorite count:', error);
    return 0;
  }
}
