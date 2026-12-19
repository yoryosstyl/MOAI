import {
  collection,
  query,
  where,
  orderBy,
  getDocs,
  addDoc,
  updateDoc,
  doc,
  serverTimestamp,
  getDoc,
  increment,
  writeBatch,
  deleteField,
  onSnapshot,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';

/**
 * Get or create a conversation between two users
 */
export async function getOrCreateConversation(userId1, user1Data, userId2, user2Data) {
  try {
    // Check if conversation already exists
    const conversationsRef = collection(db, 'conversations');
    const q = query(
      conversationsRef,
      where('participants', 'array-contains', userId1)
    );
    const querySnapshot = await getDocs(q);

    // Find conversation with both participants
    let existingConversation = null;
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      if (data.participants.includes(userId2)) {
        existingConversation = { id: doc.id, ...data };
      }
    });

    if (existingConversation) {
      return existingConversation;
    }

    // Create new conversation
    const newConversation = {
      participants: [userId1, userId2],
      participantData: {
        [userId1]: {
          name: user1Data.name,
          email: user1Data.email,
          photoURL: user1Data.photoURL || null,
        },
        [userId2]: {
          name: user2Data.name,
          email: user2Data.email,
          photoURL: user2Data.photoURL || null,
        },
      },
      lastMessage: '',
      lastMessageTimestamp: serverTimestamp(),
      lastMessageSenderId: null,
      unreadCount: {
        [userId1]: 0,
        [userId2]: 0,
      },
      deletedFor: {
        [userId1]: false,
        [userId2]: false,
      },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const docRef = await addDoc(conversationsRef, newConversation);
    return { id: docRef.id, ...newConversation };
  } catch (error) {
    console.error('Error getting or creating conversation:', error);
    throw error;
  }
}

/**
 * Get all conversations for a user
 */
export async function getUserConversations(userId) {
  try {
    const conversationsRef = collection(db, 'conversations');
    const q = query(
      conversationsRef,
      where('participants', 'array-contains', userId),
      orderBy('lastMessageTimestamp', 'desc')
    );
    const querySnapshot = await getDocs(q);

    const conversations = [];
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      // Hidden = deleted by this user with nothing newer since (see
      // isConversationHiddenFor) — a new message from the other side revives it.
      if (!isConversationHiddenFor(data, userId)) {
        conversations.push({ id: doc.id, ...data });
      }
    });

    return conversations;
  } catch (error) {
    console.error('Error fetching conversations:', error);
    return [];
  }
}

/**
 * Send a message in a conversation
 */
export async function sendMessage(conversationId, senderId, senderData, recipientId, text) {
  try {
    const batch = writeBatch(db);

    // Add message to messages subcollection
    const messagesRef = collection(db, 'conversations', conversationId, 'messages');
    const messageData = {
      conversationId,
      senderId,
      senderName: senderData.name,
      senderPhotoURL: senderData.photoURL || null,
      recipientId,
      text: text.trim(),
      readAt: null,
      deletedFor: [],
      createdAt: serverTimestamp(),
    };

    const messageRef = await addDoc(messagesRef, messageData);

    // Update conversation
    const conversationRef = doc(db, 'conversations', conversationId);
    batch.update(conversationRef, {
      lastMessage: text.trim(),
      lastMessageTimestamp: serverTimestamp(),
      lastMessageSenderId: senderId,
      [`unreadCount.${recipientId}`]: increment(1),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    return { id: messageRef.id, ...messageData };
  } catch (error) {
    console.error('Error sending message:', error);
    throw error;
  }
}

/**
 * Get messages for a conversation
 */
export async function getConversationMessages(conversationId, userId, deletedAtCutoff = null) {
  try {
    const messagesRef = collection(db, 'conversations', conversationId, 'messages');
    const q = query(messagesRef, orderBy('createdAt', 'asc'));
    const querySnapshot = await getDocs(q);

    const cutoffMs = deletedAtCutoff?.toMillis
      ? deletedAtCutoff.toMillis()
      : (typeof deletedAtCutoff === 'number' && deletedAtCutoff > 0 ? deletedAtCutoff : null);
    const messages = [];
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      // Skip messages deleted by this user, and — when they deleted the whole
      // conversation at some point — everything from before that deletion.
      const deletedByUser = data.deletedFor && data.deletedFor.includes(userId);
      const beforeCutoff = cutoffMs && data.createdAt && data.createdAt.toMillis() <= cutoffMs;
      if (!deletedByUser && !beforeCutoff) {
        messages.push({ id: doc.id, ...data });
      }
    });

    return messages;
  } catch (error) {
    console.error('Error fetching messages:', error);
    return [];
  }
}

