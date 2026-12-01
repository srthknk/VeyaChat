import { MessageRepository } from '../repositories/messageRepository.js';
import { ChatRepository } from '../repositories/chatRepository.js';
import { decryptMessage, encryptMessage } from '../utils/messageCrypto.js';

export class MessageService {
  static async createMessageRecord(chatId, senderId, receiverId, content, messageType, mediaUrl, retentionHours) {
    const chat = retentionHours === undefined ? await ChatRepository.findById(chatId) : null;
    const effectiveRetentionHours = retentionHours === undefined ? chat?.retentionHours : retentionHours;
    const expiresAt = effectiveRetentionHours ? new Date(Date.now() + effectiveRetentionHours * 60 * 60 * 1000) : null;
    return MessageRepository.create({
      chatId,
      senderId,
      receiverId,
      content: encryptMessage(content),
      messageType,
      mediaUrl,
      expiresAt,
    });
  }

  static async sendMessage(chatId, senderId, receiverId, content, messageType = 'text', mediaUrl = null, retentionHours) {
    const message = await this.createMessageRecord(
      chatId,
      senderId,
      receiverId,
      content,
      messageType,
      mediaUrl,
      retentionHours
    );

    // Update last message in chat
    await MessageRepository.updateLastMessage(chatId, content, message.createdAt, senderId, receiverId, messageType);

    return await MessageRepository.findById(message._id);
  }

  static async sendMessageRealtime(chatId, senderId, receiverId, content, messageType, mediaUrl, retentionHours, sender, receiver) {
    const message = await this.createMessageRecord(
      chatId,
      senderId,
      receiverId,
      content,
      messageType,
      mediaUrl,
      retentionHours
    );
    const savedMessage = {
      ...message.toObject(),
      content: decryptMessage(message.content),
      senderId: sender,
      receiverId: receiver,
    };
    const chatUpdate = MessageRepository.updateLastMessage(
      chatId,
      content,
      message.createdAt,
      senderId,
      receiverId,
      messageType
    ).catch((error) => {
      console.error('Unable to update chat preview for persisted message:', error);
    });

    return { message: savedMessage, chatUpdate };
  }

  static async getMessagesPaginated(chatId, page = 1) {
    return await MessageRepository.findByChatIdPaginated(chatId, page);
  }

  static async markMessageDelivered(messageId) {
    return await MessageRepository.markAsDelivered(messageId);
  }

  static async markMessageSeen(messageId) {
    return await MessageRepository.markAsSeen(messageId);
  }

  static async markChatSeen(chatId, receiverId) {
    const result = await MessageRepository.markChatMessagesSeen(chatId, receiverId);
    await MessageRepository.markChatLastMessageSeen(chatId, receiverId);
    return result;
  }

  static async deleteMessage(messageId) {
    const message = await MessageRepository.findById(messageId);
    if (!message) {
      const error = new Error('Message not found');
      error.statusCode = 404;
      throw error;
    }
    return await MessageRepository.delete(messageId);
  }

  static async editMessage(messageId, newContent) {
    const message = await MessageRepository.update(messageId, { content: encryptMessage(newContent) });
    if (!message) {
      const error = new Error('Message not found');
      error.statusCode = 404;
      throw error;
    }
    return message;
  }
}

export default MessageService;
