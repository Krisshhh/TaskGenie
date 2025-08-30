import nodemailer from 'nodemailer';
import Notification from '../models/Notification.js';
import User from '../models/User.js';
import Assignment from '../models/Assignment.js';

class EmailService {
    constructor() {
        this.transporter = null;
        this.isConfigured = false;
        this.templates = {
            assignmentDue: this.getAssignmentDueTemplate(),
            assignmentOverdue: this.getAssignmentOverdueTemplate(),
            assignmentReminder: this.getAssignmentReminderTemplate(),
            weeklyDigest: this.getWeeklyDigestTemplate(),
            platformSync: this.getPlatformSyncTemplate()
        };
    }

    /**
     * Initialize email service with configuration
     */
    async initialize() {
        try {
            // Configure transporter based on environment
            if (process.env.EMAIL_SERVICE === 'gmail') {
                this.transporter = nodemailer.createTransporter({
                    service: 'gmail',
                    auth: {
                        user: process.env.EMAIL_USER,
                        pass: process.env.EMAIL_PASSWORD // Use app password for Gmail
                    }
                });
            } else if (process.env.EMAIL_SERVICE === 'smtp') {
                this.transporter = nodemailer.createTransporter({
                    host: process.env.SMTP_HOST,
                    port: process.env.SMTP_PORT || 587,
                    secure: process.env.SMTP_SECURE === 'true',
                    auth: {
                        user: process.env.SMTP_USER,
                        pass: process.env.SMTP_PASSWORD
                    }
                });
            } else {
                // Development mode - use ethereal email for testing
                const testAccount = await nodemailer.createTestAccount();
                this.transporter = nodemailer.createTransporter({
                    host: 'smtp.ethereal.email',
                    port: 587,
                    secure: false,
                    auth: {
                        user: testAccount.user,
                        pass: testAccount.pass
                    }
                });
                console.log('📧 Email service initialized with test account:', testAccount.user);
            }

            // Verify transporter configuration
            await this.transporter.verify();
            this.isConfigured = true;
            console.log('✅ Email service configured successfully');
        } catch (error) {
            console.error('❌ Email service configuration failed:', error.message);
            this.isConfigured = false;
        }
    }