/**
 * Mark all messages in a conversation as read
 */
export async function markMessagesAsRead(conversationId, userId) {
  try {
    const messagesRef = collection(db, 'conversations', conversationId, 'messages');
    const q = query(
      messagesRef,
      where('recipientId', '==', userId),
      where('readAt', '==', null)
    );
    const querySnapshot = await getDocs(q);

    const batch = writeBatch(db);
    const readTimestamp = serverTimestamp();

    querySnapshot.forEach((messageDoc) => {
      batch.update(messageDoc.ref, {
        readAt: readTimestamp,
      });
    });

    // Reset unread count in conversation
    const conversationRef = doc(db, 'conversations', conversationId);
    batch.update(conversationRef, {
      [`unreadCount.${userId}`]: 0,
    });

    await batch.commit();
  } catch (error) {
    console.error('Error marking messages as read:', error);
  }
}

/**
 * Delete a message (for one user only)
 */
export async function deleteMessage(conversationId, messageId, userId) {
  try {
    const messageRef = doc(db, 'conversations', conversationId, 'messages', messageId);
    const messageDoc = await getDoc(messageRef);

    if (messageDoc.exists()) {
      const currentDeletedFor = messageDoc.data().deletedFor || [];
      await updateDoc(messageRef, {
        deletedFor: [...currentDeletedFor, userId],
      });
    }
  } catch (error) {
    console.error('Error deleting message:', error);
    throw error;
  }
}

/**
 * Delete a conversation (for one user only)
 */
// Messenger semantics: deleting records WHEN this user deleted. The
// conversation stays hidden for them until the other side sends something
// newer — then it reappears showing only messages after the deletion.
export async function deleteConversation(conversationId, userId) {
  try {
    const conversationRef = doc(db, 'conversations', conversationId);
    await updateDoc(conversationRef, {
      [`deletedAt.${userId}`]: serverTimestamp(),
    });
  } catch (error) {
    console.error('Error deleting conversation:', error);
    throw error;
  }
}

// ---- Realtime listeners (replace the old polling) ----

// Live list of the user's visible conversations, newest first.
// Returns the unsubscribe function.
export function listenUserConversations(userId, callback) {
  const q = query(
    collection(db, 'conversations'),
    where('participants', 'array-contains', userId),
    orderBy('lastMessageTimestamp', 'desc')
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const conversations = [];
      snapshot.forEach((d) => {
        const data = d.data();
        if (!isConversationHiddenFor(data, userId)) {
          conversations.push({ id: d.id, ...data });
        }
      });
      callback(conversations);
    },
    (error) => console.error('Conversations listener failed:', error)
  );
}

// Live messages of one conversation, oldest first, respecting per-message
// deletions and the user's conversation-deletion cutoff (millis, 0 = none).
// Returns the unsubscribe function.
export function listenConversationMessages(conversationId, userId, cutoffMs, callback) {
  const q = query(
    collection(db, 'conversations', conversationId, 'messages'),
    orderBy('createdAt', 'asc')
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const messages = [];
      snapshot.forEach((d) => {
        const data = d.data();
        const deletedByUser = data.deletedFor && data.deletedFor.includes(userId);
        const beforeCutoff = cutoffMs > 0 && data.createdAt && data.createdAt.toMillis() <= cutoffMs;
        if (!deletedByUser && !beforeCutoff) {
          messages.push({ id: d.id, ...data });
        }
      });
      callback(messages);
    },
    (error) => console.error('Messages listener failed:', error)
  );
}

