import mongoose from 'mongoose';

const assignmentSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },
    
    // Basic assignment info
    title: {
        type: String,
        required: [true, 'Assignment title is required'],
        trim: true,
        maxlength: [200, 'Title cannot be more than 200 characters']
    },
    description: {
        type: String,
        trim: true,
        maxlength: [2000, 'Description cannot be more than 2000 characters']
    },
    
    // Timing
    dueDate: {
        type: Date,
        required: [true, 'Due date is required'],
        index: true
    },
    assignedDate: {
        type: Date,
        default: Date.now
    },
    completedDate: {
        type: Date,
        default: null
    },
    
    // Platform information
    platform: {
        type: String,
        enum: ['teams', 'classroom', 'moodle', 'canvas', 'manual'],
        required: true,
        index: true
    },
    platformId: {
        type: String,
        default: null,
        index: true
    },
    platformUrl: {
        type: String,
        default: null
    },
    sourceId: {
        type: String,
        default: null,
        index: true
    },
    webUrl: {
        type: String,
        default: null
    },
    assignmentType: {
        type: String,
        enum: ['assignment', 'quiz', 'exam', 'project', 'discussion', 'other'],
        default: 'assignment'
    },
    submissionTypes: [String],
    maxPoints: {
        type: Number,
        min: 0,
        default: null
    },
    
    // Course/Class information
    course: {
        id: {
            type: String,
            default: null
        },
        name: {
            type: String,
            required: true,
            trim: true
        },
        code: {
            type: String,
            trim: true
        },
        instructor: {
            type: String,
            trim: true
        },
        subject: {
            type: String,
            trim: true,
            index: true
        },
        semester: {
            type: String,
            trim: true
        }
    },
    
    // Assignment properties
    status: {
        type: String,
        enum: ['pending', 'in_progress', 'submitted', 'completed', 'overdue'],
        default: 'pending',
        index: true
    },
    priority: {
        type: Number,
        min: 1,
        max: 10,
        default: 5
    },
    difficulty: {
        type: Number,
        min: 1,
        max: 5,
        default: 3
    },
    estimatedHours: {
        type: Number,
        min: 0,
        default: 0
    },
    actualHours: {
        type: Number,
        min: 0,
        default: 0
    },
    
    // Grading
    grading: {
        maxPoints: {
            type: Number,
            min: 0,
            default: 100
        },
        earnedPoints: {
            type: Number,
            min: 0,
            default: null
        },
        gradingScheme: {
            type: String,
            enum: ['points', 'percentage', 'letter', 'pass_fail'],
            default: 'points'
        },
        weight: {
            type: Number,
            min: 0,
            max: 1,
            default: 1
        }
    },
    
    // Attachments and resources
    attachments: [{
        name: String,
        url: String,
        type: String,
        size: Number,
        uploadedAt: { type: Date, default: Date.now }
    }],
    
    referenceLinks: [{
        title: String,
        url: String,
        description: String
    }],
    
    // User notes and progress
    userNotes: {
        type: String,
        maxlength: [1000, 'Notes cannot be more than 1000 characters']
    },
    
    progressNotes: [{
        note: String,
        timestamp: { type: Date, default: Date.now },
        hoursWorked: { type: Number, default: 0 }
    }],
    
    // Tags and categorization
    tags: [String],
    customFields: {
        type: Map,
        of: String
    },
    
    // Reminders and notifications
    reminders: [{
        type: {
            type: String,
            enum: ['email', 'push', 'sms'],
            required: true
        },
        scheduledFor: {
            type: Date,
            required: true
        },
        sent: {
            type: Boolean,
            default: false
        },
        message: String
    }],
    
    // Collaboration
    sharedWith: [{
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
        },
        permission: {
            type: String,
            enum: ['view', 'edit'],
            default: 'view'
        },
        sharedAt: {
            type: Date,
            default: Date.now
        }
    }],
    
    // Sync information
    lastSynced: {
        type: Date,
        default: Date.now
    },
    syncErrors: [{
        error: String,
        timestamp: { type: Date, default: Date.now },
        resolved: { type: Boolean, default: false }
    }],
    
    // Flags
    isArchived: {
        type: Boolean,
        default: false
    },
    isFavorite: {
        type: Boolean,
        default: false
    },
    allowLateSubmission: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

