import express from 'express';
import { protect } from '../middleware/auth.js';
import {
    getDashboardData,
    getAssignmentAnalytics,
    getPerformanceMetrics,
    getWeeklySummary
} from '../controllers/analytics.js';

const router = express.Router();

// All analytics routes require authentication
router.use(protect);

// @route   GET /api/analytics/dashboard
// @desc    Get dashboard overview data
// @access  Private
router.get('/dashboard', getDashboardData);

// @route   GET /api/analytics/assignments
// @desc    Get detailed assignment analytics
// @access  Private
router.get('/assignments', getAssignmentAnalytics);

// @route   GET /api/analytics/performance
// @desc    Get user performance metrics
// @access  Private
router.get('/performance', getPerformanceMetrics);

// @route   GET /api/analytics/weekly-summary
// @desc    Get current week summary
// @access  Private
router.get('/weekly-summary', getWeeklySummary);

export default router;
