import test from 'node:test';
import assert from 'node:assert/strict';
import AuthService from './authService.js';
import { UserRepository } from '../repositories/userRepository.js';

test('Google sign-in creates an account automatically on first use', async () => {
  const originalMethods = {
    verifyGoogleCredential: AuthService.verifyGoogleCredential,
    generateToken: AuthService.generateToken,
    findByGoogleId: UserRepository.findByGoogleId,
    findByGoogleEmail: UserRepository.findByGoogleEmail,
    create: UserRepository.create,
  };

  AuthService.verifyGoogleCredential = async (credential) => {
    assert.equal(credential, 'verified-google-token');
    return {
      sub: 'google-user-id',
      email: 'alice@example.com',
      given_name: 'Alice',
      family_name: 'Example',
    };
  };
  AuthService.generateToken = (userId) => `session:${userId}`;
  UserRepository.findByGoogleId = async () => null;
  UserRepository.findByGoogleEmail = async () => null;
  UserRepository.create = async (data) => ({ _id: 'veya-user-id', ...data });

  try {
    const result = await AuthService.loginWithGoogle('verified-google-token');
    assert.equal(result.user.googleId, 'google-user-id');
    assert.equal(result.user.googleEmail, 'alice@example.com');
    assert.equal(result.user.firstName, 'Alice');
    assert.match(result.user.username, /^[a-z0-9_]{4,20}$/);
    assert.equal(result.user.mobile, undefined);
    assert.equal(result.user.passwordHash, undefined);
    assert.equal(result.token, 'session:veya-user-id');
  } finally {
    AuthService.verifyGoogleCredential = originalMethods.verifyGoogleCredential;
    AuthService.generateToken = originalMethods.generateToken;
    UserRepository.findByGoogleId = originalMethods.findByGoogleId;
    UserRepository.findByGoogleEmail = originalMethods.findByGoogleEmail;
    UserRepository.create = originalMethods.create;
  }
});
