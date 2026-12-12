import express from 'express';
import authenticate, { optionalAuthenticate } from '../middleware/authenticate.js';
import {
  changePassword,
  getCurrentUser,
  login,
  logout,
  register,
  updateProfile,
} from '../controllers/authController.js';

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.post('/logout', logout);
router.get('/me', optionalAuthenticate, getCurrentUser);
router.patch('/profile', authenticate, updateProfile);
router.patch('/password', authenticate, changePassword);

export default router;
