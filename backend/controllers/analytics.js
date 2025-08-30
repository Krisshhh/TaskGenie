import Assignment from '../models/Assignment.js';
import User from '../models/User.js';
import Notification from '../models/Notification.js';
import { asyncHandler } from '../middleware/errorHandler.js';

// @desc    Get dashboard overview data
// @route   GET /api/analytics/dashboard
// @access  Private
export const getDashboardData = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const now = new Date();
    const startOfWeek = new Date(now.setDate(now.getDate() - now.getDay()));
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 6);

    // Get assignment counts by status
    const assignmentStats = await Assignment.aggregate([
        { $match: { userId: userId, isArchived: false } },
        {
            $group: {
                _id: '$status',
                count: { $sum: 1 }
            }
        }
    ]);

    // Get upcoming assignments (next 7 days)
    const upcomingAssignments = await Assignment.find({
        userId: userId,
        status: { $ne: 'completed' },
        dueDate: { 
            $gte: new Date(),
            $lte: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
        }
    }).sort('dueDate').limit(5);

    // Get overdue assignments
    const overdueAssignments = await Assignment.find({
        userId: userId,
        status: { $ne: 'completed' },
        dueDate: { $lt: new Date() }
    }).sort('dueDate');

    // Get this week's completed assignments
    const thisWeekCompleted = await Assignment.countDocuments({
        userId: userId,
        status: 'completed',
        completedDate: { $gte: startOfWeek, $lte: endOfWeek }
    });

    // Get completion rate (last 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    const totalLast30Days = await Assignment.countDocuments({
        userId: userId,
        createdAt: { $gte: thirtyDaysAgo }
    });
    
    const completedLast30Days = await Assignment.countDocuments({
        userId: userId,
        status: 'completed',
        completedDate: { $gte: thirtyDaysAgo }
    });

    const completionRate = totalLast30Days > 0 ? 
        Math.round((completedLast30Days / totalLast30Days) * 100) : 0;

    // Get unread notifications count
    const unreadNotifications = await Notification.countDocuments({
        userId: userId,
        isRead: false
    });

    // Process assignment stats into a more usable format
    const statusCounts = {
        pending: 0,
        'in-progress': 0,
        completed: 0,
        overdue: 0
    };

    assignmentStats.forEach(stat => {
        statusCounts[stat._id] = stat.count;
    });

    // Add overdue count
    statusCounts.overdue = overdueAssignments.length;

    res.status(200).json({
        status: 'success',
        data: {
            assignmentCounts: statusCounts,
            upcomingAssignments,
            overdueAssignments,
            thisWeekCompleted,
            completionRate,
            unreadNotifications,
            summary: {
                totalActive: statusCounts.pending + statusCounts['in-progress'],
                totalCompleted: statusCounts.completed,
                totalOverdue: statusCounts.overdue,
                productivityScore: Math.max(0, completionRate - (statusCounts.overdue * 10))
            }
        }
    });
});

