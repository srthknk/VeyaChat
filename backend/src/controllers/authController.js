import AuthService from '../services/authService.js';
import UserService from '../services/userService.js';
import { clearAuthCookie, setAuthCookie } from '../utils/authCookie.js';

export const googleLogin = async (req, res, next) => {
  try {
    const { user, token } = await AuthService.loginWithGoogle(req.body.credential);
    setAuthCookie(res, token);
    res.status(200).json({
      success: true,
      message: 'Google sign-in successful',
      data: { user: user.toJSON(), token },
    });
  } catch (error) {
    next(error);
  }
};

export const logout = async (req, res, next) => {
  try {
    clearAuthCookie(res);
    res.status(200).json({ success: true, message: 'Logged out successfully' });
  } catch (error) {
    next(error);
  }
};

export const getMe = async (req, res, next) => {
  try {
    const user = await UserService.getUserById(req.userId);
    res.status(200).json({ success: true, data: { user: user.toJSON() } });
  } catch (error) {
    next(error);
  }
};
