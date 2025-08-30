import User from '../models/User.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import TeamsService from '../services/teamsService.js';
import ClassroomService from '../services/classroomService.js';

const teamsService = new TeamsService();
const classroomService = new ClassroomService();

// @desc    Get platform connection status
// @route   GET /api/platforms/status
// @access  Private
export const getPlatformStatus = asyncHandler(async (req, res) => {
    const user = await User.findById(req.user.id).select('platforms');

    const status = {
        teams: {
            connected: user.platforms.teams.isConnected || false,
            lastSync: user.platforms.lastSyncAt || null,
            email: user.platforms.teams.profileEmail || null,
            connectedAt: user.platforms.teams.connectedAt || null
        },
        classroom: {
            connected: user.platforms.classroom.isConnected || false,
            lastSync: user.platforms.lastSyncAt || null,
            email: user.platforms.classroom.profileEmail || null,
            connectedAt: user.platforms.classroom.connectedAt || null
        }
    };

    res.status(200).json({
        status: 'success',
        data: {
            platforms: status
        }
    });
});

// @desc    Connect Microsoft Teams
// @route   POST /api/platforms/teams/connect
// @access  Private
export const connectTeams = asyncHandler(async (req, res) => {
    try {
        const authUrl = await teamsService.getAuthUrl();
        res.status(200).json({
            status: 'success',
            message: 'Teams auth URL generated',
            data: { authUrl }
        });
    } catch (error) {
        console.error('Teams connect error:', error);
        res.status(500).json({
            status: 'error',
            message: 'Failed to generate Teams auth URL',
            error: error.message
        });
    }
});

// @desc    Teams OAuth callback
// @route   GET /api/platforms/teams/callback
// @access  Private
export const teamsCallback = asyncHandler(async (req, res) => {
    try {
        const { code, state } = req.query;
        const userId = req.user.id;

        if (!code) {
            return res.status(400).json({
                status: 'error',
                message: 'Authorization code is required'
            });
        }

        // Exchange code for tokens using TeamsService
        const tokenData = await teamsService.exchangeCodeForTokens(code);
        
        // Get user profile from Teams
        const userProfile = await teamsService.getUserProfile(tokenData.access_token);
        
        // Update user with Teams connection
        await User.findByIdAndUpdate(userId, {
            'platforms.teams': {
                isConnected: true,
                accessToken: tokenData.access_token,
                refreshToken: tokenData.refresh_token,
                connectedAt: new Date(),
                expiresAt: new Date(Date.now() + tokenData.expires_in * 1000),
                profileId: userProfile.id,
                profileEmail: userProfile.mail || userProfile.userPrincipalName
            }
        });

        // Initial sync of assignments
        try {
            await teamsService.syncAssignments(userId);
        } catch (syncError) {
            console.warn('Initial Teams sync failed:', syncError.message);
        }

        res.status(200).json({
            status: 'success',
            message: 'Teams connected successfully',
            data: {
                platform: 'teams',
                connectedAt: new Date(),
                profile: {
                    name: userProfile.displayName,
                    email: userProfile.mail || userProfile.userPrincipalName
                }
            }
        });

    } catch (error) {
        console.error('Teams callback error:', error);
        res.status(500).json({
            status: 'error',
            message: 'Failed to connect Teams',
            error: error.message
        });
    }
});

// @desc    Connect Google Classroom
// @route   POST /api/platforms/classroom/connect
// @access  Private
export const connectClassroom = asyncHandler(async (req, res) => {
    try {
        const authUrl = await classroomService.getAuthUrl();
        res.status(200).json({
            status: 'success',
            message: 'Classroom auth URL generated',
            data: { authUrl }
        });
    } catch (error) {
        console.error('Classroom connect error:', error);
        res.status(500).json({
            status: 'error',
            message: 'Failed to generate Classroom auth URL',
            error: error.message
        });
    }
});

// @desc    Classroom OAuth callback
// @route   GET /api/platforms/classroom/callback
// @access  Private
export const classroomCallback = asyncHandler(async (req, res) => {
    try {
        const { code, state } = req.query;
        const userId = req.user.id;

        if (!code) {
            return res.status(400).json({
                status: 'error',
                message: 'Authorization code is required'
            });
        }

        // Exchange code for tokens using ClassroomService
        const tokenData = await classroomService.exchangeCodeForTokens(code);
        
        // Get user profile from Classroom
        const userProfile = await classroomService.getUserProfile(tokenData.access_token);
        
        // Update user with Classroom connection
        await User.findByIdAndUpdate(userId, {
            'platforms.classroom': {
                isConnected: true,
                accessToken: tokenData.access_token,
                refreshToken: tokenData.refresh_token,
                connectedAt: new Date(),
                expiresAt: new Date(Date.now() + tokenData.expires_in * 1000),
                profileId: userProfile.id,
                profileEmail: userProfile.emailAddress
            }
        });

        // Initial sync of assignments
        try {
            await classroomService.syncAssignments(userId);
        } catch (syncError) {
            console.warn('Initial Classroom sync failed:', syncError.message);
        }

        res.status(200).json({
            status: 'success',
            message: 'Classroom connected successfully',
            data: {
                platform: 'classroom',
                connectedAt: new Date(),
                profile: {
                    name: userProfile.name?.fullName || userProfile.emailAddress,
                    email: userProfile.emailAddress
                }
            }
        });

    } catch (error) {
        console.error('Classroom callback error:', error);
        res.status(500).json({
            status: 'error',
            message: 'Failed to connect Classroom',
            error: error.message
        });
    }
});

// @desc    Disconnect platform
// @route   POST /api/platforms/:platform/disconnect
// @access  Private
export const disconnectPlatform = asyncHandler(async (req, res) => {
    const { platform } = req.params;
    
    if (!['teams', 'classroom'].includes(platform)) {
        return res.status(400).json({
            status: 'error',
            message: 'Invalid platform'
        });
    }

    const user = await User.findById(req.user.id);
    
    // Reset platform connection
    user.platforms[platform] = {
        isConnected: false,
        accessToken: null,
        refreshToken: null,
        connectedAt: null,
        expiresAt: null,
        profileId: null,
        profileEmail: null
    };

    await user.save();

    res.status(200).json({
        status: 'success',
        message: `${platform} disconnected successfully`
    });
});

// @desc    Sync platform assignments
// @route   POST /api/platforms/:platform/sync
// @access  Private
export const syncPlatform = asyncHandler(async (req, res) => {
    const { platform } = req.params;
    
    if (!['teams', 'classroom'].includes(platform)) {
        return res.status(400).json({
            status: 'error',
            message: 'Invalid platform'
        });
    }

    const user = await User.findById(req.user.id);
    
    if (!user.platforms[platform].isConnected) {
        return res.status(400).json({
            status: 'error',
            message: `${platform} is not connected`
        });
    }

    try {
        let syncResult;

        if (platform === 'teams') {
            syncResult = await teamsService.syncAssignments(req.user.id);
        } else if (platform === 'classroom') {
            syncResult = await classroomService.syncAssignments(req.user.id);
        }

        // Update last sync time
        await User.findByIdAndUpdate(req.user.id, {
            'platforms.lastSyncAt': new Date()
        });

        res.status(200).json({
            status: 'success',
            message: `${platform} sync completed`,
            data: {
                lastSync: new Date(),
                assignmentsSynced: syncResult.newAssignments || 0,
                totalProcessed: syncResult.totalProcessed || 0
            }
        });

    } catch (error) {
        console.error(`${platform} sync error:`, error);
        res.status(500).json({
            status: 'error',
            message: `Failed to sync ${platform}`,
            error: error.message
        });
    }
});
