import test from 'node:test';
import assert from 'node:assert/strict';
import { LOCATION_MAX_AGE_MS, hasRecentLocation } from './locationAccess.js';

test('location access requires coordinates updated within the allowed window', () => {
  const now = Date.now();
  const location = {
    latitude: 37.5,
    longitude: -122.2,
    updatedAt: new Date(now - LOCATION_MAX_AGE_MS).toISOString(),
  };

  assert.equal(hasRecentLocation(location, now), true);
  assert.equal(hasRecentLocation({ ...location, updatedAt: new Date(now - LOCATION_MAX_AGE_MS - 1).toISOString() }, now), false);
  assert.equal(hasRecentLocation({ ...location, updatedAt: new Date(now + 1).toISOString() }, now), false);
  assert.equal(hasRecentLocation({ ...location, latitude: null }, now), false);
});
