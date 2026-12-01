import express from 'express';
import { getMe, googleLogin, logout } from '../controllers/authController.js';
import { verifyToken } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.post('/google', googleLogin);
router.post('/logout', verifyToken, logout);
router.get('/me', verifyToken, getMe);

export default router;
