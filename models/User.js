import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true,
    maxlength: 80,
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true,
    index: true,
  },
  passwordHash: {
    type: String,
    required: true,
    select: false,
  },
  preferences: {
    timeZone: { type: String, default: 'Asia/Calcutta' },
    timeFormat: { type: String, enum: ['12-hour', '24-hour'], default: '24-hour' },
  },
}, { timestamps: true });

export default mongoose.model('User', userSchema);
