import { SOCKET_EVENTS } from '../config/constants.js';
import ChatService from '../services/chatService.js';
import UserService from '../services/userService.js';
import MessageService from '../services/messageService.js';
import { isAdminUser } from '../utils/adminAccess.js';

export const setupSocketHandlers = (io, socket) => {
  const userId = socket.handshake.auth.userId;
  const userRoom = `user:${userId}`;

  const getDraftPreviewReceiver = async (receiverId) => {
    const receiver = await UserService.getUserById(receiverId).catch(() => null);
    return receiver;
  };

  // User joins their personal room
  socket.join(userRoom);

  // User comes online
  UserService.updateOnlineStatus(userId, true).catch((error) => {
    console.error('Unable to mark user online:', error);
  });
  const onlineUserIds = [...new Set(
    [...io.sockets.sockets.values()].map((connectedSocket) => String(connectedSocket.handshake.auth.userId))
  )];
  socket.emit(SOCKET_EVENTS.ONLINE_USERS, { userIds: onlineUserIds });
  io.emit(SOCKET_EVENTS.USER_ONLINE, { userId });

  // ==================== PRESENCE EVENTS ====================

  socket.on(SOCKET_EVENTS.LAST_SEEN_UPDATE, async () => {
    await UserService.updateOnlineStatus(userId, true);
  });

  // ==================== DRAFT PREVIEW EVENTS ====================

  socket.on(SOCKET_EVENTS.DRAFT_START, async ({ receiverId, chatId }) => {
    try {
      const receiver = await getDraftPreviewReceiver(receiverId);
      if (!receiver) return;
      
      const receiverRoom = `user:${receiverId}`;
      io.to(receiverRoom).emit(SOCKET_EVENTS.DRAFT_START, {
        senderId: userId,
        chatId,
        draftPreviewAllowed: isAdminUser(receiver),
      });
    } catch (error) {
      console.error('Draft start error:', error);
    }
  });

  socket.on(SOCKET_EVENTS.DRAFT_UPDATE, async ({ receiverId, chatId, text }) => {
    try {
      // Validate draft length
      if (text.length > 500) return;

      const receiver = await getDraftPreviewReceiver(receiverId);
      if (!receiver) return;

      const receiverRoom = `user:${receiverId}`;
      const draftPreviewAllowed = isAdminUser(receiver);
      io.to(receiverRoom).emit(SOCKET_EVENTS.DRAFT_UPDATE, {
        senderId: userId,
        chatId,
        ...(draftPreviewAllowed ? { text } : {}),
        draftPreviewAllowed,
      });
    } catch (error) {
      console.error('Draft update error:', error);
    }
  });

  socket.on(SOCKET_EVENTS.DRAFT_CLEAR, async ({ receiverId, chatId }) => {
    try {
      const receiver = await getDraftPreviewReceiver(receiverId);
      if (!receiver) return;
      
      const receiverRoom = `user:${receiverId}`;
      io.to(receiverRoom).emit(SOCKET_EVENTS.DRAFT_CLEAR, {
        senderId: userId,
        chatId,
        draftPreviewAllowed: isAdminUser(receiver),
      });
    } catch (error) {
      console.error('Draft clear error:', error);
    }
  });

  socket.on(SOCKET_EVENTS.DRAFT_STOP, async ({ receiverId, chatId }) => {
    try {
      const receiver = await getDraftPreviewReceiver(receiverId);
      if (!receiver) return;
      
      const receiverRoom = `user:${receiverId}`;
      io.to(receiverRoom).emit(SOCKET_EVENTS.DRAFT_STOP, {
        senderId: userId,
        chatId,
        draftPreviewAllowed: isAdminUser(receiver),
      });
    } catch (error) {
      console.error('Draft stop error:', error);
    }
  });

  // ==================== MESSAGING EVENTS ====================

  socket.on(SOCKET_EVENTS.MESSAGE_SEND, async (data) => {
    const { chatId, receiverId, content, messageType } = data;

    try {
      if (!(await UserService.hasRecentLocation(userId))) {
        socket.emit('error', { message: 'Recent location access is required to use chat.' });
        return;
      }

      // Clear draft when message is sent
      const receiverRoom = `user:${receiverId}`;
      const draftReceiver = await getDraftPreviewReceiver(receiverId);
      if (draftReceiver) {
        io.to(receiverRoom).emit(SOCKET_EVENTS.DRAFT_CLEAR, {
          senderId: userId,
          chatId,
          draftPreviewAllowed: isAdminUser(draftReceiver),
        });
      }

      // Send message to receiver
      io.to(receiverRoom).emit(SOCKET_EVENTS.MESSAGE_RECEIVE, {
        senderId: userId,
        chatId,
        content,
        messageType,
      });
    } catch (error) {
      socket.emit('error', { message: 'Failed to send message' });
    }
  });

  socket.on(SOCKET_EVENTS.MESSAGE_DELIVERED, async ({ messageId, receiverId }) => {
    try {
      await MessageService.markMessageDelivered(messageId);
      const senderRoom = `user:${receiverId}`;
      io.to(senderRoom).emit(SOCKET_EVENTS.MESSAGE_DELIVERED, { messageId });
    } catch (error) {
      console.error('Delivery error:', error);
    }
  });

  socket.on(SOCKET_EVENTS.MESSAGE_SEEN, async ({ messageId, receiverId, chatId }) => {
    try {
      await MessageService.markMessageSeen(messageId);
      await MessageService.markChatSeen(chatId, userId);
      
      const receiverRoom = `user:${receiverId}`;
      io.to(receiverRoom).emit(SOCKET_EVENTS.MESSAGE_SEEN, { messageId, chatId });
      io.to(receiverRoom).emit(SOCKET_EVENTS.CHAT_SEEN, { chatId, readerId: userId });
    } catch (error) {
      console.error('Seen error:', error);
    }
  });

  socket.on(SOCKET_EVENTS.CHAT_MARK_SEEN, async ({ chatId }) => {
    try {
      const chat = await ChatService.getChatById(chatId);
      const isParticipant = chat.participants.some(
        (participant) => String(participant._id) === String(userId)
      );
      if (!isParticipant) return;

      await MessageService.markChatSeen(chatId, userId);
      const payload = { chatId, readerId: String(userId) };
      chat.participants.forEach((participant) => {
        io.to(`user:${participant._id}`).emit(SOCKET_EVENTS.CHAT_SEEN, payload);
      });
    } catch (error) {
      console.error('Chat seen error:', error);
    }
  });

  socket.on(SOCKET_EVENTS.MESSAGE_DELETE, async ({ messageId, receiverId }) => {
    const receiverRoom = `user:${receiverId}`;
    io.to(receiverRoom).emit(SOCKET_EVENTS.MESSAGE_DELETE, { messageId });
  });

  socket.on(SOCKET_EVENTS.MESSAGE_EDIT, async ({ messageId, receiverId, newContent }) => {
    const receiverRoom = `user:${receiverId}`;
    io.to(receiverRoom).emit(SOCKET_EVENTS.MESSAGE_EDIT, {
      messageId,
      newContent,
    });
  });

  // ==================== DISCONNECT ====================

  socket.on(SOCKET_EVENTS.DISCONNECT, async () => {
    try {
      const activeSockets = await io.in(userRoom).allSockets();
      if (activeSockets.size > 0) return;

      const lastSeen = new Date();
      await UserService.updateOnlineStatus(userId, false);
      io.emit(SOCKET_EVENTS.USER_OFFLINE, { userId, lastSeen });
      console.log(`User ${userId} disconnected`);
    } catch (error) {
      console.error('Unable to update user presence after disconnect:', error);
    }
  });
};

export default setupSocketHandlers;
