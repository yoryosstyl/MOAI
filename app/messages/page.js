'use client';

import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import ConversationList from '@/components/ConversationList';
import MessageThread from '@/components/MessageThread';
import UserAvatar from '@/components/UserAvatar';
import {
  listenUserConversations,
  listenConversationMessages,
  sendMessage,
  markMessagesAsRead,
  deleteMessage,
  deleteConversation,
  getConversation,
  upgradeLegacyDeletion,
} from '@/utils/messages';
import '../projects/stage.css';

export default function MessagesPage() {
  const searchParams = useSearchParams();
  const conversationIdFromUrl = searchParams?.get('conversation');
  const { user, userProfile } = useAuth();
  const [conversations, setConversations] = useState([]);
  // Selection is tracked by ID (a stable string), never by object identity:
  // the polled lists create fresh objects every time, and an object-based
  // selection would re-trigger the messages effect on every poll.
  const [selectedId, setSelectedId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);

  // A conversation targeted by URL may be hidden from the list (the user once
  // deleted it and is now re-initiating). It is fetched directly so the thread
  // can open; sending a message then revives it in the list.
  const [urlConversation, setUrlConversation] = useState(null);

  const selectedConversation =
    conversations.find((c) => c.id === selectedId) ||
    (urlConversation?.id === selectedId ? urlConversation : null);
  // If this user once deleted the conversation and it was revived by a newer
  // message, only messages after that deletion are shown. Kept as a NUMBER so
  // the polls' fresh objects can't re-trigger the messages effect.
  const deletedCutoffMs = selectedConversation?.deletedAt?.[user?.uid]?.toMillis?.() || 0;

  // Live conversations list
  useEffect(() => {
    if (!user) return;

    const unsubscribe = listenUserConversations(user.uid, (convs) => {
      setConversations(convs);
      setLoading(false);

      // Auto-select conversation from URL parameter (idempotent: once a
      // selection exists, later snapshots never override it)
      if (conversationIdFromUrl) {
        setSelectedId((prev) => prev ?? conversationIdFromUrl);
      }
    });
    return unsubscribe;
  }, [user, conversationIdFromUrl]);

  // Live messages of the selected conversation. The loading state shows only
  // until the first snapshot, so later updates never unmount the composer.
  useEffect(() => {
    if (!selectedId || !user) {
      setMessages([]);
      return;
    }

    setLoadingMessages(true);
    let first = true;
    const unsubscribe = listenConversationMessages(selectedId, user.uid, deletedCutoffMs, (msgs) => {
      setMessages(msgs);
      if (first) {
        first = false;
        setLoadingMessages(false);
      }
    });
    return unsubscribe;
  }, [selectedId, user, deletedCutoffMs]);

  // While a conversation is open, any unread counter on it gets cleared —
  // this is the single mark-as-read mechanism. Clearing it triggers a
  // conversations snapshot where the counter is 0, so it never loops.
  const selectedUnread = selectedConversation?.unreadCount?.[user?.uid] || 0;
  useEffect(() => {
    if (!selectedId || !user || selectedUnread === 0) return;
    markMessagesAsRead(selectedId, user.uid);
  }, [selectedId, user, selectedUnread]);

  // If the URL points at a conversation that never shows up in the list,
  // fetch it directly (upgrading a legacy boolean deletion to deletedAt first,
  // so the new revive semantics apply from here on).
  useEffect(() => {
    const fetchHidden = async () => {
      if (!conversationIdFromUrl || !user || loading) return;
      if (conversations.some((c) => c.id === conversationIdFromUrl)) return;
      if (urlConversation?.id === conversationIdFromUrl) return;

      let conv = await getConversation(conversationIdFromUrl);
      if (!conv || !conv.participants?.includes(user.uid)) return;

      if (conv.deletedFor?.[user.uid] && !conv.deletedAt?.[user.uid]) {
        await upgradeLegacyDeletion(conv.id, user.uid);
        conv = await getConversation(conv.id);
        if (!conv) return;
      }
      setUrlConversation(conv);
    };
    fetchHidden();
  }, [conversationIdFromUrl, user, loading, conversations, urlConversation]);

  const handleSelectConversation = (conversation) => {
    setSelectedId(conversation.id);
  };

  const handleSendMessage = async (text) => {
    if (!selectedConversation || !user || !userProfile) return;

    const otherUserId = selectedConversation.participants.find((id) => id !== user.uid);
    const senderData = {
      name: userProfile.displayName || user.email,
      photoURL: userProfile.avatarThumbnail || userProfile.avatarUrl || null,
    };

    try {
      await sendMessage(selectedConversation.id, user.uid, senderData, otherUserId, text);
      // the live listeners pick up the new message and the list update
    } catch (error) {
      console.error('Error sending message:', error);
      throw error;
    }
  };

  const handleDeleteConversation = async (conversation) => {
    const otherName = getOtherParticipant(conversation)?.name || 'this user';
    if (!confirm(`Delete the conversation with ${otherName}?\n\nThis cannot be undone: the history disappears from your account for good. If ${otherName} writes to you again, the conversation will reappear with only the new messages.`)) return;

    try {
      await deleteConversation(conversation.id, user.uid);
      if (conversation.id === selectedId) setSelectedId(null);
      // the conversations snapshot removes it from the list
    } catch (error) {
      console.error('Error deleting conversation:', error);
      alert('Failed to delete conversation');
    }
  };

  const handleDeleteMessage = async (messageId) => {
    if (!confirm('Delete this message? (It will only be deleted for you)')) return;

    try {
      await deleteMessage(selectedConversation.id, messageId, user.uid);
      // the messages snapshot drops it from the thread
    } catch (error) {
      console.error('Error deleting message:', error);
      alert('Failed to delete message');
    }
  };

  // Get other participant data
  const getOtherParticipant = (conversation) => {
    if (!conversation || !user) return null;
    const otherUserId = conversation.participants.find((id) => id !== user.uid);
    return conversation.participantData?.[otherUserId] || null;
  };

  const otherUser = getOtherParticipant(selectedConversation);

  return (
    <ProtectedRoute>
      {/* 100vh minus the sticky navbar (4rem), so the composer sits exactly at
          the bottom of the viewport without page scroll */}
      <div className="sfd msgs h-[calc(100vh-4rem)]" style={{ minHeight: 0 }}>
        {/* Header */}
        <div className="msgs-head">
          <h1>Messages<span style={{ color: 'var(--blue)' }}>.</span></h1>
        </div>

        {/* Main Content */}
        <div className="flex-1 flex overflow-hidden">
          {/* Conversations List */}
          <div className="w-full md:w-96 bg-white border-r border-gray-200 flex flex-col">
            <div className="p-4 border-b border-gray-200">
              <h2 className="font-semibold text-gray-700">Conversations</h2>
            </div>
            <div className="flex-1 overflow-hidden">
              {loading ? (
                <div className="flex items-center justify-center h-full">
                  <p className="text-gray-500">Loading conversations...</p>
                </div>
              ) : (
                <ConversationList
                  conversations={conversations}
                  currentUserId={user?.uid}
                  selectedConversationId={selectedConversation?.id}
                  onSelectConversation={handleSelectConversation}
                  onDeleteConversation={handleDeleteConversation}
                />
              )}
            </div>
          </div>

          {/* Message Thread */}
          <div className="flex-1 flex flex-col bg-gray-50">
            {selectedConversation ? (
              <>
                {/* Thread Header */}
                <div className="bg-white border-b border-gray-200 px-6 py-4 flex items-center gap-3">
                  <UserAvatar
                    photoURL={otherUser?.photoURL}
                    name={otherUser?.name}
                    size="md"
                  />
                  <div className="flex-1">
                    <h3 className="font-semibold text-gray-900">{otherUser?.name || 'Unknown User'}</h3>
                    <p className="text-sm text-gray-500">{otherUser?.email}</p>
                  </div>
                  {/* Future: Add block user button here */}
                </div>

                {/* Messages */}
                {loadingMessages ? (
                  <div className="flex-1 flex items-center justify-center">
                    <p className="text-gray-500">Loading messages...</p>
                  </div>
                ) : (
                  <MessageThread
                    messages={messages}
                    currentUserId={user?.uid}
                    otherUser={otherUser}
                    onSendMessage={handleSendMessage}
                    onDeleteMessage={handleDeleteMessage}
                  />
                )}
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-gray-400">
                <svg
                  className="w-20 h-20 mb-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.5}
                    d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                  />
                </svg>
                <p className="text-lg font-medium">Select a conversation to start messaging</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </ProtectedRoute>
  );
}
