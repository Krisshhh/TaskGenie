import Assignment from '../models/Assignment.js';
import User from '../models/User.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import googleClassroomService from '../services/googleClassroomService.js';
import microsoftTeamsService from '../services/microsoftTeamsService.js';

// @desc    Get all assignments for user
// @route   GET /api/assignments
// @access  Private
export const getAssignments = asyncHandler(async (req, res) => {
    const {
        status,
        platform,
        subject,
        priority,
        page = 1,
        limit = 20,
        sort = '-dueDate',
        search
    } = req.query;

    // Build query
    const query = { userId: req.user.id, isArchived: false };

    // Add filters
    if (status) query.status = status;
    if (platform) query.platform = platform;
    if (subject) query['course.subject'] = new RegExp(subject, 'i');
    if (priority) query.priority = { $gte: parseInt(priority) };
    if (search) {
        query.$or = [
            { title: new RegExp(search, 'i') },
            { description: new RegExp(search, 'i') },
            { 'course.name': new RegExp(search, 'i') }
        ];
    }

    // Execute query with pagination
    const assignments = await Assignment.find(query)
        .sort(sort)
        .limit(limit * 1)
        .skip((page - 1) * limit)
        .populate('userId', 'name email');

    // Get total count for pagination
    const total = await Assignment.countDocuments(query);

    res.status(200).json({
        status: 'success',
        data: {
            assignments,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total,
                pages: Math.ceil(total / limit)
            }
        }
    });
});

// @desc    Get single assignment
// @route   GET /api/assignments/:id
// @access  Private
export const getAssignment = asyncHandler(async (req, res) => {
    const assignment = await Assignment.findOne({
        _id: req.params.id,
        userId: req.user.id
    });

    if (!assignment) {
        return res.status(404).json({
            status: 'error',
            message: 'Assignment not found'
        });
    }

    res.status(200).json({
        status: 'success',
        data: {
            assignment
        }
    });
});

// @desc    Create new assignment
// @route   POST /api/assignments
// @access  Private
export const createAssignment = asyncHandler(async (req, res) => {
    // Add user ID to request body
    req.body.userId = req.user.id;

    // Set default values
    if (!req.body.platform) req.body.platform = 'manual';
    if (!req.body.assignedDate) req.body.assignedDate = new Date();

    const assignment = await Assignment.create(req.body);

    // Update user stats
    await User.findByIdAndUpdate(req.user.id, {
        $inc: { 'stats.totalAssignments': 1 }
    });

    res.status(201).json({
        status: 'success',
        message: 'Assignment created successfully',
        data: {
            assignment
        }
    });
});

// @desc    Update assignment
// @route   PUT /api/assignments/:id
// @access  Private
export const updateAssignment = asyncHandler(async (req, res) => {
    let assignment = await Assignment.findOne({
        _id: req.params.id,
        userId: req.user.id
    });

    if (!assignment) {
        return res.status(404).json({
            status: 'error',
            message: 'Assignment not found'
        });
    }

    assignment = await Assignment.findByIdAndUpdate(
        req.params.id,
        req.body,
        {
            new: true,
            runValidators: true
        }
    );

    res.status(200).json({
        status: 'success',
        message: 'Assignment updated successfully',
        data: {
            assignment
        }
    });
});

// @desc    Delete assignment
// @route   DELETE /api/assignments/:id
// @access  Private
export const deleteAssignment = asyncHandler(async (req, res) => {
    const assignment = await Assignment.findOne({
        _id: req.params.id,
        userId: req.user.id
    });

    if (!assignment) {
        return res.status(404).json({
            status: 'error',
            message: 'Assignment not found'
        });
    }

    await Assignment.findByIdAndDelete(req.params.id);

    // Update user stats
    await User.findByIdAndUpdate(req.user.id, {
        $inc: { 'stats.totalAssignments': -1 }
    });

    res.status(200).json({
        status: 'success',
        message: 'Assignment deleted successfully'
    });
});

// @desc    Mark assignment as complete
// @route   PUT /api/assignments/:id/complete
// @access  Private
export const markComplete = asyncHandler(async (req, res) => {
    const assignment = await Assignment.findOne({
        _id: req.params.id,
        userId: req.user.id
    });

    if (!assignment) {
        return res.status(404).json({
            status: 'error',
            message: 'Assignment not found'
        });
    }

    const wasCompleted = assignment.status === 'completed';

    assignment.status = 'completed';
    assignment.completedDate = new Date();
    
    if (req.body.actualHours) {
        assignment.actualHours = req.body.actualHours;
    }

    await assignment.save();

    // Update user stats if not already completed
    if (!wasCompleted) {
        await User.findByIdAndUpdate(req.user.id, {
            $inc: { 'stats.completedAssignments': 1 }
        });
    }

    res.status(200).json({
        status: 'success',
        message: 'Assignment marked as complete',
        data: {
            assignment
        }
    });
});

// @desc    Get assignments due soon
// @route   GET /api/assignments/due-soon
// @access  Private
export const getDueSoon = asyncHandler(async (req, res) => {
    const { days = 7 } = req.query;

    const assignments = await Assignment.getDueSoon(req.user.id, parseInt(days));

    res.status(200).json({
        status: 'success',
        data: {
            assignments,
            count: assignments.length
        }
    });
});

// @desc    Get overdue assignments
// @route   GET /api/assignments/overdue
// @access  Private
export const getOverdue = asyncHandler(async (req, res) => {
    const assignments = await Assignment.getOverdue(req.user.id);

    res.status(200).json({
        status: 'success',
        data: {
            assignments,
            count: assignments.length
        }
    });
});