// @desc    Get assignment analytics
// @route   GET /api/analytics/assignments
// @access  Private
export const getAssignmentAnalytics = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { period = '30' } = req.query; // days
    
    const daysBack = parseInt(period);
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - daysBack);

    // Get assignments by status over time
    const assignmentTrends = await Assignment.aggregate([
        { 
            $match: { 
                userId: userId, 
                createdAt: { $gte: startDate }
            }
        },
        {
            $group: {
                _id: {
                    date: {
                        $dateToString: {
                            format: '%Y-%m-%d',
                            date: '$createdAt'
                        }
                    },
                    status: '$status'
                },
                count: { $sum: 1 }
            }
        },
        { $sort: { '_id.date': 1 } }
    ]);

    // Get assignments by platform
    const platformStats = await Assignment.aggregate([
        { $match: { userId: userId } },
        {
            $group: {
                _id: '$platform',
                total: { $sum: 1 },
                completed: {
                    $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
                },
                overdue: {
                    $sum: { 
                        $cond: [
                            { 
                                $and: [
                                    { $ne: ['$status', 'completed'] },
                                    { $lt: ['$dueDate', new Date()] }
                                ]
                            }, 
                            1, 
                            0
                        ] 
                    }
                }
            }
        }
    ]);

    // Get assignments by priority
    const priorityStats = await Assignment.aggregate([
        { $match: { userId: userId } },
        {
            $group: {
                _id: '$priority',
                total: { $sum: 1 },
                completed: {
                    $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
                },
                averageCompletionTime: {
                    $avg: {
                        $cond: [
                            { $eq: ['$status', 'completed'] },
                            {
                                $divide: [
                                    { $subtract: ['$completedDate', '$assignedDate'] },
                                    1000 * 60 * 60 * 24 // Convert to days
                                ]
                            },
                            null
                        ]
                    }
                }
            }
        }
    ]);

    // Get completion time patterns
    const completionPatterns = await Assignment.aggregate([
        { 
            $match: { 
                userId: userId, 
                status: 'completed',
                completedDate: { $exists: true, $ne: null }
            }
        },
        {
            $group: {
                _id: {
                    dayOfWeek: { $dayOfWeek: '$completedDate' },
                    hour: { $hour: '$completedDate' }
                },
                count: { $sum: 1 }
            }
        }
    ]);

    res.status(200).json({
        status: 'success',
        data: {
            trends: assignmentTrends,
            platformStats,
            priorityStats,
            completionPatterns,
            period: daysBack
        }
    });
});

// @desc    Get performance metrics
// @route   GET /api/analytics/performance
// @access  Private
export const getPerformanceMetrics = asyncHandler(async (req, res) => {
    const userId = req.user.id;

    // Get user's current stats
    const user = await User.findById(userId).select('stats');

    // Calculate recent performance (last 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const recentStats = await Assignment.aggregate([
        { 
            $match: { 
                userId: userId,
                createdAt: { $gte: thirtyDaysAgo }
            }
        },
        {
            $group: {
                _id: null,
                totalAssignments: { $sum: 1 },
                completedAssignments: {
                    $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
                },
                overdueAssignments: {
                    $sum: {
                        $cond: [
                            {
                                $and: [
                                    { $ne: ['$status', 'completed'] },
                                    { $lt: ['$dueDate', new Date()] }
                                ]
                            },
                            1,
                            0
                        ]
                    }
                },
                averageCompletionTime: {
                    $avg: {
                        $cond: [
                            { $eq: ['$status', 'completed'] },
                            {
                                $divide: [
                                    { $subtract: ['$completedDate', '$assignedDate'] },
                                    1000 * 60 * 60 * 24 // Convert to days
                                ]
                            },
                            null
                        ]
                    }
                }
            }
        }
    ]);

    // Calculate streaks
    const completedAssignments = await Assignment.find({
        userId: userId,
        status: 'completed'
    }).sort('-completedDate').select('completedDate');

    let currentStreak = 0;
    let longestStreak = 0;
    let tempStreak = 0;
    let lastDate = null;

    completedAssignments.forEach(assignment => {
        const completedDate = new Date(assignment.completedDate);
        completedDate.setHours(0, 0, 0, 0);

        if (!lastDate) {
            tempStreak = 1;
            currentStreak = 1;
        } else {
            const diffDays = Math.floor((lastDate - completedDate) / (1000 * 60 * 60 * 24));
            
            if (diffDays === 1) {
                tempStreak++;
                if (currentStreak === tempStreak - 1) {
                    currentStreak = tempStreak;
                }
            } else {
                if (currentStreak === tempStreak) {
                    currentStreak = 0; // Break current streak
                }
                tempStreak = 1;
            }
        }

        longestStreak = Math.max(longestStreak, tempStreak);
        lastDate = completedDate;
    });

    const recent = recentStats[0] || {
        totalAssignments: 0,
        completedAssignments: 0,
        overdueAssignments: 0,
        averageCompletionTime: 0
    };

    const completionRate = recent.totalAssignments > 0 ? 
        Math.round((recent.completedAssignments / recent.totalAssignments) * 100) : 0;

    const onTimeRate = recent.totalAssignments > 0 ?
        Math.round(((recent.totalAssignments - recent.overdueAssignments) / recent.totalAssignments) * 100) : 0;

    res.status(200).json({
        status: 'success',
        data: {
            overall: {
                totalAssignments: user.stats.totalAssignments,
                completedAssignments: user.stats.completedAssignments,
                currentStreak: currentStreak,
                longestStreak: longestStreak,
                averageCompletionTime: user.stats.averageCompletionTime
            },
            recent: {
                period: '30 days',
                totalAssignments: recent.totalAssignments,
                completedAssignments: recent.completedAssignments,
                overdueAssignments: recent.overdueAssignments,
                completionRate,
                onTimeRate,
                averageCompletionTime: Math.round(recent.averageCompletionTime || 0)
            },
            trends: {
                improvementRate: completionRate > (user.stats.completedAssignments / user.stats.totalAssignments * 100) ? 'improving' : 'declining',
                productivity: Math.max(0, completionRate - (recent.overdueAssignments / recent.totalAssignments * 100 * 2))
            }
        }
    });
});

