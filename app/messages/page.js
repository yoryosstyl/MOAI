'use client';

import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import ConversationList from '@/components/ConversationList';
import MessageThread from '@/components/MessageThread';
import UserAvatar from '@/components/UserAvatar';
import {
  getUserConversations,
  getConversationMessages,
  sendMessage,
  markMessagesAsRead,
  deleteMessage,
  deleteConversation,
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

  const selectedConversation = conversations.find((c) => c.id === selectedId) || null;

  // Fetch conversations
  useEffect(() => {
    const fetchConversations = async () => {
      if (!user) return;

      try {
        const convs = await getUserConversations(user.uid);
        setConversations(convs);
        setLoading(false);

        // Auto-select conversation from URL parameter (idempotent: once a
        // selection exists, later polls never override it)
        if (conversationIdFromUrl) {
          setSelectedId((prev) => prev ?? conversationIdFromUrl);
        }
      } catch (error) {
        console.error('Error fetching conversations:', error);
        setLoading(false);
      }
    };

    fetchConversations();

    // Refresh conversations every 10 seconds
    const interval = setInterval(fetchConversations, 10000);
    return () => clearInterval(interval);
  }, [user, conversationIdFromUrl]);

  // Fetch messages when conversation is selected. Only the FIRST load shows
  // the loading state: background refreshes update in place, so the thread
  // (and the composer with the text being typed) is never unmounted.
  useEffect(() => {
    const fetchMessages = async (initial) => {
      if (!selectedId || !user) return;

      if (initial) setLoadingMessages(true);
      try {
        const msgs = await getConversationMessages(selectedId, user.uid);
        setMessages(msgs);

        // Mark as read only when something is actually unread (avoids a
        // Firestore write on every poll).
        const hasUnread = msgs.some((m) => m.recipientId === user.uid && !m.readAt);
        if (hasUnread) {
          await markMessagesAsRead(selectedId, user.uid);

          // Update conversation in list
          setConversations((prevConvs) =>
            prevConvs.map((conv) =>
              conv.id === selectedId
                ? { ...conv, unreadCount: { ...conv.unreadCount, [user.uid]: 0 } }
                : conv
            )
          );
        }
      } catch (error) {
        console.error('Error fetching messages:', error);
      }
      if (initial) setLoadingMessages(false);
    };

    fetchMessages(true);

    // Refresh messages every 5 seconds while a conversation is open
    const interval = setInterval(() => fetchMessages(false), 5000);
    return () => clearInterval(interval);
  }, [selectedId, user]);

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

      // Refresh messages
      const msgs = await getConversationMessages(selectedConversation.id, user.uid);
      setMessages(msgs);

      // Refresh conversations to update last message
      const convs = await getUserConversations(user.uid);
      setConversations(convs);
    } catch (error) {
      console.error('Error sending message:', error);
      throw error;
    }
  };

  const handleDeleteConversation = async (conversation) => {
    const otherName = getOtherParticipant(conversation)?.name || 'this user';
    if (!confirm(`Delete the conversation with ${otherName}?\n\nThis cannot be undone. The conversation will be removed from your list (the other participant keeps their copy).`)) return;

    try {
      await deleteConversation(conversation.id, user.uid);
      if (conversation.id === selectedId) setSelectedId(null);
      const convs = await getUserConversations(user.uid);
      setConversations(convs);
    } catch (error) {
      console.error('Error deleting conversation:', error);
      alert('Failed to delete conversation');
    }
  };

  const handleDeleteMessage = async (messageId) => {
    if (!confirm('Delete this message? (It will only be deleted for you)')) return;

    try {
      await deleteMessage(selectedConversation.id, messageId, user.uid);

      // Refresh messages
      const msgs = await getConversationMessages(selectedConversation.id, user.uid);
      setMessages(msgs);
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
