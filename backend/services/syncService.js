import cron from 'node-cron';
import Assignment from '../models/Assignment.js';
import User from '../models/User.js';
import NotificationService from './notificationService.js';
import TeamsService from './teamsService.js';
import ClassroomService from './classroomService.js';

class SyncService {
    constructor() {
        this.notificationService = new NotificationService();
        this.teamsService = new TeamsService();
        this.classroomService = new ClassroomService();
        this.syncJobs = new Map();
        this.isInitialized = false;
    }

    // Initialize background services
    async initialize() {
        if (this.isInitialized) return;

        console.log('Initializing sync service...');

        // Start background jobs
        this.startAssignmentSyncJob();
        this.startReminderJob();
        this.startDailyDigestJob();
        this.startOverdueCheckJob();

        this.isInitialized = true;
        console.log('Sync service initialized successfully');
    }

    // Sync assignments from all connected platforms for all users
    startAssignmentSyncJob() {
        // Run every 30 minutes
        const job = cron.schedule('*/30 * * * *', async () => {
            console.log('Starting scheduled assignment sync...');
            try {
                await this.syncAllUserAssignments();
                console.log('Scheduled assignment sync completed');
            } catch (error) {
                console.error('Scheduled assignment sync error:', error.message);
            }
        }, {
            scheduled: false // Don't start immediately
        });

        this.syncJobs.set('assignment-sync', job);
        job.start();
        console.log('Assignment sync job started (every 30 minutes)');
    }

    // Send assignment reminders
    startReminderJob() {
        // Run every hour
        const job = cron.schedule('0 * * * *', async () => {
            console.log('Starting reminder check...');
            try {
                await this.checkAndSendReminders();
                console.log('Reminder check completed');
            } catch (error) {
                console.error('Reminder check error:', error.message);
            }
        }, {
            scheduled: false
        });

        this.syncJobs.set('reminders', job);
        job.start();
        console.log('Reminder job started (every hour)');
    }

    // Send daily digest emails
    startDailyDigestJob() {
        // Run every day at 8 AM
        const job = cron.schedule('0 8 * * *', async () => {
            console.log('Starting daily digest sending...');
            try {
                await this.sendDailyDigests();
                console.log('Daily digest sending completed');
            } catch (error) {
                console.error('Daily digest error:', error.message);
            }
        }, {
            scheduled: false
        });

        this.syncJobs.set('daily-digest', job);
        job.start();
        console.log('Daily digest job started (every day at 8 AM)');
    }

    // Check for overdue assignments
    startOverdueCheckJob() {
        // Run every 6 hours
        const job = cron.schedule('0 */6 * * *', async () => {
            console.log('Starting overdue check...');
            try {
                await this.checkOverdueAssignments();
                console.log('Overdue check completed');
            } catch (error) {
                console.error('Overdue check error:', error.message);
            }
        }, {
            scheduled: false
        });

        this.syncJobs.set('overdue-check', job);
        job.start();
        console.log('Overdue check job started (every 6 hours)');
    }

    // Sync assignments for all users
    async syncAllUserAssignments() {
        try {
            const users = await User.find({
                $or: [
                    { 'platforms.teams.isConnected': true },
                    { 'platforms.classroom.isConnected': true }
                ]
            });

            console.log(`Found ${users.length} users with connected platforms`);

            const syncPromises = users.map(user => this.syncUserAssignments(user._id));
            const results = await Promise.allSettled(syncPromises);

            const successful = results.filter(r => r.status === 'fulfilled').length;
            const failed = results.filter(r => r.status === 'rejected').length;

            console.log(`Sync completed: ${successful} successful, ${failed} failed`);

            return {
                total: users.length,
                successful,
                failed,
                results
            };

        } catch (error) {
            console.error('Sync all users error:', error.message);
            throw error;
        }
    }

    // Sync assignments for a specific user
    async syncUserAssignments(userId) {
        try {
            const user = await User.findById(userId);
            if (!user) {
                throw new Error(`User ${userId} not found`);
            }

            const results = {
                teams: { success: false, newAssignments: 0, error: null },
                classroom: { success: false, newAssignments: 0, error: null }
            };

            // Sync Teams assignments
            if (user.platforms.teams.isConnected) {
                try {
                    const teamsResult = await this.teamsService.syncAssignments(userId);
                    results.teams = {
                        success: true,
                        newAssignments: teamsResult.newAssignments,
                        error: null
                    };
                    console.log(`Teams sync for user ${userId}: ${teamsResult.newAssignments} new assignments`);
                } catch (error) {
                    console.error(`Teams sync error for user ${userId}:`, error.message);
                    results.teams.error = error.message;
                }
            }

            // Sync Classroom assignments
            if (user.platforms.classroom.isConnected) {
                try {
                    const classroomResult = await this.classroomService.syncAssignments(userId);
                    results.classroom = {
                        success: true,
                        newAssignments: classroomResult.newAssignments,
                        error: null
                    };
                    console.log(`Classroom sync for user ${userId}: ${classroomResult.newAssignments} new assignments`);
                } catch (error) {
                    console.error(`Classroom sync error for user ${userId}:`, error.message);
                    results.classroom.error = error.message;
                }
            }

            // Update user's last sync time
            await User.findByIdAndUpdate(userId, {
                'platforms.lastSyncAt': new Date()
            });

            return results;

        } catch (error) {
            console.error(`Sync user ${userId} error:`, error.message);
            throw error;
        }
    }

