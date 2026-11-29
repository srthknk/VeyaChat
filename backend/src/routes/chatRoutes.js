import express from 'express';
import { getChats, createChat, getChatById, markChatSeen, clearChat, deleteChat, updateRetention } from '../controllers/chatController.js';
import { verifyToken } from '../middlewares/authMiddleware.js';
import { requireLocationAccess } from '../middlewares/locationAccessMiddleware.js';

const router = express.Router();

router.get('/', verifyToken, requireLocationAccess, getChats);
router.post('/create', verifyToken, requireLocationAccess, createChat);
router.patch('/retention', verifyToken, requireLocationAccess, updateRetention);
router.post('/:chatId/seen', verifyToken, requireLocationAccess, markChatSeen);
router.post('/:chatId/clear', verifyToken, requireLocationAccess, clearChat);
router.delete('/:chatId', verifyToken, requireLocationAccess, deleteChat);
router.get('/:chatId', verifyToken, requireLocationAccess, getChatById);

export default router;
