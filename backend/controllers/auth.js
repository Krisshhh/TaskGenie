import User from '../models/User.js';
import { asyncHandler } from '../middleware/errorHandler.js';

// @desc    Register user
// @route   POST /api/auth/register
// @access  Public
export const register = asyncHandler(async (req, res) => {
    const { name, email, password, userType } = req.body;

    // Validate required fields
    if (!name) {
        return res.status(400).json({
            status: 'error',
            message: 'Name is required'
        });
    }

    if (!email) {
        return res.status(400).json({
            status: 'error',
            message: 'Email is required'
        });
    }

    if (!password) {
        return res.status(400).json({
            status: 'error',
            message: 'Password is required'
        });
    }

    if (password.length < 6) {
        return res.status(400).json({
            status: 'error',
            message: 'Password must be at least 6 characters long'
        });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
        return res.status(400).json({
            status: 'error',
            message: 'User already exists with this email'
        });
    }

    try {
        // Create user
        const user = await User.create({
            name,
            email,
            password,
            userType: userType || 'student'
        });

        // Create session
        req.session.userId = user._id;

        // Remove password from response
        user.password = undefined;

        res.status(201).json({
            status: 'success',
            message: 'User registered successfully',
            data: {
                user
            }
        });
    } catch (error) {        
        // Handle mongoose validation errors
        if (error.name === 'ValidationError') {
            const errors = Object.values(error.errors).map(err => err.message);
            return res.status(400).json({
                status: 'error',
                message: 'Validation failed: ' + errors.join(', ')
            });
        }

        // Handle duplicate key error
        if (error.code === 11000) {
            return res.status(400).json({
                status: 'error',
                message: 'User already exists with this email'
            });
        }

        // Generic error
        return res.status(500).json({
            status: 'error',
            message: 'Server error during registration'
        });
    }
});

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
export const login = asyncHandler(async (req, res) => {
    const { email, password, remember } = req.body;

    // Check for user (include password for comparison)
    const user = await User.findOne({ email }).select('+password');
    
    if (!user) {
        return res.status(401).json({
            status: 'error',
            message: 'Invalid credentials'
        });
    }

    // Check if password matches
    const isMatch = await user.matchPassword(password);
    
    if (!isMatch) {
        return res.status(401).json({
            status: 'error',
            message: 'Invalid credentials'
        });
    }

    // Check if account is active
    if (!user.isActive) {
        return res.status(401).json({
            status: 'error',
            message: 'Account is deactivated. Please contact support.'
        });
    }

    // Update last login
    await user.updateLastLogin();

    // Create session
    req.session.userId = user._id;
    
    // Set session expiry based on "Remember me"
    if (remember) {
        // Remember for 1 week (7 days)
        req.session.cookie.maxAge = 7 * 24 * 60 * 60 * 1000; // 7 days in milliseconds
    } else {
        // Session expires when browser closes
        req.session.cookie.maxAge = null;
    }

    // Remove password from response
    user.password = undefined;

    res.status(200).json({
        status: 'success',
        message: 'Login successful',
        data: {
            user,
            rememberMe: !!remember
        }
    });
});

// @desc    Get current logged in user
// @route   GET /api/auth/me
// @access  Private
export const getMe = asyncHandler(async (req, res) => {
    const user = await User.findById(req.user._id)
        .populate('stats')
        .select('-password');

    res.status(200).json({
        status: 'success',
        data: {
            user
        }
    });
});

// @desc    Logout user / clear session
// @route   POST /api/auth/logout
// @access  Private
export const logout = asyncHandler(async (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            return res.status(500).json({
                status: 'error',
                message: 'Could not log out'
            });
        }
        res.clearCookie('sessionId'); // Clear session cookie with custom name
        res.status(200).json({
            status: 'success',
            message: 'User logged out successfully'
        });
    });
});

// @desc    Forgot password
// @route   POST /api/auth/forgot-password
// @access  Public
export const forgotPassword = asyncHandler(async (req, res) => {
    const { email } = req.body;

    const user = await User.findOne({ email });

    if (!user) {
        return res.status(404).json({
            status: 'error',
            message: 'No user found with that email'
        });
    }

    // For now, just return success (implement email sending later)
    res.status(200).json({
        status: 'success',
        message: 'Password reset instructions sent to email (feature coming soon)'
    });
});

// @desc    Reset password
// @route   POST /api/auth/reset-password
// @access  Public
export const resetPassword = asyncHandler(async (req, res) => {
    const { resetToken, password } = req.body;

    // For now, just return error (implement token verification later)
    res.status(400).json({
        status: 'error',
        message: 'Password reset feature coming soon'
    });
});

// @desc    Update user profile
// @route   PUT /api/auth/profile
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

// @desc    Change password
// @route   PUT /api/auth/change-password
// @access  Private
export const changePassword = asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body;

    // Get user with password
    const user = await User.findById(req.user.id).select('+password');

    // Check current password
    const isMatch = await user.matchPassword(currentPassword);

    if (!isMatch) {
        return res.status(400).json({
            status: 'error',
            message: 'Current password is incorrect'
        });
    }

    // Update password
    user.password = newPassword;
    await user.save();

    res.status(200).json({
        status: 'success',
        message: 'Password changed successfully'
    });
});