    // Check and send assignment reminders
    async checkAndSendReminders() {
        try {
            const now = new Date();
            const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);
            const in2Hours = new Date(now.getTime() + 2 * 60 * 60 * 1000);

            // Find assignments due in 24 hours (daily reminder)
            const dailyReminders = await Assignment.find({
                dueDate: { $gte: now, $lte: in24Hours },
                status: { $nin: ['completed', 'submitted'] },
                isArchived: false,
                'reminders.sent24h': { $ne: true }
            }).populate('userId');

            // Find assignments due in 2 hours (urgent reminder)
            const urgentReminders = await Assignment.find({
                dueDate: { $gte: now, $lte: in2Hours },
                status: { $nin: ['completed', 'submitted'] },
                isArchived: false,
                'reminders.sent2h': { $ne: true }
            }).populate('userId');

            console.log(`Found ${dailyReminders.length} daily reminders, ${urgentReminders.length} urgent reminders`);

            // Send daily reminders
            for (const assignment of dailyReminders) {
                try {
                    await this.notificationService.sendAssignmentReminder(
                        assignment.userId._id,
                        assignment,
                        'due_soon'
                    );

                    // Mark as sent
                    await Assignment.findByIdAndUpdate(assignment._id, {
                        'reminders.sent24h': true
                    });

                } catch (error) {
                    console.error(`Error sending daily reminder for assignment ${assignment._id}:`, error.message);
                }
            }

            // Send urgent reminders
            for (const assignment of urgentReminders) {
                try {
                    await this.notificationService.sendAssignmentReminder(
                        assignment.userId._id,
                        assignment,
                        'due_soon'
                    );

                    // Mark as sent
                    await Assignment.findByIdAndUpdate(assignment._id, {
                        'reminders.sent2h': true
                    });

                } catch (error) {
                    console.error(`Error sending urgent reminder for assignment ${assignment._id}:`, error.message);
                }
            }

            return {
                dailyReminders: dailyReminders.length,
                urgentReminders: urgentReminders.length
            };

        } catch (error) {
            console.error('Check reminders error:', error.message);
            throw error;
        }
    }

    // Send daily digest to all users
    async sendDailyDigests() {
        try {
            const users = await User.find({
                'notifications.dailyDigest': true,
                'notifications.email': true
            });

            console.log(`Sending daily digest to ${users.length} users`);

            const digestPromises = users.map(user =>
                this.notificationService.sendDailyDigest(user._id)
            );

            const results = await Promise.allSettled(digestPromises);

            const successful = results.filter(r => r.status === 'fulfilled' && r.value.success).length;
            const failed = results.length - successful;

            console.log(`Daily digest sent: ${successful} successful, ${failed} failed`);

            return {
                total: users.length,
                successful,
                failed
            };

        } catch (error) {
            console.error('Send daily digests error:', error.message);
            throw error;
        }
    }

    // Check for overdue assignments
    async checkOverdueAssignments() {
        try {
            const now = new Date();

            // Find newly overdue assignments
            const overdueAssignments = await Assignment.find({
                dueDate: { $lt: now },
                status: { $nin: ['completed', 'submitted'] },
                isArchived: false,
                'reminders.sentOverdue': { $ne: true }
            }).populate('userId');

            console.log(`Found ${overdueAssignments.length} newly overdue assignments`);

            for (const assignment of overdueAssignments) {
                try {
                    // Send overdue notification
                    await this.notificationService.sendAssignmentReminder(
                        assignment.userId._id,
                        assignment,
                        'overdue'
                    );

                    // Mark as overdue and update status
                    await Assignment.findByIdAndUpdate(assignment._id, {
                        status: 'overdue',
                        'reminders.sentOverdue': true
                    });

                } catch (error) {
                    console.error(`Error processing overdue assignment ${assignment._id}:`, error.message);
                }
            }

            return {
                overdueCount: overdueAssignments.length
            };

        } catch (error) {
            console.error('Check overdue assignments error:', error.message);
            throw error;
        }
    }

    // Manually trigger sync for a specific user
    async triggerUserSync(userId) {
        console.log(`Manually triggering sync for user ${userId}`);
        return await this.syncUserAssignments(userId);
    }

    // Stop all background jobs
    stopAllJobs() {
        console.log('Stopping all sync jobs...');
        
        for (const [name, job] of this.syncJobs) {
            job.destroy();
            console.log(`Stopped ${name} job`);
        }

        this.syncJobs.clear();
        this.isInitialized = false;
        console.log('All sync jobs stopped');
    }

    // Get job status
    getJobStatus() {
        const status = {};
        
        for (const [name, job] of this.syncJobs) {
            status[name] = {
                running: job.running,
                lastDate: job.lastDate
            };
        }

        return {
            initialized: this.isInitialized,
            jobs: status
        };
    }

    // Health check
    async healthCheck() {
        try {
            // Check database connectivity
            const userCount = await User.countDocuments();
            const assignmentCount = await Assignment.countDocuments();

            // Check email service
            const emailHealthy = !!process.env.EMAIL_USER && !!process.env.EMAIL_PASS;

            return {
                status: 'healthy',
                initialized: this.isInitialized,
                database: {
                    connected: true,
                    users: userCount,
                    assignments: assignmentCount
                },
                email: {
                    configured: emailHealthy
                },
                jobs: this.getJobStatus()
            };

        } catch (error) {
            return {
                status: 'unhealthy',
                error: error.message,
                initialized: this.isInitialized
            };
        }
    }
}

export default SyncService;
