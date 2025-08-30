import express from 'express';
import { protect } from '../middleware/auth.js';
import { body, param, query } from 'express-validator';
import { validateRequest } from '../middleware/validation.js';
import {
    getSyncStatus,
    togglePlatformSync,
    syncPlatformAssignments,
    bulkImportAssignments,
    importManualAssignment,
    exportPlatformAssignments,
    getPlatformStats,
    getAssignmentsByPlatform,
    updatePlatformSettings,
    testPlatformConnection
} from '../controllers/platformIntegration.js';

const router = express.Router();

// All platform routes require authentication
router.use(protect);

// Validation rules
const platformValidation = [
    param('platform').isIn(['classroom', 'teams', 'moodle', 'canvas', 'blackboard', 'manual'])
        .withMessage('Platform must be one of: classroom, teams, moodle, canvas, blackboard, manual')
];

const supportedPlatformValidation = [
    param('platform').isIn(['classroom', 'teams', 'manual'])
        .withMessage('Platform must be one of: classroom, teams, manual (other platforms coming soon)')
];

const toggleSyncValidation = [
    ...supportedPlatformValidation,
    body('enabled').isBoolean()
        .withMessage('Enabled field must be a boolean')
];

const syncAssignmentsValidation = [
    ...supportedPlatformValidation,
    body('assignments').isArray()
        .withMessage('Assignments must be an array'),
    body('assignments').notEmpty()
        .withMessage('At least one assignment is required')
];

const manualAssignmentValidation = [
    body('title').notEmpty().trim()
        .withMessage('Assignment title is required'),
    body('dueDate').optional().isISO8601()
        .withMessage('Due date must be a valid date'),
    body('priority').optional().isIn(['low', 'medium', 'high'])
        .withMessage('Priority must be low, medium, or high'),
    body('assignmentType').optional().isIn(['assignment', 'quiz', 'exam', 'project', 'other'])
        .withMessage('Invalid assignment type')
];

const exportValidation = [
    ...platformValidation,
    query('format').optional().isIn(['json', 'csv', 'calendar', 'ical'])
        .withMessage('Format must be json, csv, calendar, or ical')
];

// @route   GET /api/platforms/sync-status
// @desc    Get sync status for all platforms
// @access  Private
router.get('/sync-status', getSyncStatus);

// @route   PUT /api/platforms/:platform/toggle
// @desc    Enable/disable sync for a platform
// @access  Private
router.put('/:platform/toggle', 
    toggleSyncValidation,
    validateRequest,
    togglePlatformSync
);

// @route   POST /api/platforms/:platform/sync
// @desc    Sync assignments from a specific platform
// @access  Private
router.post('/:platform/sync',
    syncAssignmentsValidation,
    validateRequest,
    syncPlatformAssignments
);

// @route   POST /api/platforms/bulk-import
// @desc    Import assignments from multiple platforms
// @access  Private
router.post('/bulk-import',
    body('platforms').isObject()
        .withMessage('Platforms data must be an object'),
    validateRequest,
    bulkImportAssignments
);

// @route   POST /api/platforms/manual/import
// @desc    Import a manual assignment
// @access  Private
router.post('/manual/import',
    manualAssignmentValidation,
    validateRequest,
    importManualAssignment
);

// @route   GET /api/platforms/:platform/export
// @desc    Export assignments from a platform
// @access  Private
router.get('/:platform/export',
    exportValidation,
    validateRequest,
    exportPlatformAssignments
);

// @route   GET /api/platforms/:platform/stats
// @desc    Get platform-specific statistics
// @access  Private
router.get('/:platform/stats',
    platformValidation,
    validateRequest,
    getPlatformStats
);

// @route   GET /api/platforms/assignments/grouped
// @desc    Get all assignments grouped by platform
// @access  Private
router.get('/assignments/grouped',
    query('includeArchived').optional().isBoolean()
        .withMessage('includeArchived must be a boolean'),
    validateRequest,
    getAssignmentsByPlatform
);

// @route   PUT /api/platforms/:platform/settings
// @desc    Update platform sync settings
// @access  Private
router.put('/:platform/settings',
    platformValidation,
    body('autoSync').optional().isBoolean()
        .withMessage('autoSync must be a boolean'),
    body('syncInterval').optional().isInt({ min: 5, max: 1440 })
        .withMessage('syncInterval must be between 5 and 1440 minutes'),
    body('notifications').optional().isBoolean()
        .withMessage('notifications must be a boolean'),
    validateRequest,
    updatePlatformSettings
);

// @route   POST /api/platforms/:platform/test-connection
// @desc    Test connection to a platform
// @access  Private
router.post('/:platform/test-connection',
    platformValidation,
    validateRequest,
    testPlatformConnection
);

export default router;
