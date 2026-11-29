import mongoose from 'mongoose';
import Chat from '../models/Chat.js';
import Message from '../models/Message.js';
import { decryptMessage } from '../utils/messageCrypto.js';

const decryptChat = (chat) => {
  if (chat?.lastMessage) chat.lastMessage = decryptMessage(chat.lastMessage);
  return chat;
};

export class ChatRepository {
  static async findById(chatId) {
    return decryptChat(await Chat.findById(chatId).populate('participants', 'username firstName lastName mobile bio profilePicture isOnline lastSeen'));
  }

  static async findBetweenUsers(userId1, userId2) {
    return decryptChat(await Chat.findOne({
      participants: {
        $all: [userId1, userId2],
      },
    }).populate('participants', 'username firstName lastName mobile bio profilePicture isOnline lastSeen'));
  }

  static async create(participants) {
    const chat = new Chat({ participants });
    return decryptChat(await chat.save());
  }

  static async findUserChats(userId) {
    const chats = await Chat.find({ participants: userId })
      .populate('participants', 'username firstName lastName mobile bio profilePicture isOnline lastSeen')
      .sort({ updatedAt: -1 });
    if (chats.length === 0) return [];

    const unreadRows = await Message.aggregate([
      {
        $match: {
          chatId: { $in: chats.map((chat) => chat._id) },
          receiverId: new mongoose.Types.ObjectId(userId),
          seen: { $ne: true },
          $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
        },
      },
      { $group: { _id: '$chatId', count: { $sum: 1 } } },
    ]);
    const unreadByChat = new Map(unreadRows.map(({ _id, count }) => [_id.toString(), count]));

    return chats.map((chat) => {
      const serializedChat = chat.toObject({ flattenMaps: true });
      serializedChat.unreadCounts = {
        ...(serializedChat.unreadCounts || {}),
        [String(userId)]: unreadByChat.get(chat._id.toString()) || 0,
      };
      return decryptChat(serializedChat);
    });
  }

  static async update(chatId, updateData) {
    return decryptChat(await Chat.findByIdAndUpdate(chatId, updateData, { new: true }).populate('participants', 'username firstName lastName mobile bio profilePicture isOnline lastSeen'));
  }

  static async delete(chatId) {
    return await Chat.findByIdAndDelete(chatId);
  }

  static async updateRetentionForUser(userId, retentionHours) {
    return await Chat.updateMany({ participants: userId }, { retentionHours });
  }
}

export default ChatRepository;
