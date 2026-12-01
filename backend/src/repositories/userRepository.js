import User from '../models/User.js';
import { hasRecentLocation } from '../utils/locationAccess.js';

export class UserRepository {
  static async findById(userId) {
    return await User.findById(userId);
  }

  static async findByGoogleId(googleId) {
    return await User.findOne({ googleId });
  }

  static async findByGoogleEmail(googleEmail) {
    return await User.findOne({ googleEmail: googleEmail.toLowerCase() });
  }

  static async create(userData) {
    const user = new User(userData);
    return await user.save();
  }

  static async update(userId, updateData) {
    return await User.findByIdAndUpdate(userId, updateData, { new: true });
  }

  static async updateLocation(userId, location) {
    return await User.findByIdAndUpdate(userId, { location }, { new: true });
  }

  static async hasRecentLocation(userId) {
    const user = await User.findById(userId).select('location').lean();
    return hasRecentLocation(user?.location);
  }

  static async search(query) {
    const searchQuery = query.toLowerCase();
    return await User.find({
      usernameLower: { $regex: searchQuery, $options: 'i' },
    }).select('_id username profilePicture bio isOnline lastSeen');
  }

  static async updateOnlineStatus(userId, isOnline) {
    const updateData = {
      isOnline,
    };
    if (!isOnline) {
      updateData.lastSeen = new Date();
    }
    return await User.findByIdAndUpdate(userId, updateData, { new: true });
  }

}

export default UserRepository;
