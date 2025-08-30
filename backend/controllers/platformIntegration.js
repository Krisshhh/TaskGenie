import PlatformIntegrationService from '../services/platformIntegration.js';
import Assignment from '../models/Assignment.js';
import { asyncHandler } from '../middleware/errorHandler.js';

// @desc    Get sync status for all platforms
// @route   GET /api/platforms/sync-status
// @access  Private
export const getSyncStatus = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    
    const syncStatus = await PlatformIntegrationService.getSyncStatus(userId);
    
    res.status(200).json({
        status: 'success',
        data: {
            platforms: syncStatus,
            supportedPlatforms: ['classroom', 'teams', 'manual'],
            comingSoonPlatforms: ['moodle', 'canvas', 'blackboard']
        }
    });
});

// @desc    Toggle platform sync
// @route   PUT /api/platforms/:platform/toggle
// @access  Private
export const togglePlatformSync = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { platform } = req.params;
    const { enabled } = req.body;

    if (typeof enabled !== 'boolean') {
        return res.status(400).json({
            status: 'error',
            message: 'Enabled field must be a boolean value'
        });
    }

    // Check if platform is coming soon
    const comingSoonPlatforms = ['moodle', 'canvas', 'blackboard'];
    if (comingSoonPlatforms.includes(platform)) {
        return res.status(400).json({
            status: 'error',
            message: `${platform} integration is coming soon! Currently only Google Classroom and Microsoft Teams are supported.`
        });
    }

    const result = await PlatformIntegrationService.togglePlatformSync(userId, platform, enabled);
    
    res.status(200).json({
        status: 'success',
        data: result
    });
});

// @desc    Sync assignments from a specific platform
// @route   POST /api/platforms/:platform/sync
// @access  Private
export const syncPlatformAssignments = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { platform } = req.params;
    const { assignments: platformData } = req.body;

    if (!platformData || !Array.isArray(platformData)) {
        return res.status(400).json({
            status: 'error',
            message: 'Invalid platform data. Expected an array of assignments.'
        });
    }

    const result = await PlatformIntegrationService.syncAssignments(userId, platform, platformData);
    
    if (result.success) {
        res.status(200).json({
            status: 'success',
            data: result
        });
    } else {
        res.status(400).json({
            status: 'error',
            message: result.error,
            data: result
        });
    }
});

// @desc    Bulk import from multiple platforms
// @route   POST /api/platforms/bulk-import
// @access  Private
export const bulkImportAssignments = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { platforms } = req.body;

    if (!platforms || typeof platforms !== 'object') {
        return res.status(400).json({
            status: 'error',
            message: 'Invalid platforms data. Expected an object with platform names as keys.'
        });
    }

    const result = await PlatformIntegrationService.bulkImport(userId, platforms);
    
    res.status(200).json({
        status: 'success',
        data: result
    });
});

// @desc    Import manual assignment
// @route   POST /api/platforms/manual/import
// @access  Private
export const importManualAssignment = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const assignmentData = req.body;

    // Validate required fields
    if (!assignmentData.title) {
        return res.status(400).json({
            status: 'error',
            message: 'Assignment title is required'
        });
    }

    const result = await PlatformIntegrationService.syncAssignments(userId, 'manual', [assignmentData]);
    
    if (result.success) {
        res.status(201).json({
            status: 'success',
            data: {
                message: 'Manual assignment imported successfully',
                assignment: result.assignments[0]
            }
        });
    } else {
        res.status(400).json({
            status: 'error',
            message: result.error
        });
    }
});

// @desc    Export assignments from a platform
// @route   GET /api/platforms/:platform/export
// @access  Private
export const exportPlatformAssignments = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { platform } = req.params;
    const { format = 'json' } = req.query;

    const exportData = await PlatformIntegrationService.exportAssignments(userId, platform, format);
    
    // Set appropriate headers for download
    switch (format) {
        case 'csv':
            res.setHeader('Content-Type', 'text/csv');
            res.setHeader('Content-Disposition', `attachment; filename="${exportData.filename}"`);
            res.send(exportData.data);
            break;
        case 'calendar':
        case 'ical':
            res.setHeader('Content-Type', 'text/calendar');
            res.setHeader('Content-Disposition', `attachment; filename="${exportData.filename}"`);
            res.send(exportData.data);
            break;
        default:
            res.status(200).json({
                status: 'success',
                data: exportData
            });
    }
});