// @desc    Get assignment statistics
// @route   GET /api/assignments/stats
// @access  Private
export const getAssignmentStats = asyncHandler(async (req, res) => {
    const userId = req.user.id;

    // Get basic counts
    const [
        totalAssignments,
        completedAssignments,
        pendingAssignments,
        overdueAssignments,
        dueSoonAssignments
    ] = await Promise.all([
        Assignment.countDocuments({ userId, isArchived: false }),
        Assignment.countDocuments({ userId, status: 'completed', isArchived: false }),
        Assignment.countDocuments({ userId, status: 'pending', isArchived: false }),
        Assignment.countDocuments({ 
            userId, 
            dueDate: { $lt: new Date() }, 
            status: { $nin: ['completed', 'submitted'] },
            isArchived: false 
        }),
        Assignment.countDocuments({ 
            userId, 
            dueDate: { 
                $gte: new Date(), 
                $lte: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) 
            },
            status: { $nin: ['completed', 'submitted'] },
            isArchived: false 
        })
    ]);

    // Calculate completion rate
    const completionRate = totalAssignments > 0 
        ? Math.round((completedAssignments / totalAssignments) * 100) 
        : 0;

    // Get platform breakdown
    const platformStats = await Assignment.aggregate([
        { $match: { userId: req.user._id, isArchived: false } },
        { $group: { _id: '$platform', count: { $sum: 1 } } }
    ]);

    // Get subject breakdown
    const subjectStats = await Assignment.aggregate([
        { $match: { userId: req.user._id, isArchived: false } },
        { $group: { _id: '$course.subject', count: { $sum: 1 } } }
    ]);

    res.status(200).json({
        status: 'success',
        data: {
            totalAssignments,
            completedAssignments,
            pendingAssignments,
            overdueAssignments,
            dueSoonAssignments,
            completionRate,
            platformStats,
            subjectStats
        }
    });
});

// @desc    Sync assignments from connected platforms
// @route   POST /api/assignments/sync
// @access  Private
export const syncAssignments = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { platforms } = req.body; // Optional: specify which platforms to sync

    try {
        const user = await User.findById(userId).select('+platformTokens');
        const syncResults = {
            google: { synced: false, count: 0, error: null },
            microsoft: { synced: false, count: 0, error: null }
        };

        // Sync Google Classroom if connected and requested
        if ((!platforms || platforms.includes('google')) && 
            user.platformTokens?.google?.access_token) {
            try {
                const googleAssignments = await googleClassroomService.getAllAssignments(userId);
                const transformedGoogle = googleAssignments.map(assignment => 
                    googleClassroomService.transformAssignment(assignment)
                );

                // Save/update assignments in database
                for (const assignment of transformedGoogle) {
                    await Assignment.findOneAndUpdate(
                        { 
                            userId, 
                            sourceId: assignment.sourceId, 
                            platform: assignment.platform 
                        },
                        { 
                            title: assignment.title,
                            description: assignment.description,
                            dueDate: assignment.dueDate,
                            dueTime: assignment.dueTime,
                            platform: assignment.platform,
                            course: {
                                id: assignment.courseId,
                                name: assignment.courseName,
                                instructor: assignment.instructorName
                            },
                            assignmentType: assignment.assignmentType,
                            maxPoints: assignment.maxPoints,
                            webUrl: assignment.webUrl,
                            sourceId: assignment.sourceId,
                            lastSynced: new Date(),
                            userId
                        },
                        { upsert: true, new: true }
                    );
                }

                syncResults.google = {
                    synced: true,
                    count: transformedGoogle.length,
                    error: null
                };
            } catch (error) {
                console.error('Google sync error:', error);
                syncResults.google.error = error.message;
            }
        }

        // Sync Microsoft Teams if connected and requested
        if ((!platforms || platforms.includes('microsoft')) && 
            user.platformTokens?.microsoft?.access_token) {
            try {
                const teamsAssignments = await microsoftTeamsService.getAllAssignments(userId);
                const transformedTeams = teamsAssignments.map(assignment => 
                    microsoftTeamsService.transformAssignment(assignment)
                );

                // Save/update assignments in database
                for (const assignment of transformedTeams) {
                    await Assignment.findOneAndUpdate(
                        { 
                            userId, 
                            sourceId: assignment.sourceId, 
                            platform: assignment.platform 
                        },
                        { 
                            title: assignment.title,
                            description: assignment.description,
                            dueDate: assignment.dueDate,
                            dueTime: assignment.dueTime,
                            platform: assignment.platform,
                            course: {
                                id: assignment.courseId,
                                name: assignment.courseName,
                                instructor: assignment.instructorName
                            },
                            assignmentType: assignment.assignmentType,
                            maxPoints: assignment.maxPoints,
                            webUrl: assignment.webUrl,
                            sourceId: assignment.sourceId,
                            lastSynced: new Date(),
                            userId
                        },
                        { upsert: true, new: true }
                    );
                }

                syncResults.microsoft = {
                    synced: true,
                    count: transformedTeams.length,
                    error: null
                };
            } catch (error) {
                console.error('Microsoft sync error:', error);
                syncResults.microsoft.error = error.message;
            }
        }

        // Update user's last sync time
        await User.findByIdAndUpdate(userId, {
            lastAssignmentSync: new Date()
        });

        const totalSynced = syncResults.google.count + syncResults.microsoft.count;
        const hasErrors = syncResults.google.error || syncResults.microsoft.error;

        res.status(200).json({
            status: hasErrors ? 'partial' : 'success',
            message: hasErrors ? 'Sync completed with some errors' : 'Sync completed successfully',
            data: {
                totalSynced,
                results: syncResults
            }
        });

    } catch (error) {
        res.status(500).json({
            status: 'error',
            message: 'Sync failed',
            error: error.message
        });
    }
});
