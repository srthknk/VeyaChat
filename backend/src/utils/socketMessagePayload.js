import mongoose from 'mongoose';
import { MAX_FILE_SIZE } from '../config/constants.js';

const MESSAGE_TYPES = new Set(['text', 'image', 'video', 'file', 'audio', 'gif']);
const CLIENT_MESSAGE_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

const isValidMediaUrl = (mediaUrl) => {
  if (mediaUrl === null || mediaUrl === undefined) return true;
  if (typeof mediaUrl !== 'string' || mediaUrl.length === 0) return false;

  if (mediaUrl.startsWith('data:')) {
    const match = mediaUrl.match(/^data:(?:image|video|audio|application)\/[A-Za-z0-9.+-]+;base64,([A-Za-z0-9+/]*={0,2})$/);
    if (!match) return false;
    const base64 = match[1];
    const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
    return Math.floor(base64.length * 3 / 4) - padding <= MAX_FILE_SIZE;
  }

  if (mediaUrl.length > 2048) return false;
  try {
    const url = new URL(mediaUrl);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
};

export const validateSocketMessagePayload = (payload) => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Invalid message payload');
  }

  const { chatId, receiverId, content, messageType = 'text', mediaUrl = null, clientMessageId } = payload;
  if (!mongoose.Types.ObjectId.isValid(chatId) || !mongoose.Types.ObjectId.isValid(receiverId)) {
    throw new Error('Invalid chat or receiver');
  }
  if (typeof content !== 'string' || !content.trim() || content.length > 5000) {
    throw new Error('Message content must contain 1 to 5000 characters');
  }
  if (!MESSAGE_TYPES.has(messageType)) {
    throw new Error('Invalid message type');
  }
  if (typeof clientMessageId !== 'string' || !CLIENT_MESSAGE_ID_PATTERN.test(clientMessageId)) {
    throw new Error('Invalid client message ID');
  }
  if (!isValidMediaUrl(mediaUrl)) {
    throw new Error('Invalid or oversized media');
  }

  return {
    chatId,
    receiverId,
    content: content.trim(),
    messageType,
    mediaUrl,
    clientMessageId,
  };
};
