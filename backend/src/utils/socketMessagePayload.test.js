import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSocketMessagePayload } from './socketMessagePayload.js';

const validPayload = {
  chatId: '507f1f77bcf86cd799439011',
  receiverId: '507f191e810c19729de860ea',
  content: '  Hello  ',
  messageType: 'text',
  clientMessageId: 'temp_123_abc',
};

test('socket message validation normalizes valid payloads', () => {
  assert.deepEqual(validateSocketMessagePayload(validPayload), {
    ...validPayload,
    content: 'Hello',
    mediaUrl: null,
  });
});

test('socket message validation rejects invalid types, IDs, and oversized content', () => {
  assert.throws(() => validateSocketMessagePayload({ ...validPayload, chatId: 'bad' }), /Invalid chat or receiver/);
  assert.throws(() => validateSocketMessagePayload({ ...validPayload, messageType: 'unknown' }), /Invalid message type/);
  assert.throws(() => validateSocketMessagePayload({ ...validPayload, content: 'x'.repeat(5001) }), /5000 characters/);
});

test('socket message validation rejects non-HTTP media and malformed data URLs', () => {
  assert.throws(() => validateSocketMessagePayload({ ...validPayload, mediaUrl: 'javascript:alert(1)' }), /Invalid or oversized media/);
  assert.throws(() => validateSocketMessagePayload({ ...validPayload, mediaUrl: 'data:image/png;base64,%%%' }), /Invalid or oversized media/);
});