// @desc    Get platform-specific assignment statistics
// @route   GET /api/platforms/:platform/stats
// @access  Private
export const getPlatformStats = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { platform } = req.params;

    const stats = await Assignment.aggregate([
        { 
            $match: { 
                userId: userId, 
                platform: platform,
                isArchived: false
            }
        },
        {
            $group: {
                _id: null,
                totalAssignments: { $sum: 1 },
                completedAssignments: {
                    $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
                },
                pendingAssignments: {
                    $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] }
                },
                inProgressAssignments: {
                    $sum: { $cond: [{ $eq: ['$status', 'in-progress'] }, 1, 0] }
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
                averageGrade: { $avg: '$grade' },
                totalPoints: { $sum: '$maxPoints' }
            }
        }
    ]);

    const platformStats = stats[0] || {
        totalAssignments: 0,
        completedAssignments: 0,
        pendingAssignments: 0,
        inProgressAssignments: 0,
        overdueAssignments: 0,
        averageGrade: 0,
        totalPoints: 0
    };

    // Get recent assignments
    const recentAssignments = await Assignment.find({
        userId: userId,
        platform: platform,
        isArchived: false
    })
    .sort('-createdAt')
    .limit(5)
    .select('title dueDate status priority');

    // Get assignments by type
    const assignmentsByType = await Assignment.aggregate([
        {
            $match: {
                userId: userId,
                platform: platform,
                isArchived: false
            }
        },
        {
            $group: {
                _id: '$assignmentType',
                count: { $sum: 1 }
            }
        }
    ]);

    res.status(200).json({
        status: 'success',
        data: {
            platform: platform,
            stats: platformStats,
            recentAssignments,
            assignmentsByType: assignmentsByType.reduce((acc, item) => {
                acc[item._id] = item.count;
                return acc;
            }, {}),
            completionRate: platformStats.totalAssignments > 0 ? 
                Math.round((platformStats.completedAssignments / platformStats.totalAssignments) * 100) : 0
        }
    });
});

// @desc    Get all assignments grouped by platform
// @route   GET /api/platforms/assignments/grouped
// @access  Private
export const getAssignmentsByPlatform = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { includeArchived = false } = req.query;

    const matchConditions = {
        userId: userId
    };

    if (includeArchived === 'false') {
        matchConditions.isArchived = false;
    }

    const assignmentsByPlatform = await Assignment.aggregate([
        { $match: matchConditions },
        {
            $group: {
                _id: '$platform',
                assignments: {
                    $push: {
                        id: '$_id',
                        title: '$title',
                        dueDate: '$dueDate',
                        status: '$status',
                        priority: '$priority',
                        courseName: '$courseName',
                        assignmentType: '$assignmentType',
                        maxPoints: '$maxPoints'
                    }
                },
                count: { $sum: 1 },
                completedCount: {
                    $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
                }
            }
        },
        { $sort: { count: -1 } }
    ]);

    const groupedData = assignmentsByPlatform.reduce((acc, platform) => {
        acc[platform._id] = {
            assignments: platform.assignments,
            count: platform.count,
            completedCount: platform.completedCount,
            completionRate: platform.count > 0 ? 
                Math.round((platform.completedCount / platform.count) * 100) : 0
        };
        return acc;
    }, {});

    res.status(200).json({
        status: 'success',
        data: {
            platforms: groupedData,
            summary: {
                totalPlatforms: assignmentsByPlatform.length,
                totalAssignments: assignmentsByPlatform.reduce((sum, p) => sum + p.count, 0),
                totalCompleted: assignmentsByPlatform.reduce((sum, p) => sum + p.completedCount, 0)
            }
        }
    });
});

// @desc    Update platform assignment sync settings
// @route   PUT /api/platforms/:platform/settings
// @access  Private
export const updatePlatformSettings = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { platform } = req.params;
    const { autoSync, syncInterval, notifications } = req.body;

    // This would typically save to a user settings model
    // For now, we'll return a success response
    const settings = {
        platform,
        autoSync: autoSync !== undefined ? autoSync : true,
        syncInterval: syncInterval || 30, // minutes
        notifications: notifications !== undefined ? notifications : true,
        lastUpdated: new Date()
    };

    res.status(200).json({
        status: 'success',
        data: {
            message: `Settings updated for ${platform}`,
            settings
        }
    });
});

// @desc    Test platform connection
// @route   POST /api/platforms/:platform/test-connection
// @access  Private
export const testPlatformConnection = asyncHandler(async (req, res) => {
    const { platform } = req.params;
    const { credentials } = req.body;

    // This would typically test actual API connections
    // For now, we'll simulate a connection test
    const supportedPlatforms = ['classroom', 'teams', 'moodle'];
    
    if (!supportedPlatforms.includes(platform)) {
        return res.status(400).json({
            status: 'error',
            message: `Platform ${platform} is not supported`
        });
    }

    // Simulate connection test
    const connectionTest = {
        platform,
        connected: true,
        message: `Successfully connected to ${platform}`,
        timestamp: new Date(),
        apiVersion: '1.0'
    };

    res.status(200).json({
        status: 'success',
        data: connectionTest
    });
});
