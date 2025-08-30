import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Please provide a name'],
        trim: true,
        maxlength: [50, 'Name cannot be more than 50 characters']
    },
    email: {
        type: String,
        required: [true, 'Please provide an email'],
        unique: true,
        lowercase: true,
        match: [
            /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
            'Please provide a valid email'
        ]
    },
    password: {
        type: String,
        required: [true, 'Please provide a password'],
        minlength: [6, 'Password must be at least 6 characters'],
        select: false // Don't include password in queries by default
    },
    userType: {
        type: String,
        enum: ['student', 'teacher', 'admin'],
        default: 'student'
    },
    avatar: {
        type: String,
        default: null
    },
    timezone: {
        type: String,
        default: 'UTC'
    },
    
    // Platform connections (Legacy structure - keep for compatibility)
    platforms: {
        teams: {
            connected: { type: Boolean, default: false },
            accessToken: { type: String, select: false },
            refreshToken: { type: String, select: false },
            lastSync: { type: Date },
            userId: String,
            email: String
        },
        classroom: {
            connected: { type: Boolean, default: false },
            accessToken: { type: String, select: false },
            refreshToken: { type: String, select: false },
            lastSync: { type: Date },
            userId: String,
            email: String
        },
        moodle: {
            connected: { type: Boolean, default: false },
            url: String,
            username: String,
            token: { type: String, select: false },
            lastSync: { type: Date }
        }
    },

    // OAuth Platform Tokens (New structure)
    platformTokens: {
        google: {
            access_token: { type: String, select: false },
            refresh_token: { type: String, select: false },
            expires_at: { type: Date },
            token_type: { type: String, default: 'Bearer' },
            scope: { type: String },
            userInfo: {
                id: String,
                email: String,
                name: String,
                picture: String
            },
            connectedAt: { type: Date },
            refreshed_at: { type: Date }
        },
        microsoft: {
            access_token: { type: String, select: false },
            refresh_token: { type: String, select: false },
            expires_at: { type: Date },
            token_type: { type: String, default: 'Bearer' },
            scope: { type: String },
            userInfo: {
                id: String,
                email: String,
                name: String,
                picture: String
            },
            connectedAt: { type: Date },
            refreshed_at: { type: Date }
        }
    },

    // Notification preferences
    notifications: {
        email: { type: Boolean, default: true },
        push: { type: Boolean, default: true },
        sms: { type: Boolean, default: false },
        reminderTiming: {
            type: String,
            enum: ['early', 'normal', 'last-minute'],
            default: 'normal'
        },
        dailyDigest: { type: Boolean, default: true },
        weeklyReport: { type: Boolean, default: true }
    },

    // User preferences
    preferences: {
        theme: {
            type: String,
            enum: ['light', 'dark', 'auto'],
            default: 'light'
        },
        language: {
            type: String,
            default: 'en'
        },
        defaultView: {
            type: String,
            enum: ['dashboard', 'assignments', 'calendar'],
            default: 'dashboard'
        },
        itemsPerPage: {
            type: Number,
            default: 20,
            min: 5,
            max: 100
        }
    },

    // Stats
    stats: {
        totalAssignments: { type: Number, default: 0 },
        completedAssignments: { type: Number, default: 0 },
        averageCompletionTime: { type: Number, default: 0 }, // in hours
        currentStreak: { type: Number, default: 0 },
        longestStreak: { type: Number, default: 0 },
        lastActiveDate: { type: Date, default: Date.now }
    },

    // Account status
    isActive: {
        type: Boolean,
        default: true
    },
    emailVerified: {
        type: Boolean,
        default: false
    },
    lastLogin: {
        type: Date,
        default: Date.now
    }
}, {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

// Virtual for completion rate
userSchema.virtual('completionRate').get(function() {
    if (this.stats.totalAssignments === 0) return 0;
    return Math.round((this.stats.completedAssignments / this.stats.totalAssignments) * 100);
});

// Index for faster queries
userSchema.index({ email: 1 });
userSchema.index({ 'platforms.teams.connected': 1 });
userSchema.index({ 'platforms.classroom.connected': 1 });

// Hash password before saving
userSchema.pre('save', async function(next) {
    // Only hash the password if it has been modified (or is new)
    if (!this.isModified('password')) return next();

    try {
        // Hash password with cost of 12
        const salt = await bcrypt.genSalt(12);
        this.password = await bcrypt.hash(this.password, salt);
        next();
    } catch (error) {
        next(error);
    }
});

// Method to check password
userSchema.methods.matchPassword = async function(enteredPassword) {
    return await bcrypt.compare(enteredPassword, this.password);
};

// Method to generate JWT token
userSchema.methods.getSignedJwtToken = function() {
    return jwt.sign(
        { 
            id: this._id,
            email: this.email,
            userType: this.userType
        },
        process.env.JWT_SECRET,
        {
            expiresIn: process.env.JWT_EXPIRE || '7d'
        }
    );
};

// Method to update last login
userSchema.methods.updateLastLogin = function() {
    this.lastLogin = new Date();
    return this.save({ validateBeforeSave: false });
};

// Method to update stats
userSchema.methods.updateStats = function(assignmentCompleted = false) {
    if (assignmentCompleted) {
        this.stats.completedAssignments += 1;
        // Update streak logic can be added here
    }
    this.stats.lastActiveDate = new Date();
    return this.save({ validateBeforeSave: false });
};

export default mongoose.model('User', userSchema);
