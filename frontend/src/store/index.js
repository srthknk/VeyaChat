import { create } from 'zustand';
import { clearPersistedToken, persistToken } from '../services/authStorage.js';

const readStoredValue = (key) => {
  try {
    return localStorage.getItem(key);
  } catch (error) {
    console.error(`Unable to read persistent auth storage for ${key}:`, error);
    return null;
  }
};

const writeStoredValue = (key, value) => {
  try {
    if (value === null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, value);
    }
  } catch (error) {
    console.error(`Unable to write persistent auth storage for ${key}:`, error);
  }
};

export const useAuthStore = create((set) => ({
  user: (() => {
    try {
      const stored = readStoredValue('user');
      return stored ? JSON.parse(stored) : null;
    } catch (error) {
      console.error('Unable to restore the persisted user:', error);
      return null;
    }
  })(),
  token: null,
  authReady: false,
  isLoading: false,
  error: null,

  setUser: (user) => {
    writeStoredValue('user', user ? JSON.stringify(user) : null);
    set({ user });
  },
  setToken: (token) => {
    if (!token) {
      writeStoredValue('token', null);
      set({ token: null });
      return clearPersistedToken().catch((error) => {
        console.warn('Unable to clear the legacy Veya session cache:', error);
      });
    }

    set({ token });
    return persistToken(token).catch((error) => {
      console.error('Unable to persist the Veya session:', error);
    });
  },
  setAuthReady: (authReady) => set({ authReady }),
  setLoading: (isLoading) => set({ isLoading }),
  setError: (error) => set({ error }),
  logout: () => {
    writeStoredValue('user', null);
    set({ user: null, token: null });
    return clearPersistedToken().catch((error) => {
      console.error('Unable to clear the Veya session:', error);
    });
  },
}));

export const useChatStore = create((set, get) => ({
  chats: [],
  currentChat: null,
  messages: [],
  messagesPagination: null,
  drafts: {}, // { chatId: { senderId: text } }
  typingUsers: {}, // { chatId: { senderId: true/false } }
  notifications: [],

  setChats: (chats) => set({ chats }),
  upsertChat: (chat) => {
    set((state) => ({
      chats: state.chats.some((item) => item._id === chat._id)
        ? state.chats.map((item) => item._id === chat._id ? { ...item, ...chat } : item)
        : [chat, ...state.chats],
    }));
  },
  updateChat: (chatId, updates) => {
    set((state) => ({
      chats: state.chats.map((chat) => chat._id === chatId ? { ...chat, ...updates } : chat),
    }));
  },
  removeChat: (chatId) => set((state) => ({ chats: state.chats.filter((chat) => chat._id !== chatId) })),
  clearChatMessages: (chatId) => set((state) => ({
    messages: chatId
      ? state.messages.filter((message) => String(message.chatId?._id || message.chatId) !== String(chatId))
      : [],
  })),
  setCurrentChat: (chat) => set({ currentChat: chat }),
  setMessages: (messages) => set({ messages }),
  setMessagesPagination: (pagination) => set({ messagesPagination: pagination }),

  upsertNotification: (notification) => {
    set((state) => ({
      notifications: [
        ...state.notifications.filter((item) => item.id !== notification.id),
        { ...notification, createdAt: Date.now() },
      ].slice(-5),
    }));
  },

  removeNotification: (notificationId) => {
    set((state) => ({
      notifications: state.notifications.filter((item) => item.id !== notificationId),
    }));
  },

  addMessage: (message) => {
    set((state) => {
      if (state.messages.some((item) => item._id === message._id)) return state;
      return { messages: [...state.messages, message] };
    });
  },

  updateMessage: (messageId, updates) => {
    set((state) => ({
      messages: state.messages.map((msg) =>
        String(msg._id) === String(messageId) ? { ...msg, ...updates } : msg
      ),
    }));
  },

  replaceMessage: (clientMessageId, message) => {
    set((state) => {
      const clientId = String(clientMessageId);
      const savedId = String(message._id);
      const clientIndex = state.messages.findIndex((item) => String(item._id) === clientId);
      const savedIndex = state.messages.findIndex((item) => String(item._id) === savedId);
      const existing = clientIndex >= 0
        ? state.messages[clientIndex]
        : savedIndex >= 0 ? state.messages[savedIndex] : null;
      const savedMessage = {
        ...existing,
        ...message,
        delivered: Boolean(message.delivered || existing?.delivered),
        seen: Boolean(message.seen || existing?.seen),
        status: 'sent',
      };

      if (clientIndex < 0 && savedIndex < 0) {
        return { messages: [...state.messages, savedMessage] };
      }

      const insertAt = Math.min(
        ...[clientIndex, savedIndex].filter((index) => index >= 0)
      );
      const messages = state.messages.filter((item) => (
        String(item._id) !== clientId && String(item._id) !== savedId
      ));
      messages.splice(Math.min(insertAt, messages.length), 0, savedMessage);
      return { messages };
    });
  },

  deleteMessage: (messageId) => {
    set((state) => ({
      messages: state.messages.filter((msg) => String(msg._id) !== String(messageId)),
    }));
  },

  setDraft: (chatId, senderId, text) => {
    set((state) => ({
      drafts: {
        ...state.drafts,
        [chatId]: {
          ...state.drafts[chatId],
          [senderId]: text,
        },
      },
    }));
  },

  clearDraft: (chatId, senderId) => {
    set((state) => {
      const newDrafts = { ...state.drafts };
      if (newDrafts[chatId]) {
        delete newDrafts[chatId][senderId];
      }
      return { drafts: newDrafts };
    });
  },

  setTypingUser: (chatId, senderId, isTyping) => {
    set((state) => ({
      typingUsers: {
        ...state.typingUsers,
        [chatId]: {
          ...state.typingUsers[chatId],
          [senderId]: isTyping,
        },
      },
    }));
  },
}));

export const useUserStore = create((set) => ({
  onlineUsers: new Set(),
  onlineUsersLoaded: false,
  userLastSeen: {}, // { userId: lastSeenDate }

  setOnlineUsers: (userIds) => set({
    onlineUsers: new Set((userIds || []).map(String)),
    onlineUsersLoaded: true,
  }),

  addOnlineUser: (userId) => {
    set((state) => {
      const newSet = new Set(state.onlineUsers);
      newSet.add(String(userId));
      return { onlineUsers: newSet };
    });
  },

  removeOnlineUser: (userId) => {
    set((state) => {
      const newSet = new Set(state.onlineUsers);
      newSet.delete(String(userId));
      return { onlineUsers: newSet };
    });
  },

  setLastSeen: (userId, lastSeenDate) => {
    set((state) => ({
      userLastSeen: {
        ...state.userLastSeen,
        [userId]: lastSeenDate,
      },
    }));
  },
}));
