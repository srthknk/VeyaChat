import jwt from 'jsonwebtoken';
import axios from 'axios';
import crypto from 'node:crypto';
import { UserRepository } from '../repositories/userRepository.js';
import { JWT_EXPIRE } from '../config/constants.js';

export class AuthService {
  static generateToken(userId) {
    return jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: JWT_EXPIRE });
  }

  static async verifyGoogleCredential(credential) {
    if (!process.env.GOOGLE_CLIENT_ID) {
      const error = new Error('Google authentication is not configured');
      error.statusCode = 503;
      throw error;
    }
    if (typeof credential !== 'string' || !credential.trim()) {
      const error = new Error('A Google credential is required');
      error.statusCode = 400;
      throw error;
    }

    const response = await axios.get('https://oauth2.googleapis.com/tokeninfo', {
      params: { id_token: credential },
      timeout: 10000,
    });
    const claims = response.data;
    if (
      claims.aud !== process.env.GOOGLE_CLIENT_ID ||
      ![true, 'true'].includes(claims.email_verified) ||
      !claims.sub ||
      !claims.email
    ) {
      const error = new Error('Invalid Google account');
      error.statusCode = 401;
      throw error;
    }
    return { ...claims, email: claims.email.toLowerCase() };
  }

  static async createGoogleUser(claims) {
    const emailName = claims.email.split('@')[0];
    const baseName = emailName.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 13);
    const usernamePrefix = baseName.length >= 4 ? baseName : `veya${baseName}`.slice(0, 13);
    const [nameFirst = '', ...nameRest] = (claims.name || '').trim().split(/\s+/);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const username = `${usernamePrefix}_${crypto.randomBytes(3).toString('hex')}`;
      try {
        return await UserRepository.create({
          username,
          googleId: claims.sub,
          googleEmail: claims.email,
          firstName: (claims.given_name || nameFirst).slice(0, 40),
          lastName: (claims.family_name || nameRest.join(' ')).slice(0, 40),
          profilePicture: claims.picture || null,
        });
      } catch (error) {
        if (error.code !== 11000) throw error;

        const existingUser = await UserRepository.findByGoogleId(claims.sub)
          || await UserRepository.findByGoogleEmail(claims.email);
        if (existingUser) return existingUser;
        if (!error.keyPattern?.username && !error.keyPattern?.usernameLower) throw error;
      }
    }

    const error = new Error('Unable to create a unique Veya username. Please try again.');
    error.statusCode = 503;
    throw error;
  }

  static async loginWithGoogle(credential) {
    const claims = await this.verifyGoogleCredential(credential);
    let user = await UserRepository.findByGoogleId(claims.sub);

    if (!user) {
      const emailMatch = await UserRepository.findByGoogleEmail(claims.email);
      if (emailMatch) {
        if (emailMatch.googleId && emailMatch.googleId !== claims.sub) {
          const error = new Error('This Google account email is already linked to another Google account');
          error.statusCode = 409;
          throw error;
        }
        user = await UserRepository.update(emailMatch._id, { googleId: claims.sub });
      } else {
        user = await this.createGoogleUser(claims);
      }
    }

    return { user, token: this.generateToken(user._id) };
  }
}

export default AuthService;
