import mongoose from 'mongoose';
import { BIO_MAX_LENGTH } from '../config/constants.js';
import { isAdminUser } from '../utils/adminAccess.js';

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      minlength: 4,
      maxlength: 20,
      match: /^[a-zA-Z0-9_]+$/,
      lowercase: true,
    },
    usernameLower: {
      type: String,
      unique: true,
      lowercase: true,
    },
    mobile: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },
    googleId: {
      type: String,
      required: true,
      unique: true,
    },
    googleEmail: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    firstName: {
      type: String,
      trim: true,
      maxlength: 40,
      default: '',
    },
    lastName: {
      type: String,
      trim: true,
      maxlength: 40,
      default: '',
    },
    profilePicture: {
      type: String,
      default: null,
    },
    bio: {
      type: String,
      maxlength: BIO_MAX_LENGTH,
      default: '',
    },
    isOnline: {
      type: Boolean,
      default: false,
    },
    lastSeen: {
      type: Date,
      default: Date.now,
    },
    isAdmin: {
      type: Boolean,
      default: false,
    },
    location: {
      latitude: Number,
      longitude: Number,
      accuracy: Number,
      address: String,
      updatedAt: Date,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.pre('save', async function (next) {
  this.usernameLower = this.username.toLowerCase();
  next();
});

userSchema.methods.toJSON = function () {
  const obj = this.toObject();
  obj.isAdmin = isAdminUser(this);
  return obj;
};

export default mongoose.model('User', userSchema);
