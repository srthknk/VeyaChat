import { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { shallow } from 'zustand/shallow';
import Sidebar from '../components/Sidebar.jsx';
import MessageItem from '../components/MessageItem.jsx';
import MessageComposer from '../components/MessageComposer.jsx';
import ChatItem from '../components/ChatItem.jsx';
import { chatService, messageService } from '../services/index.js';
import { getSocket } from '../services/socket.js';
import { useChatStore, useUserStore } from '../store/index.js';
import { useAuth } from '../hooks/useAuth.js';
import { formatRelativeTime } from '../utils/helpers.js';
import Avatar from '../components/Avatar.jsx';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowLeft, faEllipsisVertical, faPhone, faVideo } from '@fortawesome/free-solid-svg-icons';
import { SOCKET_EVENTS } from '../config/constants.js';

export default function ChatPage() {
  const { chatId } = useParams();
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();
  const onlineUsers = useUserStore((state) => state.onlineUsers);
  const onlineUsersLoaded = useUserStore((state) => state.onlineUsersLoaded);
  const userLastSeen = useUserStore((state) => state.userLastSeen);
  const chatMessagesSelector = useMemo(() => {
    let previousMessages = [];
    return (state) => {
      const nextMessages = state.messages.filter(
        (message) => String(message.chatId?._id || message.chatId) === String(chatId)
      );
      if (shallow(previousMessages, nextMessages)) return previousMessages;
      previousMessages = nextMessages;
      return nextMessages;
    };
  }, [chatId]);
  const chatMessages = useChatStore(chatMessagesSelector);
  const addStoreMessage = useChatStore((state) => state.addMessage);
  const replaceMessage = useChatStore((state) => state.replaceMessage);
  const updateMessage = useChatStore((state) => state.updateMessage);
  const upsertChat = useChatStore((state) => state.upsertChat);
  const updateChat = useChatStore((state) => state.updateChat);
  const setChats = useChatStore((state) => state.setChats);
  const sidebarChatInStore = useChatStore(
    (state) => state.chats.find((item) => String(item._id) === String(chatId))
  );
  const [chat, setChat] = useState(null);
  const [loading, setLoading] = useState(true);
  const [chatMenuOpen, setChatMenuOpen] = useState(false);
  const [callNotice, setCallNotice] = useState('');
  const messagesEndRef = useRef(null);

  // Get draft text for current chat
  const otherUser = chat?.participants.find((p) => p._id !== currentUser?._id);
  const otherDisplayName = [otherUser?.firstName, otherUser?.lastName].filter(Boolean).join(' ') || otherUser?.username;
  const isOtherUserOnline = onlineUsersLoaded
    ? onlineUsers.has(String(otherUser?._id))
    : otherUser?.isOnline;
  const otherLastSeen = userLastSeen[otherUser?._id] || otherUser?.lastSeen;
  const draftText = useChatStore((state) => (
    otherUser ? state.drafts[chatId]?.[otherUser._id] || '' : ''
  ));
  const remoteIsTyping = useChatStore((state) => (
    otherUser ? Boolean(state.typingUsers[chatId]?.[otherUser._id]) : false
  ));
  const isTyping = Boolean(draftText) || remoteIsTyping;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [chatMessages.length, isTyping]);

  useEffect(() => {
    const root = document.documentElement;
    const body = document.body;
    const visualViewport = window.visualViewport;

    const updateViewport = () => {
      const height = visualViewport?.height || window.innerHeight;
      const offsetTop = visualViewport?.offsetTop || 0;
      root.style.setProperty('--chat-viewport-height', `${height}px`);
      root.style.setProperty('--chat-viewport-top', `${offsetTop}px`);
    };

    updateViewport();
    root.classList.add('chat-route-active');
    visualViewport?.addEventListener('resize', updateViewport);
    visualViewport?.addEventListener('scroll', updateViewport);
    window.addEventListener('resize', updateViewport);

    return () => {
      root.classList.remove('chat-route-active');
      root.style.removeProperty('--chat-viewport-height');
      root.style.removeProperty('--chat-viewport-top');
      visualViewport?.removeEventListener('resize', updateViewport);
      visualViewport?.removeEventListener('scroll', updateViewport);
      window.removeEventListener('resize', updateViewport);
      body.scrollTop = 0;
    };
  }, []);

  useEffect(() => {
    if (chatId && currentUser) {
      useChatStore.getState().setCurrentChat(chatId);
      loadChat();
      loadMessages();
    }

    return () => useChatStore.getState().setCurrentChat(null);
  }, [chatId, currentUser]);

  const loadChat = async () => {
    try {
      const response = await chatService.getChatById(chatId);
      const loadedChat = response.data.data.chat;
      loadedChat.unreadCounts = {
        ...(loadedChat.unreadCounts || {}),
        [currentUser._id]: 0,
      };
      setChat(loadedChat);
      upsertChat(loadedChat);
    } catch (error) {
      console.error('Failed to load chat:', error);
      navigate('/home');
    }
  };

  const loadMessages = async () => {
    try {
      setLoading(true);
      const response = await messageService.getMessages(chatId, 1);
      const msgs = response.data.data.messages || [];
      const currentMessages = useChatStore.getState().messages;
      const mergedMessages = [...currentMessages, ...msgs].reduce((unique, message) => {
        if (!unique.some((item) => item._id === message._id)) unique.push(message);
        return unique;
      }, []).sort((first, second) => new Date(first.createdAt) - new Date(second.createdAt));
      useChatStore.setState({ messages: mergedMessages });
      markMessagesSeen();
    } catch (error) {
      console.error('Failed to load messages:', error);
    } finally {
      setLoading(false);
    }
  };

  const markMessagesSeen = () => {
    chatService.markSeen(chatId).catch((error) => {
      console.error('Failed to mark chat as read:', error);
    });
    const currentUserId = String(currentUser._id);
    useChatStore.setState((state) => ({
      messages: state.messages.map((message) => (
        String(message.chatId?._id || message.chatId) === String(chatId) &&
        String(message.receiverId?._id || message.receiverId) === currentUserId
          ? { ...message, seen: true }
          : message
      )),
    }));
    const currentChat = useChatStore.getState().chats.find((item) => String(item._id) === String(chatId));
    useChatStore.getState().updateChat(chatId, {
      unreadCounts: {
        ...(currentChat?.unreadCounts || {}),
        [currentUserId]: 0,
      },
    });
  };

  const handleSendMessage = (message) => {
    if (!otherUser) return;

    const payload = typeof message === 'string'
      ? { content: message, messageType: 'text' }
      : message;

    const temporaryId = `temp_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const optimisticMessage = {
      _id: temporaryId,
      clientMessageId: temporaryId,
      chatId,
      senderId: currentUser,
      receiverId: otherUser,
      content: payload.content,
      messageType: payload.messageType,
      mediaUrl: payload.mediaUrl || null,
      createdAt: new Date().toISOString(),
      delivered: false,
      seen: false,
      status: 'sending',
    };
    addStoreMessage(optimisticMessage);

    const socket = getSocket();
    if (!socket) {
      updateMessage(temporaryId, { status: 'failed' });
      console.error('Failed to send message: Socket is unavailable');
      return;
    }

    socket.timeout(20000).emit(SOCKET_EVENTS.MESSAGE_SEND, {
      chatId,
      receiverId: otherUser._id,
      content: payload.content,
      messageType: payload.messageType,
      mediaUrl: payload.mediaUrl || null,
      clientMessageId: temporaryId,
    }, (timeoutError, response) => {
      if (timeoutError || !response?.success || !response.data?.message) {
        const errorMessage = timeoutError
          ? 'Message acknowledgement timed out'
          : response?.error || 'The message could not be saved';
        console.error('Failed to send message:', errorMessage);
        updateMessage(temporaryId, { status: 'failed' });
        return;
      }

      const savedMessage = response.data.message;
      replaceMessage(temporaryId, savedMessage);
      updateChat(String(savedMessage.chatId?._id || savedMessage.chatId), {
        lastMessage: savedMessage.content,
        lastMessageType: savedMessage.messageType,
        lastMessageSenderId: savedMessage.senderId?._id || savedMessage.senderId,
        lastMessageTime: savedMessage.createdAt,
        lastMessageDelivered: savedMessage.delivered,
        lastMessageSeen: savedMessage.seen,
      });
    });
  };

  const handleClearChat = async () => {
    await chatService.clearChat(chatId);
    useChatStore.setState((state) => ({
      messages: state.messages.filter((message) => String(message.chatId?._id || message.chatId) !== String(chatId)),
    }));
    useChatStore.getState().updateChat(chatId, {
      lastMessage: null,
      lastMessageTime: null,
      lastMessageSenderId: null,
      lastMessageSeen: false,
      lastMessageDelivered: false,
      unreadCounts: {},
    });
    setChatMenuOpen(false);
    setChat((current) => ({
      ...current,
      lastMessage: null,
      lastMessageTime: null,
      lastMessageSenderId: null,
      lastMessageSeen: false,
      lastMessageDelivered: false,
      unreadCounts: {},
    }));
  };

  const handleDeleteChat = async () => {
    await chatService.deleteChat(chatId);
    setChats(useChatStore.getState().chats.filter((item) => String(item._id) !== String(chatId)));
    navigate('/home', { replace: true });
  };

  const showCallNotice = (type) => {
    setCallNotice(`${type} calling will be available soon.`);
    window.setTimeout(() => setCallNotice(''), 3500);
  };

  if (!chat) {
    return <div className="text-center p-4">Loading chat...</div>;
  }

  const sidebarChat = sidebarChatInStore || chat;

  return (
    <div className="chat-page-shell fixed inset-x-0 top-0 flex min-h-0 flex-col overflow-hidden overscroll-none bg-background md:relative md:h-[100dvh]">
      <div className="flex min-h-0 flex-1">
        <Sidebar className="hidden md:block">
          <div className="p-4">
            <h3 className="mb-3 text-xl font-bold text-textPrimary">Messages</h3>
            <ChatItem chat={sidebarChat} isActive={true} onClick={() => {}} />
          </div>
        </Sidebar>

        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          {/* Chat Header */}
          <div className="flex shrink-0 items-center justify-between border-b border-[#d1d7db] bg-white px-3 py-2.5 shadow-sm dark:border-[#374045] dark:bg-[#202c33] sm:px-5">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <button type="button" onClick={() => navigate('/home')} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-textSecondary hover:bg-gray-100 dark:hover:bg-[#2a3942] md:hidden" aria-label="Back to messages" title="Back to messages">
                <FontAwesomeIcon icon={faArrowLeft} />
              </button>
              <button type="button" onClick={() => navigate(`/user/${otherUser?._id}`)} className="flex min-w-0 items-center gap-3 text-left">
                <Avatar user={otherUser} size="md" />
                <span className="min-w-0">
                  <h2 className="truncate text-base font-semibold text-textPrimary sm:text-lg">{otherDisplayName}</h2>
                  <p className="truncate text-xs text-textSecondary sm:text-sm">
                    {isOtherUserOnline
                      ? <span className="text-secondary">Online</span>
                      : <span>Last seen {formatRelativeTime(otherLastSeen)}</span>}
                  </p>
                </span>
              </button>
            </div>
            <div className="relative flex items-center gap-1 sm:gap-2">
              <button type="button" onClick={() => showCallNotice('Voice')} className="flex h-10 w-10 items-center justify-center rounded-full text-primary hover:bg-[#e7fce3] dark:hover:bg-[#1f3b32]" aria-label="Start voice call" title="Voice call">
                <FontAwesomeIcon icon={faPhone} />
              </button>
              <button type="button" onClick={() => showCallNotice('Video')} className="flex h-10 w-10 items-center justify-center rounded-full text-primary hover:bg-[#e7fce3] dark:hover:bg-[#1f3b32]" aria-label="Start video call" title="Video call">
                <FontAwesomeIcon icon={faVideo} />
              </button>
              <button type="button" onClick={() => setChatMenuOpen((value) => !value)} className="flex h-10 w-10 items-center justify-center rounded-full text-textSecondary hover:bg-gray-100 dark:hover:bg-[#2a3942]" aria-label="Chat actions" title="Chat actions">
                <FontAwesomeIcon icon={faEllipsisVertical} />
              </button>
              {callNotice && <p className="absolute right-0 top-12 z-20 whitespace-nowrap rounded-lg bg-[#202c33] px-3 py-2 text-xs text-white shadow-lg">{callNotice}</p>}
              {chatMenuOpen && (
                <div className="absolute right-0 top-12 z-30 w-44 rounded-xl border border-[#d1d7db] bg-white p-2 shadow-xl dark:border-[#374045] dark:bg-[#202c33]">
                  <button type="button" onClick={handleClearChat} className="block w-full rounded-lg px-3 py-2 text-left text-sm text-textPrimary hover:bg-gray-100 dark:hover:bg-[#2a3942]">Clear chat</button>
                  <button type="button" onClick={handleDeleteChat} className="block w-full rounded-lg px-3 py-2 text-left text-sm text-danger hover:bg-red-50 dark:hover:bg-[#3b2529]">Delete chat</button>
                </div>
              )}
            </div>
          </div>

          {/* Messages Container */}
          <div className="chat-messages min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-2 py-3 sm:space-y-3 sm:p-5">
            {loading ? (
              <div className="text-center text-textSecondary">Loading messages...</div>
            ) : chatMessages.length === 0 ? (
              <div className="text-center text-textSecondary">No messages yet. Start chatting!</div>
            ) : (
              chatMessages.map((msg) => (
                <MessageItem
                  key={msg._id}
                  message={msg}
                  isOwn={String(msg.senderId?._id || msg.senderId) === String(currentUser._id)}
                />
              ))
            )}
            <div ref={messagesEndRef} aria-hidden="true" />

            {/* Draft Preview */}
            {isTyping && draftText && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.95 }}
                transition={{ duration: 0.25 }}
                className="text-sm p-4 bg-[#f0f2f5] border border-[#d1d7db] rounded-lg shadow-sm"
              >
                <div className="flex items-center gap-2">
                  <span className="inline-block w-2 h-2 bg-secondary rounded-full animate-pulse"></span>
                  <span className="font-semibold text-primary">{otherUser?.username}</span>
                </div>
                <span className="text-gray-600 text-xs block mt-2">is typing:</span>
                {draftText ? (
                  <span className="font-mono text-gray-700 block mt-2 text-xs bg-white rounded px-2 py-1 border border-[#d1d7db]">{draftText}</span>
                ) : (
                  <span className="mt-2 flex h-5 items-center gap-1" aria-label="Typing">
                    <span className="h-2 w-2 rounded-full bg-primary animate-bounce [animation-delay:-0.3s]" />
                    <span className="h-2 w-2 rounded-full bg-primary animate-bounce [animation-delay:-0.15s]" />
                    <span className="h-2 w-2 rounded-full bg-primary animate-bounce" />
                  </span>
                )}
              </motion.div>
            )}
          </div>

          {/* Message Input */}
          <div className="chat-composer shrink-0">
            <MessageComposer onSend={handleSendMessage} disabled={!chat} chatId={chatId} receiverId={otherUser?._id} />
          </div>
        </main>
      </div>
    </div>
  );
}
