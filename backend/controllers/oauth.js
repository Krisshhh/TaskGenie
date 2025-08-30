import { asyncHandler } from '../middleware/errorHandler.js';
import User from '../models/User.js';
import googleClassroomService from '../services/googleClassroomService.js';
import microsoftTeamsService from '../services/microsoftTeamsService.js';

// OAuth configuration
const OAUTH_CONFIG = {
    google: {
        authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
        tokenUrl: 'https://oauth2.googleapis.com/token',
        scopes: [
            'https://www.googleapis.com/auth/classroom.courses.readonly',
            'https://www.googleapis.com/auth/classroom.coursework.students.readonly',
            'https://www.googleapis.com/auth/userinfo.profile',
            'https://www.googleapis.com/auth/userinfo.email'
        ]
    },
    microsoft: {
        authUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
        tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
        scopes: [
            'https://graph.microsoft.com/EduAssignments.Read',
            'https://graph.microsoft.com/User.Read',
            'https://graph.microsoft.com/Group.Read.All'
        ]
    }
};

// @desc    Initiate OAuth flow for platform
// @route   GET /api/auth/oauth/:platform
// @access  Private
export const initiateOAuth = asyncHandler(async (req, res) => {
    const { platform } = req.params;
    const userId = req.user.id;

    if (!['google', 'microsoft'].includes(platform)) {
        return res.status(400).json({
            status: 'error',
            message: 'Unsupported OAuth platform'
        });
    }

    // Store user ID in session for callback
    req.session.oauthUserId = userId;
    req.session.oauthPlatform = platform;

    const config = OAUTH_CONFIG[platform];
    const params = new URLSearchParams({
        client_id: platform === 'google' ? process.env.GOOGLE_CLIENT_ID : process.env.TEAMS_CLIENT_ID,
        redirect_uri: platform === 'google' ? process.env.GOOGLE_REDIRECT_URI : process.env.TEAMS_REDIRECT_URI,
        response_type: 'code',
        scope: config.scopes.join(' '),
        state: `${platform}_${userId}_${Date.now()}`, // CSRF protection
        access_type: 'offline', // For refresh tokens (Google)
        prompt: 'consent' // Force consent screen
    });

    const authUrl = `${config.authUrl}?${params.toString()}`;

    res.status(200).json({
        status: 'success',
        data: {
            authUrl,
            platform,
            message: `Redirecting to ${platform} for authentication...`
        }
    });
});

// @desc    Handle OAuth callback
// @route   GET /api/auth/oauth/:platform/callback
// @access  Public (but validates session)
export const handleOAuthCallback = asyncHandler(async (req, res) => {
    const { platform } = req.params;
    const { code, state, error } = req.query;

    // Check for OAuth errors
    if (error) {
        return res.redirect(`${process.env.FRONTEND_URL}/connections.html?error=${encodeURIComponent(error)}`);
    }

    if (!code) {
        return res.redirect(`${process.env.FRONTEND_URL}/connections.html?error=no_code`);
    }

    // Validate state and session
    const userId = req.session.oauthUserId;
    const sessionPlatform = req.session.oauthPlatform;

    if (!userId || sessionPlatform !== platform) {
        return res.redirect(`${process.env.FRONTEND_URL}/connections.html?error=invalid_session`);
    }

    try {
        // Exchange code for tokens
        const tokens = await exchangeCodeForTokens(platform, code);
        
        // Get user info from platform
        const platformUserInfo = await getPlatformUserInfo(platform, tokens.access_token);
        
        // Store tokens in database
        await storePlatformTokens(userId, platform, tokens, platformUserInfo);

        // Clear OAuth session data
        delete req.session.oauthUserId;
        delete req.session.oauthPlatform;

        // Redirect to connections page with success
        res.redirect(`${process.env.FRONTEND_URL}/connections.html?connected=${platform}`);

    } catch (error) {
        console.error(`OAuth callback error for ${platform}:`, error);
        res.redirect(`${process.env.FRONTEND_URL}/connections.html?error=auth_failed`);
    }
});

// @desc    Disconnect platform OAuth
// @route   DELETE /api/auth/oauth/:platform
// @access  Private
export const disconnectOAuth = asyncHandler(async (req, res) => {
    const { platform } = req.params;
    const userId = req.user.id;

    if (!['google', 'microsoft'].includes(platform)) {
        return res.status(400).json({
            status: 'error',
            message: 'Unsupported OAuth platform'
        });
    }

    try {
        // Remove platform tokens from user
        await User.findByIdAndUpdate(userId, {
            $unset: {
                [`platformTokens.${platform}`]: 1
            }
        });

        res.status(200).json({
            status: 'success',
            message: `${platform} account disconnected successfully`
        });

    } catch (error) {
        console.error(`Disconnect error for ${platform}:`, error);
        res.status(500).json({
            status: 'error',
            message: 'Failed to disconnect platform'
        });
    }
});