// Virtual fields
assignmentSchema.virtual('isOverdue').get(function() {
    return this.dueDate < new Date() && this.status !== 'completed' && this.status !== 'submitted';
});

assignmentSchema.virtual('timeRemaining').get(function() {
    const now = new Date();
    const due = new Date(this.dueDate);
    const diff = due - now;
    
    if (diff < 0) return { overdue: true, message: 'Overdue' };
    
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    
    if (days > 0) return { days, hours, message: `${days}d ${hours}h` };
    if (hours > 0) return { hours, minutes, message: `${hours}h ${minutes}m` };
    return { minutes, message: `${minutes}m` };
});

assignmentSchema.virtual('completionPercentage').get(function() {
    if (!this.estimatedHours || this.estimatedHours === 0) return 0;
    return Math.min(Math.round((this.actualHours / this.estimatedHours) * 100), 100);
});

assignmentSchema.virtual('priorityLevel').get(function() {
    if (this.priority >= 8) return 'high';
    if (this.priority >= 5) return 'medium';
    return 'low';
});

// Indexes for efficient queries
assignmentSchema.index({ userId: 1, dueDate: 1 });
assignmentSchema.index({ userId: 1, status: 1 });
assignmentSchema.index({ userId: 1, platform: 1 });
assignmentSchema.index({ userId: 1, 'course.subject': 1 });
assignmentSchema.index({ userId: 1, priority: -1 });
assignmentSchema.index({ platformId: 1, platform: 1 });
assignmentSchema.index({ userId: 1, sourceId: 1, platform: 1 }); // For OAuth sync

// Middleware to update assignment status based on due date
assignmentSchema.pre('save', function(next) {
    // Auto-set status to overdue if past due date and not completed
    if (this.dueDate < new Date() && 
        this.status !== 'completed' && 
        this.status !== 'submitted' && 
        this.status !== 'overdue') {
        this.status = 'overdue';
    }
    
    // Set completed date when status changes to completed
    if (this.status === 'completed' && !this.completedDate) {
        this.completedDate = new Date();
    }
    
    next();
});

// Method to calculate dynamic priority
assignmentSchema.methods.calculateDynamicPriority = function() {
    const now = new Date();
    const dueDate = new Date(this.dueDate);
    const timeDiff = dueDate - now;
    const daysUntilDue = timeDiff / (1000 * 60 * 60 * 24);
    
    let dynamicPriority = this.priority;
    
    // Increase priority as due date approaches
    if (daysUntilDue <= 1) dynamicPriority += 3;
    else if (daysUntilDue <= 3) dynamicPriority += 2;
    else if (daysUntilDue <= 7) dynamicPriority += 1;
    
    // Increase priority for high difficulty
    if (this.difficulty >= 4) dynamicPriority += 1;
    
    // Increase priority if overdue
    if (daysUntilDue < 0) dynamicPriority += 5;
    
    return Math.min(dynamicPriority, 10);
};

// Method to add progress note
assignmentSchema.methods.addProgressNote = function(note, hoursWorked = 0) {
    this.progressNotes.push({
        note,
        hoursWorked,
        timestamp: new Date()
    });
    
    if (hoursWorked > 0) {
        this.actualHours += hoursWorked;
    }
    
    return this.save();
};

// Static method to get assignments due soon
assignmentSchema.statics.getDueSoon = function(userId, days = 7) {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + days);
    
    return this.find({
        userId,
        dueDate: { $lte: futureDate },
        status: { $nin: ['completed', 'submitted'] },
        isArchived: false
    }).sort({ dueDate: 1 });
};

// Static method to get overdue assignments
assignmentSchema.statics.getOverdue = function(userId) {
    return this.find({
        userId,
        dueDate: { $lt: new Date() },
        status: { $nin: ['completed', 'submitted'] },
        isArchived: false
    }).sort({ dueDate: 1 });
};

export default mongoose.model('Assignment', assignmentSchema);
