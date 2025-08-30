import nodemailer from 'nodemailer';
import Assignment from '../models/Assignment.js';
import User from '../models/User.js';

class NotificationService {
    constructor() {
        this.transporter = nodemailer.createTransport({
            service: process.env.EMAIL_SERVICE || 'gmail',
            auth: {
                user: process.env.EMAIL_USER,
                pass: process.env.EMAIL_PASS
            }
        });
    }

    // Send email notification
    async sendEmail(to, subject, html, text = null) {
        try {
            if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
                console.log('Email service not configured, skipping email notification');
                return { success: false, message: 'Email service not configured' };
            }

            const mailOptions = {
                from: `"Assignment Tracker" <${process.env.EMAIL_USER}>`,
                to: to,
                subject: subject,
                html: html,
                text: text || this.htmlToText(html)
            };

            const result = await this.transporter.sendMail(mailOptions);
            console.log('Email sent successfully:', result.messageId);
            return { success: true, messageId: result.messageId };

        } catch (error) {
            console.error('Email sending error:', error.message);
            return { success: false, error: error.message };
        }
    }

    // Convert HTML to plain text (simple implementation)
    htmlToText(html) {
        return html
            .replace(/<[^>]*>/g, '') // Remove HTML tags
            .replace(/&nbsp;/g, ' ')
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .trim();
    }

    // Send assignment reminder
    async sendAssignmentReminder(userId, assignment, reminderType = 'due_soon') {
        try {
            const user = await User.findById(userId);
            if (!user || !user.notifications.email) {
                return { success: false, message: 'User email notifications disabled' };
            }

            const templates = {
                due_soon: {
                    subject: `📚 Reminder: ${assignment.title} due soon`,
                    html: this.generateDueSoonEmailTemplate(user, assignment)
                },
                overdue: {
                    subject: `⚠️ Overdue: ${assignment.title}`,
                    html: this.generateOverdueEmailTemplate(user, assignment)
                },
                daily_digest: {
                    subject: '📋 Daily Assignment Digest',
                    html: this.generateDailyDigestTemplate(user, assignment)
                }
            };

            const template = templates[reminderType];
            if (!template) {
                throw new Error(`Unknown reminder type: ${reminderType}`);
            }

            return await this.sendEmail(user.email, template.subject, template.html);

        } catch (error) {
            console.error('Assignment reminder error:', error.message);
            return { success: false, error: error.message };
        }
    }

    // Generate due soon email template
    generateDueSoonEmailTemplate(user, assignment) {
        const timeRemaining = assignment.timeRemaining;
        const platformBadge = this.getPlatformBadge(assignment.platform);

        return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Assignment Reminder</title>
            <style>
                body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 20px; background-color: #f8fafc; }
                .container { max-width: 600px; margin: 0 auto; background: white; border-radius: 8px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1); }
                .header { background: #2563eb; color: white; padding: 20px; border-radius: 8px 8px 0 0; text-align: center; }
                .content { padding: 20px; }
                .assignment-card { background: #f1f5f9; border-radius: 6px; padding: 16px; margin: 16px 0; border-left: 4px solid #2563eb; }
                .platform-badge { display: inline-block; background: #64748b; color: white; padding: 4px 8px; border-radius: 4px; font-size: 12px; text-transform: uppercase; }
                .due-date { color: #dc2626; font-weight: bold; }
                .button { display: inline-block; background: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 16px 0; }
                .footer { padding: 20px; text-align: center; color: #64748b; font-size: 14px; border-top: 1px solid #e2e8f0; }
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <h1>📚 Assignment Reminder</h1>
                    <p>Hi ${user.name}, you have an assignment due soon!</p>
                </div>
                
                <div class="content">
                    <div class="assignment-card">
                        <h3>${assignment.title}</h3>
                        <p><span class="platform-badge">${platformBadge}</span> ${assignment.course.name}</p>
                        <p><strong>Due:</strong> <span class="due-date">${assignment.dueDate.toLocaleDateString()} at ${assignment.dueDate.toLocaleTimeString()}</span></p>
                        <p><strong>Time Remaining:</strong> ${timeRemaining.message}</p>
                        ${assignment.description ? `<p><strong>Description:</strong> ${assignment.description}</p>` : ''}
                    </div>
                    
                    <p>Don't forget to complete your assignment on time!</p>
                    
                    ${assignment.platformUrl ? `<a href="${assignment.platformUrl}" class="button">View Assignment</a>` : ''}
                </div>
                
                <div class="footer">
                    <p>This reminder was sent by Assignment Tracker</p>
                    <p>You can manage your notification preferences in your account settings</p>
                </div>
            </div>
        </body>
        </html>
        `;
    }

    // Generate overdue email template
    generateOverdueEmailTemplate(user, assignment) {
        const platformBadge = this.getPlatformBadge(assignment.platform);

        return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Overdue Assignment</title>
            <style>
                body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 20px; background-color: #f8fafc; }
                .container { max-width: 600px; margin: 0 auto; background: white; border-radius: 8px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1); }
                .header { background: #dc2626; color: white; padding: 20px; border-radius: 8px 8px 0 0; text-align: center; }
                .content { padding: 20px; }
                .assignment-card { background: #fef2f2; border-radius: 6px; padding: 16px; margin: 16px 0; border-left: 4px solid #dc2626; }
                .platform-badge { display: inline-block; background: #64748b; color: white; padding: 4px 8px; border-radius: 4px; font-size: 12px; text-transform: uppercase; }
                .overdue { color: #dc2626; font-weight: bold; }
                .button { display: inline-block; background: #dc2626; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 16px 0; }
                .footer { padding: 20px; text-align: center; color: #64748b; font-size: 14px; border-top: 1px solid #e2e8f0; }
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <h1>⚠️ Overdue Assignment</h1>
                    <p>Hi ${user.name}, you have an overdue assignment!</p>
                </div>
                
                <div class="content">
                    <div class="assignment-card">
                        <h3>${assignment.title}</h3>
                        <p><span class="platform-badge">${platformBadge}</span> ${assignment.course.name}</p>
                        <p><strong>Was Due:</strong> <span class="overdue">${assignment.dueDate.toLocaleDateString()} at ${assignment.dueDate.toLocaleTimeString()}</span></p>
                        <p><strong>Status:</strong> <span class="overdue">OVERDUE</span></p>
                        ${assignment.description ? `<p><strong>Description:</strong> ${assignment.description}</p>` : ''}
                    </div>
                    
                    <p>Please complete this assignment as soon as possible. Contact your instructor if you need assistance or an extension.</p>
                    
                    ${assignment.platformUrl ? `<a href="${assignment.platformUrl}" class="button">View Assignment</a>` : ''}
                </div>
                
                <div class="footer">
                    <p>This reminder was sent by Assignment Tracker</p>
                    <p>You can manage your notification preferences in your account settings</p>
                </div>
            </div>
        </body>
        </html>
        `;
    }

    // Generate daily digest template
    generateDailyDigestTemplate(user, assignments) {
        const todayAssignments = assignments.filter(a => {
            const today = new Date();
            return a.dueDate.toDateString() === today.toDateString();
        });

        const upcomingAssignments = assignments.filter(a => {
            const today = new Date();
            const inWeek = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
            return a.dueDate > today && a.dueDate <= inWeek;
        });

        return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Daily Assignment Digest</title>
            <style>
                body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 20px; background-color: #f8fafc; }
                .container { max-width: 600px; margin: 0 auto; background: white; border-radius: 8px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1); }
                .header { background: #2563eb; color: white; padding: 20px; border-radius: 8px 8px 0 0; text-align: center; }
                .content { padding: 20px; }
                .section { margin: 20px 0; }
                .section h3 { color: #334155; border-bottom: 2px solid #e2e8f0; padding-bottom: 8px; }
                .assignment-item { background: #f8fafc; border-radius: 6px; padding: 12px; margin: 8px 0; border-left: 3px solid #2563eb; }
                .platform-badge { display: inline-block; background: #64748b; color: white; padding: 2px 6px; border-radius: 3px; font-size: 11px; text-transform: uppercase; }
                .due-today { border-left-color: #dc2626; }
                .footer { padding: 20px; text-align: center; color: #64748b; font-size: 14px; border-top: 1px solid #e2e8f0; }
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <h1>📋 Daily Assignment Digest</h1>
                    <p>Good morning ${user.name}! Here's your assignment overview for today.</p>
                </div>
                
                <div class="content">
                    ${todayAssignments.length > 0 ? `
                    <div class="section">
                        <h3>🔥 Due Today (${todayAssignments.length})</h3>
                        ${todayAssignments.map(assignment => `
                            <div class="assignment-item due-today">
                                <strong>${assignment.title}</strong><br>
                                <span class="platform-badge">${this.getPlatformBadge(assignment.platform)}</span> ${assignment.course.name}<br>
                                <small>Due: ${assignment.dueDate.toLocaleTimeString()}</small>
                            </div>
                        `).join('')}
                    </div>
                    ` : ''}
                    
                    ${upcomingAssignments.length > 0 ? `
                    <div class="section">
                        <h3>📅 This Week (${upcomingAssignments.length})</h3>
                        ${upcomingAssignments.slice(0, 5).map(assignment => `
                            <div class="assignment-item">
                                <strong>${assignment.title}</strong><br>
                                <span class="platform-badge">${this.getPlatformBadge(assignment.platform)}</span> ${assignment.course.name}<br>
                                <small>Due: ${assignment.dueDate.toLocaleDateString()}</small>
                            </div>
                        `).join('')}
                    </div>
                    ` : ''}
                    
                    <p>Have a productive day! 🚀</p>
                </div>
                
                <div class="footer">
                    <p>This digest was sent by Assignment Tracker</p>
                    <p>You can manage your notification preferences in your account settings</p>
                </div>
            </div>
        </body>
        </html>
        `;
    }

    // Get platform badge text
    getPlatformBadge(platform) {
        const badges = {
            teams: 'Teams',
            classroom: 'Classroom',
            moodle: 'Moodle',
            canvas: 'Canvas',
            manual: 'Manual'
        };
        return badges[platform] || platform.toUpperCase();
    }

    // Schedule assignment reminders
    async scheduleReminders(assignment) {
        const user = await User.findById(assignment.userId);
        if (!user.notifications.email) return;

        const now = new Date();
        const dueDate = new Date(assignment.dueDate);
        const timeDiff = dueDate - now;
        const hoursUntilDue = timeDiff / (1000 * 60 * 60);

        // Schedule reminders based on user preferences
        const reminderTimes = {
            'early': [7 * 24, 3 * 24, 1 * 24, 2], // 7 days, 3 days, 1 day, 2 hours
            'normal': [3 * 24, 1 * 24, 2], // 3 days, 1 day, 2 hours
            'last-minute': [1 * 24, 2] // 1 day, 2 hours
        };

        const times = reminderTimes[user.notifications.reminderTiming] || reminderTimes.normal;

        for (const hours of times) {
            if (hoursUntilDue > hours) {
                // Schedule reminder (in a real app, you'd use a job queue like Bull or Agenda)
                setTimeout(() => {
                    this.sendAssignmentReminder(assignment.userId, assignment, 'due_soon');
                }, (hoursUntilDue - hours) * 60 * 60 * 1000);
            }
        }
    }

    // Send daily digest
    async sendDailyDigest(userId) {
        try {
            const user = await User.findById(userId);
            if (!user || !user.notifications.dailyDigest) {
                return { success: false, message: 'Daily digest disabled for user' };
            }

            // Get assignments due today and this week
            const today = new Date();
            const nextWeek = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);

            const assignments = await Assignment.find({
                userId,
                dueDate: { $gte: today, $lte: nextWeek },
                status: { $nin: ['completed', 'submitted'] },
                isArchived: false
            }).sort({ dueDate: 1 });

            if (assignments.length === 0) {
                return { success: false, message: 'No assignments to include in digest' };
            }

            return await this.sendEmail(
                user.email,
                '📋 Daily Assignment Digest',
                this.generateDailyDigestTemplate(user, assignments)
            );

        } catch (error) {
            console.error('Daily digest error:', error.message);
            return { success: false, error: error.message };
        }
    }
}

export default NotificationService;
