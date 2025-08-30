import User from '../models/User.js';

// Protect routes - require authentication (session-based)
export const protect = async (req, res, next) => {
    try {
        // Check if user is logged in via session
        if (!req.session.userId) {
            return res.status(401).json({
                status: 'error',
                message: 'Not authorized, please login'
            });
        }

        // Get user from session
        const user = await User.findById(req.session.userId).select('-password');

        if (!user) {
            // Clear invalid session
            req.session.destroy();
            return res.status(401).json({
                status: 'error',
                message: 'User not found'
            });
        }

        // Check if user is active
        if (!user.isActive) {
            req.session.destroy();
            return res.status(401).json({
                status: 'error',
                message: 'User account is deactivated'
            });
        }

        req.user = user;
        next();
    } catch (error) {
        console.error('Auth middleware error:', error);
        return res.status(401).json({
            status: 'error',
            message: 'Authentication failed'
        });
    }
};

// Authorize specific roles
export const authorize = (...roles) => {
    return (req, res, next) => {
        if (!roles.includes(req.user.userType)) {
            return res.status(403).json({
                status: 'error',
                message: `User type '${req.user.userType}' is not authorized to access this route`
            });
        }
        next();
    };
};

// Optional auth - user might or might not be logged in
export const optionalAuth = async (req, res, next) => {
    try {
        if (req.session.userId) {
            const user = await User.findById(req.session.userId).select('-password');
            req.user = user;
        } else {
            req.user = null;
        }
    } catch (error) {
        req.user = null;
    }
    next();
};