// @desc    Get weekly summary
// @route   GET /api/analytics/weekly-summary
// @access  Private
export const getWeeklySummary = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const now = new Date();
    
    // Get start of current week (Sunday)
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - now.getDay());
    startOfWeek.setHours(0, 0, 0, 0);
    
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 6);
    endOfWeek.setHours(23, 59, 59, 999);

    // Get this week's data
    const thisWeekData = await Assignment.aggregate([
        {
            $match: {
                userId: userId,
                $or: [
                    { createdAt: { $gte: startOfWeek, $lte: endOfWeek } },
                    { completedDate: { $gte: startOfWeek, $lte: endOfWeek } },
                    { dueDate: { $gte: startOfWeek, $lte: endOfWeek } }
                ]
            }
        },
        {
            $group: {
                _id: null,
                assignmentsCreated: {
                    $sum: {
                        $cond: [
                            { $and: [
                                { $gte: ['$createdAt', startOfWeek] },
                                { $lte: ['$createdAt', endOfWeek] }
                            ]},
                            1,
                            0
                        ]
                    }
                },
                assignmentsCompleted: {
                    $sum: {
                        $cond: [
                            { $and: [
                                { $gte: ['$completedDate', startOfWeek] },
                                { $lte: ['$completedDate', endOfWeek] }
                            ]},
                            1,
                            0
                        ]
                    }
                },
                assignmentsDue: {
                    $sum: {
                        $cond: [
                            { $and: [
                                { $gte: ['$dueDate', startOfWeek] },
                                { $lte: ['$dueDate', endOfWeek] }
                            ]},
                            1,
                            0
                        ]
                    }
                }
            }
        }
    ]);

    const weekData = thisWeekData[0] || {
        assignmentsCreated: 0,
        assignmentsCompleted: 0,
        assignmentsDue: 0
    };

    // Get daily breakdown
    const dailyBreakdown = await Assignment.aggregate([
        {
            $match: {
                userId: userId,
                completedDate: { $gte: startOfWeek, $lte: endOfWeek }
            }
        },
        {
            $group: {
                _id: {
                    dayOfWeek: { $dayOfWeek: '$completedDate' }
                },
                completed: { $sum: 1 }
            }
        }
    ]);

    // Format daily breakdown
    const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const dailyStats = daysOfWeek.map((day, index) => {
        const dayData = dailyBreakdown.find(d => d._id.dayOfWeek === index + 1);
        return {
            day,
            completed: dayData ? dayData.completed : 0
        };
    });

    res.status(200).json({
        status: 'success',
        data: {
            week: {
                start: startOfWeek,
                end: endOfWeek
            },
            summary: weekData,
            dailyBreakdown: dailyStats,
            weeklyGoal: {
                target: 5, // Could be user configurable
                achieved: weekData.assignmentsCompleted,
                percentage: Math.round((weekData.assignmentsCompleted / 5) * 100)
            }
        }
    });
});
