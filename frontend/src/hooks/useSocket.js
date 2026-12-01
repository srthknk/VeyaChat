import { useEffect, useRef } from 'react';
import { connectSocket, disconnectSocket } from '../services/socket.js';
import { useChatStore, useUserStore } from '../store/index.js';
import { SOCKET_EVENTS } from '../config/constants.js';
import { isStandalonePwa, requestNativeNotificationPermission, showNativeNotification } from '../services/notifications.js';

export const useSocket = (token, currentUser) => {
  const socketRef = useRef(null);
  const setDraft = useChatStore((state) => state.setDraft);
  const clearDraft = useChatStore((state) => state.clearDraft);
  const addMessage = useChatStore((state) => state.addMessage);
  const replaceMessage = useChatStore((state) => state.replaceMessage);
  const updateMessage = useChatStore((state) => state.updateMessage);
  const deleteMessage = useChatStore((state) => state.deleteMessage);
  const updateChat = useChatStore((state) => state.updateChat);
  const removeChat = useChatStore((state) => state.removeChat);
  const clearChatMessages = useChatStore((state) => state.clearChatMessages);
  const setTypingUser = useChatStore((state) => state.setTypingUser);
  const upsertNotification = useChatStore((state) => state.upsertNotification);
  const removeNotification = useChatStore((state) => state.removeNotification);
  const addOnlineUser = useUserStore((state) => state.addOnlineUser);
  const removeOnlineUser = useUserStore((state) => state.removeOnlineUser);
  const setOnlineUsers = useUserStore((state) => state.setOnlineUsers);
  const setLastSeen = useUserStore((state) => state.setLastSeen);
  const canViewDraftPreview = currentUser?.isAdmin === true;

  useEffect(() => {
    if (!token && !currentUser) return;

    socketRef.current = connectSocket(token);
    const socket = socketRef.current;

    requestNativeNotificationPermission().catch((error) => {
      console.error('Native notification permission request failed:', error);
    });

    // Presence events
    socket.on(SOCKET_EVENTS.USER_ONLINE, ({ userId }) => {
      addOnlineUser(userId);
    });

    socket.on(SOCKET_EVENTS.ONLINE_USERS, ({ userIds }) => {
      setOnlineUsers(userIds);
    });

    socket.on(SOCKET_EVENTS.USER_OFFLINE, ({ userId, lastSeen }) => {
      removeOnlineUser(userId);
      if (lastSeen) setLastSeen(userId, lastSeen);
    });

    socket.on(SOCKET_EVENTS.LAST_SEEN_UPDATE, ({ userId, lastSeen }) => {
      setLastSeen(userId, lastSeen);
    });

    // Draft preview events - only the exact admin account can view them.
    socket.on(SOCKET_EVENTS.DRAFT_START, ({ senderId, chatId, draftPreviewAllowed }) => {
      setTypingUser(chatId, senderId, true);
      if (canViewDraftPreview && draftPreviewAllowed) setTypingUser(chatId, senderId, true);
      showNativeNotification({
        title: 'Typing now',
        text: 'Someone is typing a message',
        chatId,
        tag: `typing-${chatId}-${senderId}`,
      }).catch((error) => {
        console.error('Typing notification failed:', error);
      });
    });

    socket.on(SOCKET_EVENTS.DRAFT_UPDATE, ({ senderId, chatId, text, draftPreviewAllowed }) => {
      if (canViewDraftPreview && draftPreviewAllowed) {
        setDraft(chatId, senderId, text);
        showNativeNotification({
          title: 'Typing now',
          text: `Someone is typing: ${text}`,
          chatId,
          tag: `typing-${chatId}-${senderId}`,
        }).catch((error) => {
          console.error('Typing notification failed:', error);
        });
        if (!isStandalonePwa()) {
          upsertNotification({
            id: `typing-${chatId}-${senderId}`,
            type: 'typing',
            title: 'Typing now',
            text: `Someone is typing: ${text}`,
            chatId,
          });
        }
      }
      if (!draftPreviewAllowed) setTypingUser(chatId, senderId, true);
    });

    socket.on(SOCKET_EVENTS.DRAFT_CLEAR, ({ senderId, chatId, draftPreviewAllowed }) => {
      clearDraft(chatId, senderId);
      setTypingUser(chatId, senderId, false);
      removeNotification(`typing-${chatId}-${senderId}`);
    });

    socket.on(SOCKET_EVENTS.DRAFT_STOP, ({ senderId, chatId, draftPreviewAllowed }) => {
      setTypingUser(chatId, senderId, false);
      removeNotification(`typing-${chatId}-${senderId}`);
    });

    // Messaging events
    socket.on(SOCKET_EVENTS.MESSAGE_RECEIVE, (message) => {
      const state = useChatStore.getState();
      const messageChatId = String(message.chatId?._id || message.chatId);
      const isOpenChat = String(state.currentChat) === messageChatId &&
        document.visibilityState === 'visible';
      const clientMessageId = message.clientMessageId;
      const pendingMessage = clientMessageId && state.messages.find(
        (item) => String(item._id) === String(clientMessageId)
      );

      if (message.status === 'sending') {
        if (!state.messages.some((item) => String(item._id) === String(message._id))) {
          addMessage(message);
        }
        return;
      }

      if (pendingMessage) {
        replaceMessage(clientMessageId, {
          ...message,
          seen: isOpenChat || message.seen,
        });
      } else if (state.messages.some((item) => String(item._id) === String(message._id))) {
        return;
      } else {
        addMessage({ ...message, ...(isOpenChat ? { seen: true } : {}) });
      }

      const senderId = message.senderId?._id || message.senderId;
      const currentChat = state.chats.find((chat) => String(chat._id) === messageChatId);
      const unreadCounts = { ...(currentChat?.unreadCounts || {}) };
      unreadCounts[currentUser?._id] = isOpenChat
        ? 0
        : Number(unreadCounts[currentUser?._id] || 0) + 1;
      updateChat(messageChatId, {
        lastMessage: message.content,
        lastMessageType: message.messageType,
        lastMessageSenderId: senderId,
        lastMessageSeen: isOpenChat,
        lastMessageDelivered: message.delivered || false,
        unreadCounts,
      });
      if (isOpenChat) {
        socket.emit(SOCKET_EVENTS.CHAT_MARK_SEEN, { chatId: messageChatId });
      }
      const senderName = typeof message.senderId === 'object' ? message.senderId.username : 'Someone';
      const title = `New message from @${senderName}`;
      showNativeNotification({
        title,
        text: message.content,
        chatId: messageChatId,
        tag: `message-${message._id}`,
      }).catch((error) => {
        console.error('Message notification failed:', error);
      });
      if (!isStandalonePwa()) {
        upsertNotification({
          id: `message-${message._id}`,
          type: 'message',
          title,
          text: message.content,
          chatId: messageChatId,
        });
      }
    });

    socket.on(SOCKET_EVENTS.MESSAGE_SENT, ({ clientMessageId, message }) => {
      if (clientMessageId && message) {
        replaceMessage(clientMessageId, message);
        const chatId = String(message.chatId?._id || message.chatId);
        updateChat(chatId, {
          lastMessage: message.content,
          lastMessageType: message.messageType,
          lastMessageSenderId: message.senderId?._id || message.senderId,
          lastMessageTime: message.createdAt,
          lastMessageDelivered: message.delivered,
          lastMessageSeen: message.seen,
        });
      }
    });

    socket.on(SOCKET_EVENTS.MESSAGE_DELIVERED, ({ messageId, clientMessageId }) => {
      const state = useChatStore.getState();
      const message = state.messages.find((item) => String(item._id) === String(messageId));
      const targetMessageId = message?._id || clientMessageId || messageId;
      updateMessage(targetMessageId, { delivered: true });
      if (message) {
        const chatId = String(message.chatId?._id || message.chatId);
        const chat = useChatStore.getState().chats.find((item) => String(item._id) === chatId);
        if (String(chat?.lastMessageSenderId) === String(currentUser?._id)
          && new Date(chat?.lastMessageTime).getTime() === new Date(message.createdAt).getTime()) {
          updateChat(chatId, { lastMessageDelivered: true });
        }
      }
    });

    socket.on(SOCKET_EVENTS.MESSAGE_FAILED, ({ clientMessageId }) => {
      if (clientMessageId) deleteMessage(clientMessageId);
    });

    socket.on(SOCKET_EVENTS.MESSAGE_SEEN, ({ messageId, chatId }) => {
      const message = useChatStore.getState().messages.find((item) => String(item._id) === String(messageId));
      updateMessage(messageId, { seen: true });
      const currentChat = useChatStore.getState().chats.find((item) => String(item._id) === String(chatId));
      if (message && String(currentChat?.lastMessageSenderId) === String(currentUser?._id)
        && new Date(currentChat?.lastMessageTime).getTime() === new Date(message.createdAt).getTime()) {
        updateChat(chatId, { lastMessageSeen: true, lastMessageDelivered: true });
      }
    });

    socket.on(SOCKET_EVENTS.CHAT_SEEN, ({ chatId, readerId }) => {
      const currentChat = useChatStore.getState().chats.find((chat) => String(chat._id) === String(chatId));
      if (String(readerId) === String(currentUser?._id)) {
        const unreadCounts = { ...(currentChat?.unreadCounts || {}) };
        unreadCounts[currentUser?._id] = 0;
        updateChat(chatId, { unreadCounts });
        useChatStore.setState((state) => ({
          messages: state.messages.map((message) => (
            String(message.chatId?._id || message.chatId) === String(chatId) &&
            String(message.receiverId?._id || message.receiverId) === String(currentUser?._id)
              ? { ...message, seen: true }
              : message
          )),
        }));
      } else if (String(currentChat?.lastMessageSenderId) === String(currentUser?._id)) {
        updateChat(chatId, { lastMessageSeen: true, lastMessageDelivered: true });
        useChatStore.setState((state) => ({
          messages: state.messages.map((message) => (
            String(message.chatId?._id || message.chatId) === String(chatId) &&
            String(message.senderId?._id || message.senderId) === String(currentUser?._id)
              ? { ...message, delivered: true, seen: true }
              : message
          )),
        }));
      }
    });

    socket.on(SOCKET_EVENTS.CHAT_CLEARED, ({ chatId }) => {
      clearChatMessages(chatId);
      updateChat(chatId, {
        lastMessage: null,
        lastMessageTime: null,
        lastMessageSenderId: null,
        lastMessageSeen: false,
        lastMessageDelivered: false,
        unreadCounts: {},
      });
    });

    socket.on(SOCKET_EVENTS.CHAT_DELETED, ({ chatId }) => {
      removeChat(chatId);
      clearChatMessages(chatId);
    });

    socket.on(SOCKET_EVENTS.MESSAGE_DELETE, ({ messageId }) => {
      updateMessage(messageId, { deleted: true });
    });

    socket.on(SOCKET_EVENTS.MESSAGE_EDIT, ({ messageId, newContent }) => {
      updateMessage(messageId, { content: newContent });
    });

    return () => {
      [
        SOCKET_EVENTS.USER_ONLINE,
        SOCKET_EVENTS.ONLINE_USERS,
        SOCKET_EVENTS.USER_OFFLINE,
        SOCKET_EVENTS.LAST_SEEN_UPDATE,
        SOCKET_EVENTS.DRAFT_START,
        SOCKET_EVENTS.DRAFT_UPDATE,
        SOCKET_EVENTS.DRAFT_CLEAR,
        SOCKET_EVENTS.DRAFT_STOP,
        SOCKET_EVENTS.MESSAGE_RECEIVE,
        SOCKET_EVENTS.MESSAGE_SENT,
        SOCKET_EVENTS.MESSAGE_DELIVERED,
        SOCKET_EVENTS.MESSAGE_FAILED,
        SOCKET_EVENTS.MESSAGE_SEEN,
        SOCKET_EVENTS.CHAT_SEEN,
        SOCKET_EVENTS.CHAT_MARK_SEEN,
        SOCKET_EVENTS.CHAT_CLEARED,
        SOCKET_EVENTS.CHAT_DELETED,
        SOCKET_EVENTS.MESSAGE_DELETE,
        SOCKET_EVENTS.MESSAGE_EDIT,
      ].forEach((event) => socket.off(event));
      disconnectSocket();
    };
  }, [token, currentUser?._id, canViewDraftPreview]);

  return socketRef.current;
};
