import express from 'express';
import { 
    getProfile,
    updateProfile,
    deleteAccount,
    getUserStats
} from '../controllers/users.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// All routes are protected
router.use(protect);

router.route('/profile')
    .get(getProfile)
    .put(updateProfile);

router.route('/stats')
    .get(getUserStats);

router.route('/account')
    .delete(deleteAccount);

export default router;