// @desc    Get platform connection status
// @route   GET /api/auth/oauth/status
// @access  Private
export const getOAuthStatus = asyncHandler(async (req, res) => {
    try {
        const user = await User.findById(req.user.id).select('+platformTokens');
        
        const status = {
            google: {
                connected: false,
                email: null,
                lastConnected: null,
                error: null
            },
            microsoft: {
                connected: false,
                email: null,
                lastConnected: null,
                error: null
            }
        };

        // Check Google connection - verify token is valid
        if (user.platformTokens?.google?.access_token) {
            try {
                // Test if the token is still valid
                const testResult = await googleClassroomService.testConnection(req.user.id);
                if (testResult.success) {
                    status.google.connected = true;
                    status.google.email = user.platformTokens.google.userInfo?.email || 'Connected';
                    status.google.lastConnected = user.platformTokens.google.connected_at || user.platformTokens.google.created_at;
                } else {
                    status.google.error = 'Token expired or invalid';
                }
            } catch (error) {
                status.google.error = error.message;
            }
        }

        // Check Microsoft connection - verify token is valid
        if (user.platformTokens?.microsoft?.access_token) {
            try {
                // Test if the token is still valid
                const testResult = await microsoftTeamsService.testConnection(req.user.id);
                if (testResult.success) {
                    status.microsoft.connected = true;
                    status.microsoft.email = user.platformTokens.microsoft.userInfo?.email || 'Connected';
                    status.microsoft.lastConnected = user.platformTokens.microsoft.connected_at || user.platformTokens.microsoft.created_at;
                } else {
                    status.microsoft.error = 'Token expired or invalid';
                }
            } catch (error) {
                status.microsoft.error = error.message;
            }
        }

        res.json({
            status: 'success',
            data: {
                platforms: status
            }
        });
    } catch (error) {
        res.status(500).json({
            status: 'error',
            message: 'Failed to get OAuth status',
            error: error.message
        });
    }
});

// Helper function to exchange authorization code for tokens
async function exchangeCodeForTokens(platform, code) {
    const config = OAUTH_CONFIG[platform];
    const clientId = platform === 'google' ? process.env.GOOGLE_CLIENT_ID : process.env.TEAMS_CLIENT_ID;
    const clientSecret = platform === 'google' ? process.env.GOOGLE_CLIENT_SECRET : process.env.TEAMS_CLIENT_SECRET;
    const redirectUri = platform === 'google' ? process.env.GOOGLE_REDIRECT_URI : process.env.TEAMS_REDIRECT_URI;

    const tokenParams = new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code: code,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri
    });

    const response = await fetch(config.tokenUrl, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Accept': 'application/json'
        },
        body: tokenParams.toString()
    });

    if (!response.ok) {
        const errorData = await response.text();
        throw new Error(`Token exchange failed: ${response.status} ${errorData}`);
    }

    const tokens = await response.json();
    
    if (tokens.error) {
        throw new Error(`Token exchange error: ${tokens.error_description || tokens.error}`);
    }

    return tokens;
}

// Helper function to get user info from platform
async function getPlatformUserInfo(platform, accessToken) {
    let userInfoUrl;
    
    if (platform === 'google') {
        userInfoUrl = 'https://www.googleapis.com/oauth2/v2/userinfo';
    } else if (platform === 'microsoft') {
        userInfoUrl = 'https://graph.microsoft.com/v1.0/me';
    }

    const response = await fetch(userInfoUrl, {
        headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Accept': 'application/json'
        }
    });

    if (!response.ok) {
        throw new Error(`Failed to get user info: ${response.status}`);
    }

    return await response.json();
}

// Helper function to store platform tokens
async function storePlatformTokens(userId, platform, tokens, userInfo) {
    const tokenData = {
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token,
        expires_at: new Date(Date.now() + (tokens.expires_in * 1000)),
        token_type: tokens.token_type || 'Bearer',
        scope: tokens.scope,
        userInfo: {
            id: userInfo.id,
            email: userInfo.email,
            name: userInfo.name || userInfo.displayName,
            picture: userInfo.picture || userInfo.photo?.url
        },
        connectedAt: new Date()
    };

    await User.findByIdAndUpdate(userId, {
        $set: {
            [`platformTokens.${platform}`]: tokenData
        }
    });
}