// Live total of unread messages across the user's visible conversations.
// Returns the unsubscribe function.
export function listenTotalUnreadCount(userId, callback) {
  return listenUserConversations(userId, (conversations) => {
    let total = 0;
    conversations.forEach((c) => { total += c.unreadCount?.[userId] || 0; });
    callback(total);
  });
}

// Fetch a single conversation document (used when a conversation targeted by
// URL is hidden from the list — e.g. re-initiating a deleted conversation).
export async function getConversation(conversationId) {
  try {
    const snap = await getDoc(doc(db, 'conversations', conversationId));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  } catch (error) {
    console.error('Error fetching conversation:', error);
    return null;
  }
}

// Upgrade a legacy boolean deletion (deletedFor, no timestamp) to the
// deletedAt model: history up to now stays hidden, new messages revive.
export async function upgradeLegacyDeletion(conversationId, userId) {
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      [`deletedAt.${userId}`]: serverTimestamp(),
      [`deletedFor.${userId}`]: deleteField(),
    });
  } catch (error) {
    console.error('Error upgrading legacy deletion:', error);
  }
}

// A conversation is hidden for a user when they deleted it and nothing newer
// has arrived since. Legacy docs only have the boolean deletedFor flag (no
// timestamp to compare), so those stay hidden for good.
export function isConversationHiddenFor(data, userId) {
  const del = data.deletedAt?.[userId];
  if (del) {
    const last = data.lastMessageTimestamp;
    return !last || last.toMillis() <= del.toMillis();
  }
  return !!data.deletedFor?.[userId];
}

/**
 * Block a user
 */
export async function blockUser(currentUserId, userToBlockId) {
  try {
    const userRef = doc(db, 'userPrivate', currentUserId);
    const userDoc = await getDoc(userRef);

    if (userDoc.exists()) {
      const currentBlockedUsers = userDoc.data().blockedUsers || [];
      if (!currentBlockedUsers.includes(userToBlockId)) {
        await updateDoc(userRef, {
          blockedUsers: [...currentBlockedUsers, userToBlockId],
        });
      }
    }
  } catch (error) {
    console.error('Error blocking user:', error);
    throw error;
  }
}

/**
 * Unblock a user
 */
export async function unblockUser(currentUserId, userToUnblockId) {
  try {
    const userRef = doc(db, 'userPrivate', currentUserId);
    const userDoc = await getDoc(userRef);

    if (userDoc.exists()) {
      const currentBlockedUsers = userDoc.data().blockedUsers || [];
      await updateDoc(userRef, {
        blockedUsers: currentBlockedUsers.filter((id) => id !== userToUnblockId),
      });
    }
  } catch (error) {
    console.error('Error unblocking user:', error);
    throw error;
  }
}

/**
 * Check if a user is blocked
 */
export async function isUserBlocked(currentUserId, otherUserId) {
  try {
    const userRef = doc(db, 'userPrivate', currentUserId);
    const userDoc = await getDoc(userRef);

    if (userDoc.exists()) {
      const blockedUsers = userDoc.data().blockedUsers || [];
      return blockedUsers.includes(otherUserId);
    }

    return false;
  } catch (error) {
    console.error('Error checking if user is blocked:', error);
    return false;
  }
}

/**
 * Get total unread message count for a user
 */
export async function getTotalUnreadCount(userId) {
  try {
    const conversations = await getUserConversations(userId);
    let totalUnread = 0;

    conversations.forEach((conversation) => {
      if (conversation.unreadCount && conversation.unreadCount[userId]) {
        totalUnread += conversation.unreadCount[userId];
      }
    });

    return totalUnread;
  } catch (error) {
    console.error('Error getting total unread count:', error);
    return 0;
  }
}
