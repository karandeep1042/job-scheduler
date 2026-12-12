import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';

const COOKIE_NAME = 'chronix_token';

function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    preferences: user.preferences,
  };
}

function issueToken(user, rememberMe) {
  if (!process.env.JWT_SECRET) {
    const error = new Error('Authentication is not configured. Set JWT_SECRET in the backend environment.');
    error.statusCode = 500;
    throw error;
  }

  const maxAge = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  const token = jwt.sign({ userId: user._id.toString() }, process.env.JWT_SECRET, {
    expiresIn: rememberMe ? '30d' : '1d',
  });

  return { token, maxAge };
}

function authCookieOptions() {
  const isProduction = process.env.NODE_ENV === 'production';

  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'none' : 'lax',
    path: '/',
  };
}

function setAuthCookie(res, token, maxAge) {
  res.cookie(COOKIE_NAME, token, { ...authCookieOptions(), maxAge });
}

export async function register(req, res, next) {
  try {
    if (!process.env.JWT_SECRET) {
      res.status(500);
      throw new Error('Authentication is not configured. Set JWT_SECRET in the backend environment.');
    }
    const body = req.body || {};
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = body.password;

    if (name.length < 2 || name.length > 80) {
      res.status(400);
      throw new Error('Name must be between 2 and 80 characters.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400);
      throw new Error('Enter a valid email address.');
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
      res.status(400);
      throw new Error('Password must be between 8 and 72 characters.');
    }

    const existing = await User.findOne({ email });
    if (existing) {
      res.status(409);
      throw new Error('An account with this email already exists.');
    }

    const user = await User.create({
      name,
      email,
      passwordHash: await bcrypt.hash(password, 12),
    });
    const { token, maxAge } = issueToken(user, true);
    setAuthCookie(res, token, maxAge);

    res.status(201).json({
      success: true,
      message: 'Your Chronix account is ready.',
      data: { user: publicUser(user) },
    });
  } catch (error) {
    if (error.code === 11000) {
      res.status(409);
      error.message = 'An account with this email already exists.';
    }
    next(error);
  }
}

export async function login(req, res, next) {
  try {
    const body = req.body || {};
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = body.password;
    const user = await User.findOne({ email }).select('+passwordHash');

    if (!user || typeof password !== 'string' || !(await bcrypt.compare(password, user.passwordHash))) {
      res.status(401);
      throw new Error('Email or password is incorrect.');
    }

    const { token, maxAge } = issueToken(user, body.rememberMe === true);
    setAuthCookie(res, token, maxAge);
    res.json({
      success: true,
      message: 'Welcome back.',
      data: { user: publicUser(user) },
    });
  } catch (error) {
    next(error);
  }
}

export function logout(req, res) {
  res.clearCookie(COOKIE_NAME, authCookieOptions());
  res.json({ success: true, message: 'You have been signed out.' });
}

export function getCurrentUser(req, res) {
  res.json({ success: true, data: { user: req.user ? publicUser(req.user) : null } });
}

export async function updateProfile(req, res, next) {
  try {
    const body = req.body || {};
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const { timeZone, timeFormat } = body;

    if (name.length < 2 || name.length > 80) {
      res.status(400);
      throw new Error('Name must be between 2 and 80 characters.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400);
      throw new Error('Enter a valid email address.');
    }
    if (timeZone !== undefined && (typeof timeZone !== 'string' || timeZone.length > 80)) {
      res.status(400);
      throw new Error('Choose a valid time zone.');
    }
    if (timeFormat !== undefined && !['12-hour', '24-hour'].includes(timeFormat)) {
      res.status(400);
      throw new Error('Choose a valid time format.');
    }

    const duplicate = await User.findOne({ email, _id: { $ne: req.user._id } });
    if (duplicate) {
      res.status(409);
      throw new Error('That email address is already in use.');
    }

    req.user.name = name;
    req.user.email = email;
    if (timeZone !== undefined) req.user.preferences.timeZone = timeZone;
    if (timeFormat !== undefined) req.user.preferences.timeFormat = timeFormat;
    await req.user.save();

    res.json({
      success: true,
      message: 'Your profile has been updated.',
      data: { user: publicUser(req.user) },
    });
  } catch (error) {
    if (error.code === 11000) {
      res.status(409);
      error.message = 'That email address is already in use.';
    }
    next(error);
  }
}

export async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 72) {
      res.status(400);
      throw new Error('New password must be between 8 and 72 characters.');
    }

    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!user || typeof currentPassword !== 'string' || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
      res.status(400);
      throw new Error('Current password is incorrect.');
    }

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    await user.save();
    res.json({ success: true, message: 'Your password has been changed.' });
  } catch (error) {
    next(error);
  }
}
