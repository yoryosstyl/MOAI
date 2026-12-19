'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import UserAvatar from './UserAvatar';
import { getOrCreateConversation } from '@/utils/messages';
import { get } from '@/lib/pb';

/**
 * MessageProjectButton - Button to message a project owner
 * @param {string} ownerId - Project owner's user ID
 * @param {object} ownerData - Preloaded owner data (optional, to avoid refetch)
 * @param {boolean} showAvatar - Whether to show the owner avatar (default: true)
 * @param {string} buttonText - Custom button text
 * @param {string} className - Custom button classes (defaults to the solid blue style)
 */
export default function MessageProjectButton({
  ownerId,
  ownerData: preloadedOwnerData = null,
  showAvatar = true,
  buttonText = 'Message',
  className = 'px-3 py-1.5 bg-blue-600 text-white text-sm rounded-md hover:bg-blue-700 transition disabled:opacity-50 disabled:cursor-not-allowed',
}) {
  const router = useRouter();
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [ownerData, setOwnerData] = useState(preloadedOwnerData);

  const handleMessageOwner = async (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (!user) {
      alert('Please sign in to send messages');
      router.push('/login');
      return;
    }

    if (ownerId === user.uid) {
      alert("You can't message yourself");
      return;
    }

    setLoading(true);

    try {
      // Fetch owner data if not provided
      let owner = ownerData;
      if (!owner) {
        owner = await get('users', ownerId);
        if (owner) {
          setOwnerData(owner);
        } else {
          alert('User not found');
          setLoading(false);
          return;
        }
      }

      const conversation = await getOrCreateConversation(user.uid, ownerId);

      // Redirect to messages page with this conversation
      router.push(`/messages?conversation=${conversation.id}`);
    } catch (error) {
      console.error('Error starting conversation:', error);
      alert('Failed to start conversation');
    }

    setLoading(false);
  };

  // Don't show button if viewing own project
  if (user && ownerId === user.uid) {
    return null;
  }

  return (
    <div className="flex items-center gap-2">
      {showAvatar && ownerData && (
        <UserAvatar
          photoURL={ownerData.avatarThumbnail}
          name={ownerData.displayName || ownerData.email}
          size="sm"
        />
      )}
      <button
        onClick={handleMessageOwner}
        disabled={loading}
        className={className}
      >
        {loading ? 'Loading...' : buttonText}
      </button>
    </div>
  );
}
