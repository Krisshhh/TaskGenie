import express from 'express';
import { 
    connectTeams,
    teamsCallback,
    connectClassroom,
    classroomCallback,
    disconnectPlatform,
    syncPlatform,
    getPlatformStatus
} from '../controllers/platforms.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// All routes are protected
router.use(protect);

// Platform connection routes
router.get('/status', getPlatformStatus);

// Microsoft Teams
router.post('/teams/connect', connectTeams);
router.get('/teams/callback', teamsCallback);

// Google Classroom  
router.post('/classroom/connect', connectClassroom);
router.get('/classroom/callback', classroomCallback);

// Generic platform operations
router.post('/:platform/disconnect', disconnectPlatform);
router.post('/:platform/sync', syncPlatform);

export default router;