// @desc    Refresh platform tokens
// @route   POST /api/auth/oauth/:platform/refresh
// @access  Private
export const refreshOAuthTokens = asyncHandler(async (req, res) => {
    const { platform } = req.params;
    const userId = req.user.id;

    if (!['google', 'microsoft'].includes(platform)) {
        return res.status(400).json({
            status: 'error',
            message: 'Unsupported OAuth platform'
        });
    }

    try {
        const user = await User.findById(userId).select('platformTokens');
        const platformTokens = user.platformTokens?.[platform];

        if (!platformTokens || !platformTokens.refresh_token) {
            return res.status(400).json({
                status: 'error',
                message: 'No refresh token available. Please reconnect the platform.'
            });
        }

        // Refresh the tokens
        const newTokens = await refreshTokens(platform, platformTokens.refresh_token);
        
        // Update stored tokens
        await User.findByIdAndUpdate(userId, {
            $set: {
                [`platformTokens.${platform}.access_token`]: newTokens.access_token,
                [`platformTokens.${platform}.expires_at`]: new Date(Date.now() + (newTokens.expires_in * 1000)),
                [`platformTokens.${platform}.refreshed_at`]: new Date()
            }
        });

        res.status(200).json({
            status: 'success',
            message: 'Tokens refreshed successfully'
        });

    } catch (error) {
        console.error(`Token refresh error for ${platform}:`, error);
        res.status(500).json({
            status: 'error',
            message: 'Failed to refresh tokens'
        });
    }
});

// Helper function to refresh tokens
async function refreshTokens(platform, refreshToken) {
    const config = OAUTH_CONFIG[platform];
    const clientId = platform === 'google' ? process.env.GOOGLE_CLIENT_ID : process.env.TEAMS_CLIENT_ID;
    const clientSecret = platform === 'google' ? process.env.GOOGLE_CLIENT_SECRET : process.env.TEAMS_CLIENT_SECRET;

    const refreshParams = new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token'
    });

    const response = await fetch(config.tokenUrl, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Accept': 'application/json'
        },
        body: refreshParams.toString()
    });

    if (!response.ok) {
        const errorData = await response.text();
        throw new Error(`Token refresh failed: ${response.status} ${errorData}`);
    }

    const tokens = await response.json();
    
    if (tokens.error) {
        throw new Error(`Token refresh error: ${tokens.error_description || tokens.error}`);
    }

    return tokens;
}

// Test platform connection
export const testConnection = asyncHandler(async (req, res) => {
    const { platform } = req.params;
    const userId = req.user.id;

    if (!['google', 'microsoft'].includes(platform)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid platform'
        });
    }

    try {
        let result;
        
        if (platform === 'google') {
            result = await googleClassroomService.testConnection(userId);
        } else if (platform === 'microsoft') {
            result = await microsoftTeamsService.testConnection(userId);
        }

        res.json(result);
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// Get platform assignments
export const getPlatformAssignments = asyncHandler(async (req, res) => {
    const { platform } = req.params;
    const userId = req.user.id;

    if (!['google', 'microsoft'].includes(platform)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid platform'
        });
    }

    try {
        let assignments;
        
        if (platform === 'google') {
            assignments = await googleClassroomService.getAllAssignments(userId);
        } else if (platform === 'microsoft') {
            assignments = await microsoftTeamsService.getAllAssignments(userId);
        }

        // Transform assignments to universal format
        const transformedAssignments = assignments.map(assignment => {
            if (platform === 'google') {
                return googleClassroomService.transformAssignment(assignment);
            } else {
                return microsoftTeamsService.transformAssignment(assignment);
            }
        });

        res.json({
            success: true,
            assignments: transformedAssignments,
            count: transformedAssignments.length
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// Get platform courses/classes
export const getPlatformCourses = asyncHandler(async (req, res) => {
    const { platform } = req.params;
    const userId = req.user.id;

    if (!['google', 'microsoft'].includes(platform)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid platform'
        });
    }

    try {
        let courses;
        
        if (platform === 'google') {
            courses = await googleClassroomService.getCourses(userId);
        } else if (platform === 'microsoft') {
            courses = await microsoftTeamsService.getClasses(userId);
        }

        res.json({
            success: true,
            courses: courses,
            count: courses.length
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});
