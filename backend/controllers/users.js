import User from '../models/User.js';
import Assignment from '../models/Assignment.js';
import { asyncHandler } from '../middleware/errorHandler.js';

// @desc    Get user profile
// @route   GET /api/users/profile
// @access  Private
export const getProfile = asyncHandler(async (req, res) => {
    const user = await User.findById(req.user.id).select('-password');

    res.status(200).json({
        status: 'success',
        data: {
            user
        }
    });
});

// @desc    Update user profile
// @route   PUT /api/users/profile
// @access  Private
export const updateProfile = asyncHandler(async (req, res) => {
    const { name, timezone, notifications, preferences } = req.body;

    const user = await User.findById(req.user.id);

    if (!user) {
        return res.status(404).json({
            status: 'error',
            message: 'User not found'
        });
    }

    // Update fields if provided
    if (name) user.name = name;
    if (timezone) user.timezone = timezone;
    if (notifications) {
        user.notifications = { ...user.notifications, ...notifications };
    }
    if (preferences) {
        user.preferences = { ...user.preferences, ...preferences };
    }

    await user.save();

    res.status(200).json({
        status: 'success',
        message: 'Profile updated successfully',
        data: {
            user
        }
    });
});

// @desc    Get user statistics
// @route   GET /api/users/stats
// @access  Private
export const getUserStats = asyncHandler(async (req, res) => {
    const userId = req.user.id;

    // Get comprehensive stats
    const [
        totalAssignments,
        completedAssignments,
        overdueAssignments,
        averageCompletionTime,
        subjectPerformance,
        weeklyProgress,
        monthlyProgress
    ] = await Promise.all([
        Assignment.countDocuments({ userId }),
        Assignment.countDocuments({ userId, status: 'completed' }),
        Assignment.countDocuments({ 
            userId, 
            dueDate: { $lt: new Date() },
            status: { $nin: ['completed', 'submitted'] }
        }),
        Assignment.aggregate([
            { $match: { userId: req.user._id, status: 'completed', actualHours: { $gt: 0 } } },
            { $group: { _id: null, avgHours: { $avg: '$actualHours' } } }
        ]),
        Assignment.aggregate([
            { $match: { userId: req.user._id } },
            { 
                $group: { 
                    _id: '$course.subject',
                    total: { $sum: 1 },
                    completed: {
                        $sum: {
                            $cond: [{ $eq: ['$status', 'completed'] }, 1, 0]
                        }
                    }
                }
            },
            {
                $project: {
                    subject: '$_id',
                    total: 1,
                    completed: 1,
                    completionRate: {
                        $cond: [
                            { $eq: ['$total', 0] },
                            0,
                            { $multiply: [{ $divide: ['$completed', '$total'] }, 100] }
                        ]
                    }
                }
            }
        ]),
        Assignment.aggregate([
            { 
                $match: { 
                    userId: req.user._id,
                    createdAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }
                }
            },
            {
                $group: {
                    _id: { $dayOfWeek: '$createdAt' },
                    count: { $sum: 1 }
                }
            }
        ]),
        Assignment.aggregate([
            { 
                $match: { 
                    userId: req.user._id,
                    createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
                }
            },
            {
                $group: {
                    _id: { $dayOfMonth: '$createdAt' },
                    count: { $sum: 1 }
                }
            }
        ])
    ]);

    const completionRate = totalAssignments > 0 
        ? Math.round((completedAssignments / totalAssignments) * 100) 
        : 0;

    const avgHours = averageCompletionTime.length > 0 
        ? Math.round(averageCompletionTime[0].avgHours * 10) / 10 
        : 0;

    res.status(200).json({
        status: 'success',
        data: {
            overview: {
                totalAssignments,
                completedAssignments,
                overdueAssignments,
                completionRate,
                averageCompletionTime: avgHours
            },
            subjectPerformance,
            weeklyProgress,
            monthlyProgress
        }
    });
});

// @desc    Delete user account
// @route   DELETE /api/users/account
// @access  Private
export const deleteAccount = asyncHandler(async (req, res) => {
    const { confirmPassword } = req.body;

    if (!confirmPassword) {
        return res.status(400).json({
            status: 'error',
            message: 'Please provide password to confirm account deletion'
        });
    }

    const user = await User.findById(req.user.id).select('+password');

    // Verify password
    const isMatch = await user.matchPassword(confirmPassword);

    if (!isMatch) {
        return res.status(400).json({
            status: 'error',
            message: 'Incorrect password'
        });
    }

    // Delete all user's assignments
    await Assignment.deleteMany({ userId: req.user.id });

    // Delete user account
    await User.findByIdAndDelete(req.user.id);

    res.status(200).json({
        status: 'success',
        message: 'Account deleted successfully'
    });
});
