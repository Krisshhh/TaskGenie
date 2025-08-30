import express from 'express';
import { 
    getAssignments,
    getAssignment,
    createAssignment,
    updateAssignment,
    deleteAssignment,
    getAssignmentStats,
    markComplete,
    getDueSoon,
    getOverdue,
    syncAssignments
} from '../controllers/assignments.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// All routes are protected
router.use(protect);

// Assignment routes
router.route('/')
    .get(getAssignments)
    .post(createAssignment);

router.route('/stats')
    .get(getAssignmentStats);

router.route('/sync')
    .post(syncAssignments);

router.route('/due-soon')
    .get(getDueSoon);

router.route('/overdue')
    .get(getOverdue);

router.route('/:id')
    .get(getAssignment)
    .put(updateAssignment)
    .delete(deleteAssignment);

router.route('/:id/complete')
    .put(markComplete);

export default router;
