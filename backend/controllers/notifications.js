import Notification from '../models/Notification.js';
import { asyncHandler } from '../middleware/errorHandler.js';

// @desc    Get user notifications
// @route   GET /api/notifications
// @access  Private
export const getNotifications = asyncHandler(async (req, res) => {
    const {
        type,
        priority,
        isRead,
        page = 1,
        limit = 20,
        sort = '-createdAt'
    } = req.query;

    // Build query
    const query = { userId: req.user.id };

    // Add filters
    if (type) query.type = type;
    if (priority) query.priority = priority;
    if (isRead !== undefined) query.isRead = isRead === 'true';

    // Execute query with pagination
    const notifications = await Notification.find(query)
        .sort(sort)
        .limit(limit * 1)
        .skip((page - 1) * limit)
        .populate('relatedAssignment', 'title dueDate status');

    // Get total count for pagination
    const total = await Notification.countDocuments(query);

    // Get unread count
    const unreadCount = await Notification.countDocuments({
        userId: req.user.id,
        isRead: false
    });

    res.status(200).json({
        status: 'success',
        data: {
            notifications,
            unreadCount,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total,
                pages: Math.ceil(total / limit)
            }
        }
    });
});

// @desc    Get unread notification count
// @route   GET /api/notifications/unread-count
// @access  Private
export const getUnreadCount = asyncHandler(async (req, res) => {
    const unreadCount = await Notification.countDocuments({
        userId: req.user.id,
        isRead: false
    });

    res.status(200).json({
        status: 'success',
        data: { unreadCount }
    });
});

// @desc    Mark notification as read
// @route   PUT /api/notifications/:id/read
// @access  Private
export const markAsRead = asyncHandler(async (req, res) => {
    const notification = await Notification.findOne({
        _id: req.params.id,
        userId: req.user.id
    });

    if (!notification) {
        return res.status(404).json({
            status: 'error',
            message: 'Notification not found'
        });
    }

    await notification.markAsRead();

    res.status(200).json({
        status: 'success',
        message: 'Notification marked as read',
        data: { notification }
    });
});

// @desc    Mark all notifications as read
// @route   PUT /api/notifications/read-all
// @access  Private
export const markAllAsRead = asyncHandler(async (req, res) => {
    const result = await Notification.updateMany(
        { userId: req.user.id, isRead: false },
        { 
            isRead: true, 
            readAt: new Date() 
        }
    );

    res.status(200).json({
        status: 'success',
        message: `${result.modifiedCount} notifications marked as read`,
        data: { updatedCount: result.modifiedCount }
    });
});

// @desc    Delete notification
// @route   DELETE /api/notifications/:id
// @access  Private
export const deleteNotification = asyncHandler(async (req, res) => {
    const notification = await Notification.findOne({
        _id: req.params.id,
        userId: req.user.id
    });

    if (!notification) {
        return res.status(404).json({
            status: 'error',
            message: 'Notification not found'
        });
    }

    await Notification.findByIdAndDelete(req.params.id);

    res.status(200).json({
        status: 'success',
        message: 'Notification deleted'
    });
});

// @desc    Clear old notifications
// @route   DELETE /api/notifications/clear-old
// @access  Private
export const clearOldNotifications = asyncHandler(async (req, res) => {
    const { days = 30 } = req.query;
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - parseInt(days));

    const result = await Notification.deleteMany({
        userId: req.user.id,
        isRead: true,
        createdAt: { $lt: cutoffDate }
    });

    res.status(200).json({
        status: 'success',
        message: `${result.deletedCount} old notifications cleared`,
        data: { deletedCount: result.deletedCount }
    });
});

// @desc    Create manual notification (for testing)
// @route   POST /api/notifications
// @access  Private
export const createNotification = asyncHandler(async (req, res) => {
    const { title, message, type = 'system', priority = 'medium' } = req.body;

    const notification = await Notification.create({
        userId: req.user.id,
        title,
        message,
        type,
        priority
    });

    res.status(201).json({
        status: 'success',
        message: 'Notification created',
        data: { notification }
    });
});

// @desc    Get notification statistics
// @route   GET /api/notifications/stats
// @access  Private
export const getNotificationStats = asyncHandler(async (req, res) => {
    const userId = req.user.id;

    const stats = await Notification.aggregate([
        { $match: { userId: userId } },
        {
            $group: {
                _id: null,
                total: { $sum: 1 },
                unread: {
                    $sum: { $cond: [{ $eq: ['$isRead', false] }, 1, 0] }
                },
                byType: {
                    $push: {
                        type: '$type',
                        isRead: '$isRead'
                    }
                },
                byPriority: {
                    $push: {
                        priority: '$priority',
                        isRead: '$isRead'
                    }
                }
            }
        }
    ]);

    // Process the stats to get counts by type and priority
    const typeStats = {};
    const priorityStats = {};

    if (stats.length > 0) {
        stats[0].byType.forEach(item => {
            if (!typeStats[item.type]) {
                typeStats[item.type] = { total: 0, unread: 0 };
            }
            typeStats[item.type].total++;
            if (!item.isRead) typeStats[item.type].unread++;
        });

        stats[0].byPriority.forEach(item => {
            if (!priorityStats[item.priority]) {
                priorityStats[item.priority] = { total: 0, unread: 0 };
            }
            priorityStats[item.priority].total++;
            if (!item.isRead) priorityStats[item.priority].unread++;
        });
    }

    res.status(200).json({
        status: 'success',
        data: {
            total: stats[0]?.total || 0,
            unread: stats[0]?.unread || 0,
            byType: typeStats,
            byPriority: priorityStats
        }
    });
});
