import express from 'express';
import { body } from 'express-validator';
import {
    getNotifications,
    getUnreadCount,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    clearOldNotifications,
    createNotification,
    getNotificationStats
} from '../controllers/notifications.js';
import { protect } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validation.js';

const router = express.Router();

// All notification routes require authentication
router.use(protect);

// Validation rules
const createNotificationValidation = [
    body('title')
        .trim()
        .isLength({ min: 1, max: 200 })
        .withMessage('Title is required and must be less than 200 characters'),
    body('message')
        .trim()
        .isLength({ min: 1, max: 1000 })
        .withMessage('Message is required and must be less than 1000 characters'),
    body('type')
        .optional()
        .isIn(['reminder', 'deadline', 'overdue', 'sync', 'platform', 'system'])
        .withMessage('Invalid notification type'),
    body('priority')
        .optional()
        .isIn(['low', 'medium', 'high', 'urgent'])
        .withMessage('Invalid priority level')
];

// Routes
router.get('/', getNotifications);
router.get('/unread-count', getUnreadCount);
router.get('/stats', getNotificationStats);
router.post('/', createNotificationValidation, validateRequest, createNotification);
router.put('/read-all', markAllAsRead);
router.delete('/clear-old', clearOldNotifications);
router.put('/:id/read', markAsRead);
router.delete('/:id', deleteNotification);

export default router;
