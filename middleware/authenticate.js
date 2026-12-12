import jwt from 'jsonwebtoken';
import User from '../models/User.js';

export default async function authenticate(req, res, next) {
  const token = req.cookies?.chronix_token;

  if (!token) {
    res.status(401);
    return next(new Error('Please sign in to continue.'));
  }

  if (!process.env.JWT_SECRET) {
    res.status(500);
    return next(new Error('Authentication is not configured. Set JWT_SECRET in the backend environment.'));
  }

  try {
    const { userId } = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(userId);

    if (!user) {
      res.status(401);
      return next(new Error('Your account could not be found. Please sign in again.'));
    }

    req.user = user;
    return next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      res.status(401);
      return next(new Error('Your session has expired. Please sign in again.'));
    }
    return next(error);
  }
}

export async function optionalAuthenticate(req, res, next) {
  if (!req.cookies?.chronix_token) {
    req.user = null;
    return next();
  }
  return authenticate(req, res, next);
}
