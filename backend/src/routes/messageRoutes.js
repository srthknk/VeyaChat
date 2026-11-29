import express from 'express';
import { sendMessage, getMessages, deleteMessage, editMessage } from '../controllers/messageController.js';
import { validateSendMessage, handleValidationErrors } from '../validators/messageValidator.js';
import { verifyToken } from '../middlewares/authMiddleware.js';
import { requireLocationAccess } from '../middlewares/locationAccessMiddleware.js';

const router = express.Router();

router.get('/:chatId', verifyToken, requireLocationAccess, getMessages);
router.post('/send', verifyToken, requireLocationAccess, validateSendMessage, handleValidationErrors, sendMessage);
router.delete('/:id', verifyToken, requireLocationAccess, deleteMessage);
router.patch('/:id', verifyToken, requireLocationAccess, editMessage);

export default router;
