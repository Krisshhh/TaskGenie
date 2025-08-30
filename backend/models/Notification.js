import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },
    
    // Notification content
    title: {
        type: String,
        required: [true, 'Notification title is required'],
        trim: true,
        maxlength: [200, 'Title cannot be more than 200 characters']
    },
    message: {
        type: String,
        required: [true, 'Notification message is required'],
        trim: true,
        maxlength: [1000, 'Message cannot be more than 1000 characters']
    },
    
    // Notification type and priority
    type: {
        type: String,
        enum: ['reminder', 'deadline', 'overdue', 'sync', 'platform', 'system'],
        required: true,
        index: true
    },
    priority: {
        type: String,
        enum: ['low', 'medium', 'high', 'urgent'],
        default: 'medium',
        index: true
    },
    
    // Status and interaction
    isRead: {
        type: Boolean,
        default: false,
        index: true
    },
    readAt: {
        type: Date,
        default: null
    },
    
    // Related objects
    relatedAssignment: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Assignment',
        default: null
    },
    relatedPlatform: {
        type: String,
        enum: ['teams', 'classroom', 'moodle', 'canvas'],
        default: null
    },
    
    // Scheduling
    scheduledFor: {
        type: Date,
        default: null,
        index: true
    },
    sentAt: {
        type: Date,
        default: null
    },
    
    // Delivery channels
    channels: {
        inApp: {
            enabled: { type: Boolean, default: true },
            delivered: { type: Boolean, default: false },
            deliveredAt: { type: Date, default: null }
        },
        email: {
            enabled: { type: Boolean, default: false },
            delivered: { type: Boolean, default: false },
            deliveredAt: { type: Date, default: null },
            emailId: { type: String, default: null }
        },
        push: {
            enabled: { type: Boolean, default: false },
            delivered: { type: Boolean, default: false },
            deliveredAt: { type: Date, default: null }
        }
    },
    
    // Action data
    actionRequired: {
        type: Boolean,
        default: false
    },
    actionUrl: {
        type: String,
        default: null
    },
    actionText: {
        type: String,
        default: null
    },
    
    // Metadata
    metadata: {
        type: mongoose.Schema.Types.Mixed,
        default: {}
    },
    
    // Expiry
    expiresAt: {
        type: Date,
        default: null,
        index: { expireAfterSeconds: 0 }
    }
}, {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

// Indexes for performance
notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, type: 1, createdAt: -1 });
notificationSchema.index({ scheduledFor: 1, 'channels.inApp.delivered': 1 });
notificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Virtual for time until expiry
notificationSchema.virtual('timeUntilExpiry').get(function() {
    if (!this.expiresAt) return null;
    return Math.max(0, this.expiresAt.getTime() - Date.now());
});

// Virtual for relative time
notificationSchema.virtual('timeAgo').get(function() {
    const now = new Date();
    const diff = now - this.createdAt;
    
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);
    
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    return `${days}d ago`;
});

// Instance method to mark as read
notificationSchema.methods.markAsRead = function() {
    this.isRead = true;
    this.readAt = new Date();
    return this.save();
};

// Instance method to mark as delivered for a channel
notificationSchema.methods.markAsDelivered = function(channel) {
    if (this.channels[channel]) {
        this.channels[channel].delivered = true;
        this.channels[channel].deliveredAt = new Date();
        return this.save();
    }
    throw new Error(`Invalid channel: ${channel}`);
};

// Static method to create reminder notification
notificationSchema.statics.createReminder = function(userId, assignment, reminderTime) {
    const timeUntil = assignment.dueDate - Date.now();
    const hours = Math.ceil(timeUntil / (1000 * 60 * 60));
    
    let title, message, priority;
    
    if (hours <= 1) {
        title = '🚨 Assignment Due Soon!';
        message = `"${assignment.title}" is due in less than 1 hour!`;
        priority = 'urgent';
    } else if (hours <= 24) {
        title = '⏰ Assignment Due Tomorrow';
        message = `"${assignment.title}" is due in ${hours} hours`;
        priority = 'high';
    } else if (hours <= 168) { // 1 week
        const days = Math.ceil(hours / 24);
        title = '📅 Assignment Reminder';
        message = `"${assignment.title}" is due in ${days} day${days > 1 ? 's' : ''}`;
        priority = 'medium';
    } else {
        title = '📚 Upcoming Assignment';
        message = `Don't forget about "${assignment.title}"`;
        priority = 'low';
    }
    
    return this.create({
        userId,
        title,
        message,
        type: 'reminder',
        priority,
        relatedAssignment: assignment._id,
        scheduledFor: reminderTime,
        actionRequired: true,
        actionUrl: `/assignment-details.html?id=${assignment._id}`,
        actionText: 'View Assignment',
        expiresAt: new Date(assignment.dueDate.getTime() + 24 * 60 * 60 * 1000) // Expire 24h after due date
    });
};

// Static method to create overdue notification
notificationSchema.statics.createOverdue = function(userId, assignment) {
    return this.create({
        userId,
        title: '❗ Assignment Overdue',
        message: `"${assignment.title}" was due on ${assignment.dueDate.toLocaleDateString()}`,
        type: 'overdue',
        priority: 'urgent',
        relatedAssignment: assignment._id,
        actionRequired: true,
        actionUrl: `/assignment-details.html?id=${assignment._id}`,
        actionText: 'Complete Now',
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // Expire after 30 days
    });
};

export default mongoose.model('Notification', notificationSchema);
