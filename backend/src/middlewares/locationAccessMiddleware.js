import UserService from '../services/userService.js';
import { hasRecentLocation } from '../utils/locationAccess.js';

export const requireLocationAccess = async (req, res, next) => {
  try {
    const hasLocation = await UserService.hasRecentLocation(req.userId);
    if (!hasLocation) {
      return res.status(403).json({
        success: false,
        message: 'Recent location access is required to use chat. Enable location and try again.',
      });
    }

    return next();
  } catch (error) {
    return next(error);
  }
};

export default requireLocationAccess;