    /**
     * Send email notification
     */
    async sendNotification(notificationId) {
        if (!this.isConfigured) {
            console.log('📧 Email service not configured, skipping email notification');
            return { success: false, reason: 'Email service not configured' };
        }

        try {
            const notification = await Notification.findById(notificationId)
                .populate('userId', 'name email')
                .populate('assignmentId');

            if (!notification) {
                throw new Error('Notification not found');
            }

            if (!notification.userId.email) {
                throw new Error('User email not found');
            }

            if (!notification.channels.includes('email')) {
                return { success: false, reason: 'Email not enabled for this notification' };
            }

            const emailData = await this.prepareEmailData(notification);
            const mailOptions = {
                from: process.env.EMAIL_FROM || 'noreply@universaltracker.com',
                to: notification.userId.email,
                subject: emailData.subject,
                html: emailData.html,
                text: emailData.text
            };

            const info = await this.transporter.sendMail(mailOptions);
            
            // Update notification with email delivery status
            await Notification.findByIdAndUpdate(notificationId, {
                'deliveryStatus.email': {
                    sent: true,
                    sentAt: new Date(),
                    messageId: info.messageId
                }
            });

            // Log preview URL for development
            if (process.env.NODE_ENV === 'development' && info.messageId) {
                console.log('📧 Preview URL:', nodemailer.getTestMessageUrl(info));
            }

            return {
                success: true,
                messageId: info.messageId,
                previewUrl: process.env.NODE_ENV === 'development' ? 
                    nodemailer.getTestMessageUrl(info) : null
            };
        } catch (error) {
            console.error('❌ Failed to send email notification:', error.message);
            
            // Update notification with error status
            await Notification.findByIdAndUpdate(notificationId, {
                'deliveryStatus.email': {
                    sent: false,
                    error: error.message,
                    attemptedAt: new Date()
                }
            });

            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Prepare email data based on notification type
     */
    async prepareEmailData(notification) {
        const template = this.templates[notification.type];
        if (!template) {
            throw new Error(`No email template found for notification type: ${notification.type}`);
        }

        const context = {
            user: notification.userId,
            notification: notification,
            assignment: notification.assignmentId
        };

        return {
            subject: template.subject(context),
            html: template.html(context),
            text: template.text(context)
        };
    }

    /**
     * Send weekly digest email
     */
    async sendWeeklyDigest(userId) {
        if (!this.isConfigured) {
            return { success: false, reason: 'Email service not configured' };
        }

        try {
            const user = await User.findById(userId);
            if (!user || !user.email) {
                throw new Error('User or email not found');
            }

            // Get weekly data
            const weekStart = new Date();
            weekStart.setDate(weekStart.getDate() - weekStart.getDay());
            weekStart.setHours(0, 0, 0, 0);

            const weekEnd = new Date(weekStart);
            weekEnd.setDate(weekStart.getDate() + 6);
            weekEnd.setHours(23, 59, 59, 999);

            const weeklyData = await this.getWeeklyDigestData(userId, weekStart, weekEnd);
            const template = this.templates.weeklyDigest;

            const context = {
                user: user,
                weekData: weeklyData,
                weekStart: weekStart,
                weekEnd: weekEnd
            };

            const mailOptions = {
                from: process.env.EMAIL_FROM || 'noreply@universaltracker.com',
                to: user.email,
                subject: template.subject(context),
                html: template.html(context),
                text: template.text(context)
            };

            const info = await this.transporter.sendMail(mailOptions);

            return {
                success: true,
                messageId: info.messageId,
                previewUrl: process.env.NODE_ENV === 'development' ? 
                    nodemailer.getTestMessageUrl(info) : null
            };
        } catch (error) {
            console.error('❌ Failed to send weekly digest:', error.message);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Get weekly digest data
     */
    async getWeeklyDigestData(userId, weekStart, weekEnd) {
        const [
            completedThisWeek,
            upcomingAssignments,
            overdueAssignments,
            totalAssignments
        ] = await Promise.all([
            Assignment.find({
                userId: userId,
                status: 'completed',
                completedDate: { $gte: weekStart, $lte: weekEnd }
            }).limit(5),
            Assignment.find({
                userId: userId,
                status: { $ne: 'completed' },
                dueDate: { 
                    $gte: new Date(), 
                    $lte: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) 
                }
            }).sort('dueDate').limit(5),
            Assignment.find({
                userId: userId,
                status: { $ne: 'completed' },
                dueDate: { $lt: new Date() }
            }).sort('dueDate').limit(3),
            Assignment.countDocuments({
                userId: userId,
                isArchived: false
            })
        ]);

        return {
            completedThisWeek,
            upcomingAssignments,
            overdueAssignments,
            totalAssignments,
            completionRate: totalAssignments > 0 ? 
                Math.round((completedThisWeek.length / totalAssignments) * 100) : 0
        };
    }

    /**
     * Assignment due reminder template
     */
    getAssignmentDueTemplate() {
        return {
            subject: (ctx) => `📚 Assignment Due: ${ctx.assignment.title}`,
            html: (ctx) => `
                <!DOCTYPE html>
                <html>
                <head>
                    <meta charset="utf-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1.0">
                    <title>Assignment Due Reminder</title>
                    <style>
                        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                        .header { background: #4f46e5; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
                        .content { background: #f8fafc; padding: 20px; border-radius: 0 0 8px 8px; }
                        .assignment-card { background: white; padding: 15px; border-radius: 6px; margin: 15px 0; border-left: 4px solid #f59e0b; }
                        .priority-high { border-left-color: #dc2626; }
                        .priority-medium { border-left-color: #f59e0b; }
                        .priority-low { border-left-color: #10b981; }
                        .button { display: inline-block; background: #4f46e5; color: white; padding: 10px 20px; text-decoration: none; border-radius: 4px; margin: 10px 0; }
                        .footer { text-align: center; margin-top: 20px; font-size: 12px; color: #64748b; }
                    </style>
                </head>
                <body>
                    <div class="container">
                        <div class="header">
                            <h1>📚 Assignment Due Soon!</h1>
                        </div>
                        <div class="content">
                            <p>Hi ${ctx.user.name || 'there'},</p>
                            <p>Your assignment is due soon. Don't forget to complete it!</p>
                            
                            <div class="assignment-card priority-${ctx.assignment.priority}">
                                <h3>${ctx.assignment.title}</h3>
                                <p><strong>Course:</strong> ${ctx.assignment.courseName}</p>
                                <p><strong>Due Date:</strong> ${ctx.assignment.dueDate.toLocaleDateString()}</p>
                                ${ctx.assignment.dueTime ? `<p><strong>Due Time:</strong> ${ctx.assignment.dueTime}</p>` : ''}
                                <p><strong>Priority:</strong> ${ctx.assignment.priority.toUpperCase()}</p>
                                ${ctx.assignment.description ? `<p><strong>Description:</strong> ${ctx.assignment.description}</p>` : ''}
                            </div>
                            
                            <a href="${process.env.FRONTEND_URL || 'http://localhost:5000'}/assignments" class="button">
                                View Assignment
                            </a>
                        </div>
                        <div class="footer">
                            <p>Universal Assignment Tracker - Keeping you organized!</p>
                            <p>To stop receiving these emails, update your notification preferences in the app.</p>
                        </div>
                    </div>
                </body>
                </html>
            `,
            text: (ctx) => `
                Assignment Due Soon!
                
                Hi ${ctx.user.name || 'there'},
                
                Your assignment "${ctx.assignment.title}" is due soon.
                
                Course: ${ctx.assignment.courseName}
                Due Date: ${ctx.assignment.dueDate.toLocaleDateString()}
                ${ctx.assignment.dueTime ? `Due Time: ${ctx.assignment.dueTime}` : ''}
                Priority: ${ctx.assignment.priority.toUpperCase()}
                
                Don't forget to complete it!
                
                View assignment: ${process.env.FRONTEND_URL || 'http://localhost:5000'}/assignments
                
                Universal Assignment Tracker
            `
        };
    }

    /**
     * Assignment overdue template
     */
    getAssignmentOverdueTemplate() {
        return {
            subject: (ctx) => `⚠️ Overdue Assignment: ${ctx.assignment.title}`,
            html: (ctx) => `
                <!DOCTYPE html>
                <html>
                <head>
                    <meta charset="utf-8">
                    <style>
                        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                        .header { background: #dc2626; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
                        .content { background: #fef2f2; padding: 20px; border-radius: 0 0 8px 8px; border: 1px solid #fecaca; }
                        .assignment-card { background: white; padding: 15px; border-radius: 6px; margin: 15px 0; border-left: 4px solid #dc2626; }
                        .button { display: inline-block; background: #dc2626; color: white; padding: 10px 20px; text-decoration: none; border-radius: 4px; margin: 10px 0; }
                    </style>
                </head>
                <body>
                    <div class="container">
                        <div class="header">
                            <h1>⚠️ Assignment Overdue!</h1>
                        </div>
                        <div class="content">
                            <p>Hi ${ctx.user.name || 'there'},</p>
                            <p><strong>Your assignment is now overdue.</strong> Please complete it as soon as possible.</p>
                            
                            <div class="assignment-card">
                                <h3>${ctx.assignment.title}</h3>
                                <p><strong>Course:</strong> ${ctx.assignment.courseName}</p>
                                <p><strong>Was Due:</strong> ${ctx.assignment.dueDate.toLocaleDateString()}</p>
                                <p><strong>Days Overdue:</strong> ${Math.ceil((new Date() - ctx.assignment.dueDate) / (1000 * 60 * 60 * 24))}</p>
                            </div>
                            
                            <a href="${process.env.FRONTEND_URL || 'http://localhost:5000'}/assignments" class="button">
                                Complete Now
                            </a>
                        </div>
                    </div>
                </body>
                </html>
            `,
            text: (ctx) => `
                ASSIGNMENT OVERDUE!
                
                Hi ${ctx.user.name || 'there'},
                
                Your assignment "${ctx.assignment.title}" is now overdue.
                
                Course: ${ctx.assignment.courseName}
                Was Due: ${ctx.assignment.dueDate.toLocaleDateString()}
                Days Overdue: ${Math.ceil((new Date() - ctx.assignment.dueDate) / (1000 * 60 * 60 * 24))}
                
                Please complete it as soon as possible.
                
                View assignment: ${process.env.FRONTEND_URL || 'http://localhost:5000'}/assignments
                
                Universal Assignment Tracker
            `
        };
    }

    /**
     * Assignment reminder template
     */
    getAssignmentReminderTemplate() {
        return {
            subject: (ctx) => `🔔 Reminder: ${ctx.assignment.title}`,
            html: (ctx) => this.getAssignmentDueTemplate().html(ctx),
            text: (ctx) => this.getAssignmentDueTemplate().text(ctx)
        };
    }

    /**
     * Weekly digest template
     */
    getWeeklyDigestTemplate() {
        return {
            subject: (ctx) => `📊 Your Weekly Assignment Summary`,
            html: (ctx) => `
                <!DOCTYPE html>
                <html>
                <head>
                    <meta charset="utf-8">
                    <style>
                        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                        .header { background: #059669; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
                        .content { background: #f0fdf4; padding: 20px; border-radius: 0 0 8px 8px; }
                        .stats { display: flex; justify-content: space-around; margin: 20px 0; }
                        .stat { text-align: center; background: white; padding: 15px; border-radius: 6px; margin: 0 5px; }
                        .stat-number { font-size: 24px; font-weight: bold; color: #059669; }
                        .assignment-list { background: white; padding: 15px; border-radius: 6px; margin: 15px 0; }
                        .assignment-item { border-bottom: 1px solid #e5e7eb; padding: 10px 0; }
                        .assignment-item:last-child { border-bottom: none; }
                    </style>
                </head>
                <body>
                    <div class="container">
                        <div class="header">
                            <h1>📊 Weekly Summary</h1>
                            <p>${ctx.weekStart.toLocaleDateString()} - ${ctx.weekEnd.toLocaleDateString()}</p>
                        </div>
                        <div class="content">
                            <p>Hi ${ctx.user.name || 'there'},</p>
                            <p>Here's your weekly assignment summary:</p>
                            
                            <div class="stats">
                                <div class="stat">
                                    <div class="stat-number">${ctx.weekData.completedThisWeek.length}</div>
                                    <div>Completed</div>
                                </div>
                                <div class="stat">
                                    <div class="stat-number">${ctx.weekData.upcomingAssignments.length}</div>
                                    <div>Upcoming</div>
                                </div>
                                <div class="stat">
                                    <div class="stat-number">${ctx.weekData.overdueAssignments.length}</div>
                                    <div>Overdue</div>
                                </div>
                            </div>
                            
                            ${ctx.weekData.upcomingAssignments.length > 0 ? `
                            <div class="assignment-list">
                                <h3>📅 Upcoming Assignments</h3>
                                ${ctx.weekData.upcomingAssignments.map(assignment => `
                                    <div class="assignment-item">
                                        <strong>${assignment.title}</strong><br>
                                        ${assignment.courseName} - Due: ${assignment.dueDate.toLocaleDateString()}
                                    </div>
                                `).join('')}
                            </div>
                            ` : ''}
                            
                            ${ctx.weekData.overdueAssignments.length > 0 ? `
                            <div class="assignment-list" style="border-left: 4px solid #dc2626;">
                                <h3>⚠️ Overdue Assignments</h3>
                                ${ctx.weekData.overdueAssignments.map(assignment => `
                                    <div class="assignment-item">
                                        <strong>${assignment.title}</strong><br>
                                        ${assignment.courseName} - Was Due: ${assignment.dueDate.toLocaleDateString()}
                                    </div>
                                `).join('')}
                            </div>
                            ` : ''}
                            
                            <p>Keep up the great work! 🎉</p>
                        </div>
                    </div>
                </body>
                </html>
            `,
            text: (ctx) => `
                Weekly Assignment Summary
                ${ctx.weekStart.toLocaleDateString()} - ${ctx.weekEnd.toLocaleDateString()}
                
                Hi ${ctx.user.name || 'there'},
                
                Completed this week: ${ctx.weekData.completedThisWeek.length}
                Upcoming assignments: ${ctx.weekData.upcomingAssignments.length}
                Overdue assignments: ${ctx.weekData.overdueAssignments.length}
                
                ${ctx.weekData.upcomingAssignments.length > 0 ? `
                Upcoming Assignments:
                ${ctx.weekData.upcomingAssignments.map(a => `- ${a.title} (${a.courseName}) - Due: ${a.dueDate.toLocaleDateString()}`).join('\n')}
                ` : ''}
                
                ${ctx.weekData.overdueAssignments.length > 0 ? `
                Overdue Assignments:
                ${ctx.weekData.overdueAssignments.map(a => `- ${a.title} (${a.courseName}) - Was Due: ${a.dueDate.toLocaleDateString()}`).join('\n')}
                ` : ''}
                
                Keep up the great work!
                
                Universal Assignment Tracker
            `
        };
    }

    /**
     * Platform sync template
     */
    getPlatformSyncTemplate() {
        return {
            subject: (ctx) => `🔄 Platform Sync Update`,
            html: (ctx) => `
                <p>Hi ${ctx.user.name || 'there'},</p>
                <p>Your platform sync has completed with the following results:</p>
                <ul>
                    <li>Platform: ${ctx.notification.data.platform}</li>
                    <li>New assignments: ${ctx.notification.data.newCount || 0}</li>
                    <li>Updated assignments: ${ctx.notification.data.updatedCount || 0}</li>
                </ul>
            `,
            text: (ctx) => `Platform sync completed for ${ctx.notification.data.platform}. New: ${ctx.notification.data.newCount || 0}, Updated: ${ctx.notification.data.updatedCount || 0}`
        };
    }

    /**
     * Test email configuration
     */
    async testConfiguration() {
        if (!this.isConfigured) {
            return { success: false, message: 'Email service not configured' };
        }

        try {
            await this.transporter.verify();
            return { success: true, message: 'Email configuration is valid' };
        } catch (error) {
            return { success: false, message: error.message };
        }
    }
}

export default new EmailService();
