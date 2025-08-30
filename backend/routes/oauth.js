import express from 'express';
import { protect } from '../middleware/auth.js';
import { param } from 'express-validator';
import { validateRequest } from '../middleware/validation.js';
import {
    initiateOAuth,
    handleOAuthCallback,
    disconnectOAuth,
    getOAuthStatus,
    refreshOAuthTokens,
    testConnection,
    getPlatformAssignments,
    getPlatformCourses
} from '../controllers/oauth.js';

const router = express.Router();

// Validation rules
const platformValidation = [
    param('platform').isIn(['google', 'microsoft'])
        .withMessage('Platform must be google or microsoft')
];

// @route   GET /api/auth/oauth/status
// @desc    Get OAuth connection status for all platforms
// @access  Private
router.get('/oauth/status', protect, getOAuthStatus);

// @route   GET /api/auth/oauth/:platform
// @desc    Initiate OAuth flow for platform
// @access  Private
router.get('/oauth/:platform', 
    protect,
    platformValidation,
    validateRequest,
    initiateOAuth
);

// @route   GET /api/auth/oauth/:platform/callback
// @desc    Handle OAuth callback (public but validates session)
// @access  Public
router.get('/oauth/:platform/callback',
    platformValidation,
    validateRequest,
    handleOAuthCallback
);

// @route   DELETE /api/auth/oauth/:platform
// @desc    Disconnect platform OAuth
// @access  Private
router.delete('/oauth/:platform',
    protect,
    platformValidation,
    validateRequest,
    disconnectOAuth
);

// @route   POST /api/auth/oauth/:platform/refresh
// @desc    Refresh OAuth tokens for platform
// @access  Private
router.post('/oauth/:platform/refresh',
    protect,
    platformValidation,
    validateRequest,
    refreshOAuthTokens
);

// @route   GET /api/auth/oauth/:platform/test
// @desc    Test platform connection
// @access  Private
router.get('/oauth/:platform/test',
    protect,
    platformValidation,
    validateRequest,
    testConnection
);

// @route   GET /api/auth/oauth/:platform/assignments
// @desc    Get assignments from platform
// @access  Private
router.get('/oauth/:platform/assignments',
    protect,
    platformValidation,
    validateRequest,
    getPlatformAssignments
);

// @route   GET /api/auth/oauth/:platform/courses
// @desc    Get courses/classes from platform
// @access  Private
router.get('/oauth/:platform/courses',
    protect,
    platformValidation,
    validateRequest,
    getPlatformCourses
);

export default router;
