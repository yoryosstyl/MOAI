import { pb, list, get, create } from '@/lib/pb';

// Counters, read marks and deletions are changed by the server
// (pb_hooks/messages.pb.js), so the browser only asks for them.
const WITH_PEOPLE = { expand: 'participants' };

// The conversation between two people; created if there is none yet.
export async function getOrCreateConversation(userId, otherUserId) {
  const find = async () => {
    const all = await list('conversations', { ...WITH_PEOPLE, sort: '-lastMessageTimestamp' });
    return all.find((c) => c.participants.includes(userId) && c.participants.includes(otherUserId));
  };
  const existing = await find();
  if (existing) return existing;
  try {
    return await create('conversations', { participants: [userId, otherUserId] });
  } catch (error) {
    // The other person may have started it a moment ago.
    const created = await find();
    if (created) return created;
    throw error;
  }
}

export const sendMessage = (conversationId, senderId, text) =>
  create('messages', { conversationId, senderId, text: text.trim() });

export async function markMessagesAsRead(conversationId) {
  try {
    await pb.send(`/api/moai/conversations/${conversationId}/read`, { method: 'POST' });
  } catch (error) {
    console.error('Error marking messages as read:', error);
  }
}

// Delete one message for the signed-in person only.
export const deleteMessage = (messageId) => pb.send(`/api/moai/messages/${messageId}/hide`, { method: 'POST' });

// Delete a conversation for the signed-in person only. Messenger semantics: it
// stays hidden until the other side writes again, then shows only what is newer.
export const deleteConversation = (conversationId) =>
  pb.send(`/api/moai/conversations/${conversationId}/hide`, { method: 'POST' });

export async function getConversation(conversationId) {
  try {
    return await get('conversations', conversationId, WITH_PEOPLE);
  } catch (error) {
    console.error('Error fetching conversation:', error);
    return null;
  }
}

// ---- Live updates ----

// Browsers keep a page you leave in memory for the Back button, together with its
// live connection, and allow only a few connections per site. So it is closed on
// leaving, and opened again in `live` if the person comes back.
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => pb.realtime.unsubscribe());
}

// Calls `callback` with fresh data now, on every change in `collection`, and
// after every reconnection (changes may have been missed while offline).
// Returns the function that stops it.
function live(collection, options, fetchAll, callback) {
  let stopped = false;
  let running = false;
  let again = false;

  const refresh = async () => {
    if (stopped) return;
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      const data = await fetchAll();
      if (!stopped) callback(data);
    } catch (error) {
      console.error(`Live ${collection} failed:`, error);
      // No connection, or the server is restarting: try again shortly.
      if (!error?.status || error.status >= 500) setTimeout(refresh, 3000);
    }
    running = false;
    if (again) {
      again = false;
      refresh();
    }
  };

  let subscriptions = [];
  const connect = () => {
    subscriptions = [
      pb.realtime.subscribe('PB_CONNECT', refresh),
      pb.collection(collection).subscribe('*', refresh, options),
    ];
    subscriptions.forEach((s) => s.catch((error) => console.error(`Live ${collection} not connected:`, error)));
    refresh();
  };
  const comeBack = (event) => { if (event.persisted) connect(); };
  window.addEventListener('pageshow', comeBack);
  connect();

  return () => {
    stopped = true;
    window.removeEventListener('pageshow', comeBack);
    subscriptions.forEach((s) => s.then((unsubscribe) => unsubscribe()).catch(() => {}));
  };
}

// Live list of the person's visible conversations, newest first.
export function listenUserConversations(userId, callback) {
  return live(
    'conversations',
    {},
    async () => {
      const all = await list('conversations', { ...WITH_PEOPLE, sort: '-lastMessageTimestamp' });
      return all.filter((c) => !isConversationHiddenFor(c, userId));
    },
    callback
  );
}

// Live messages of one conversation, oldest first, without the ones this person
// deleted and without anything up to `cutoffMs` (0 = no limit).
export function listenConversationMessages(conversationId, userId, cutoffMs, callback) {
  const filter = pb.filter('conversationId = {:id}', { id: conversationId });
  return live(
    'messages',
    { filter },
    async () => {
      const all = await list('messages', { filter, sort: 'createdAt', expand: 'senderId' });
      return all.filter((m) => !m.deletedFor.includes(userId) && m.createdAt.getTime() > cutoffMs);
    },
    callback
  );
}

// Live total of unread messages across the person's visible conversations.
export function listenTotalUnreadCount(userId, callback) {
  return listenUserConversations(userId, (conversations) =>
    callback(conversations.reduce((total, c) => total + (c.unreadCount?.[userId] || 0), 0))
  );
}

// Hidden = deleted by this person with nothing newer since. Old conversations
// only have the yes/no `deletedFor`, so those stay hidden.
export function isConversationHiddenFor(conversation, userId) {
  const deleted = conversation.deletedAt?.[userId];
  if (deleted) {
    const last = conversation.lastMessageTimestamp;
    return !last || last <= deleted;
  }
  return !!conversation.deletedFor?.[userId];
}
