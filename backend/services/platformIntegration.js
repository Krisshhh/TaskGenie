import Assignment from '../models/Assignment.js';
import { v4 as uuidv4 } from 'uuid';

/**
 * Platform Integration Services
 * Handles integration with Google Classroom, Microsoft Teams, and Moodle
 */

class PlatformIntegrationService {
    constructor() {
        this.supportedPlatforms = ['classroom', 'teams', 'manual'];
        this.comingSoonPlatforms = ['moodle', 'canvas', 'blackboard'];
        this.allPlatforms = [...this.supportedPlatforms, ...this.comingSoonPlatforms];
        this.syncIntervals = new Map();
    }

    /**
     * Parse assignment data from various platforms
     */
    parseAssignmentData(rawData, platform) {
        const baseData = {
            id: uuidv4(),
            platform: platform,
            sourceId: null,
            lastSynced: new Date(),
            ...this.getDefaultAssignmentData()
        };

        switch (platform) {
            case 'classroom':
                return this.parseGoogleClassroomData(rawData, baseData);
            case 'teams':
                return this.parseTeamsData(rawData, baseData);
            case 'moodle':
                return this.parseMoodleData(rawData, baseData);
            case 'manual':
                return this.parseManualData(rawData, baseData);
            default:
                throw new Error(`Unsupported platform: ${platform}`);
        }
    }

    /**
     * Parse Google Classroom assignment data
     */
    parseGoogleClassroomData(data, baseData) {
        return {
            ...baseData,
            sourceId: data.id,
            title: data.title || 'Untitled Assignment',
            description: data.description || '',
            dueDate: data.dueDate ? new Date(data.dueDate.year, data.dueDate.month - 1, data.dueDate.day) : null,
            dueTime: data.dueTime ? `${data.dueTime.hours}:${data.dueTime.minutes}` : null,
            courseId: data.courseId,
            courseName: data.courseName || 'Unknown Course',
            instructorName: data.creatorProfile?.name?.fullName || 'Unknown Instructor',
            assignmentType: this.determineAssignmentType(data.workType),
            maxPoints: data.maxPoints || null,
            submissionTypes: data.submissionModification?.submissionTypes || [],
            materials: data.materials || [],
            alternateLink: data.alternateLink,
            state: data.state,
            platform: 'classroom'
        };
    }

    /**
     * Parse Microsoft Teams assignment data
     */
    parseTeamsData(data, baseData) {
        return {
            ...baseData,
            sourceId: data.id,
            title: data.displayName || 'Untitled Assignment',
            description: data.instructions?.content || '',
            dueDate: data.dueDateTime ? new Date(data.dueDateTime) : null,
            dueTime: data.dueDateTime ? new Date(data.dueDateTime).toTimeString().slice(0, 5) : null,
            courseId: data.classId,
            courseName: data.className || 'Unknown Class',
            instructorName: data.createdBy?.user?.displayName || 'Unknown Instructor',
            assignmentType: this.determineAssignmentType(data.submissionTypes),
            maxPoints: data.grading?.maxPoints || null,
            submissionTypes: data.submissionTypes || [],
            resources: data.resources || [],
            webUrl: data.webUrl,
            status: data.status,
            platform: 'teams'
        };
    }

    /**
     * Parse Moodle assignment data
     */
    parseMoodleData(data, baseData) {
        return {
            ...baseData,
            sourceId: data.id,
            title: data.name || 'Untitled Assignment',
            description: data.intro || '',
            dueDate: data.duedate ? new Date(data.duedate * 1000) : null,
            dueTime: data.duedate ? new Date(data.duedate * 1000).toTimeString().slice(0, 5) : null,
            courseId: data.course,
            courseName: data.coursename || 'Unknown Course',
            instructorName: data.instructor || 'Unknown Instructor',
            assignmentType: this.determineAssignmentType(data.submissiontypes),
            maxPoints: data.grade || null,
            submissionTypes: data.submissiontypes || [],
            allowSubmissionsFromDate: data.allowsubmissionsfromdate ? new Date(data.allowsubmissionsfromdate * 1000) : null,
            cutOffDate: data.cutoffdate ? new Date(data.cutoffdate * 1000) : null,
            platform: 'moodle'
        };
    }

    /**
     * Parse manual assignment data
     */
    parseManualData(data, baseData) {
        return {
            ...baseData,
            sourceId: `manual_${Date.now()}`,
            title: data.title || 'Untitled Assignment',
            description: data.description || '',
            dueDate: data.dueDate ? new Date(data.dueDate) : null,
            dueTime: data.dueTime || null,
            courseId: data.courseId || 'manual',
            courseName: data.courseName || 'Manual Entry',
            instructorName: data.instructorName || 'Self',
            assignmentType: data.assignmentType || 'other',
            maxPoints: data.maxPoints || null,
            priority: data.priority || 'medium',
            platform: 'manual'
        };
    }

    /**
     * Get default assignment data structure
     */
    getDefaultAssignmentData() {
        return {
            status: 'pending',
            priority: 'medium',
            estimatedHours: null,
            actualHours: null,
            notes: '',
            tags: [],
            attachments: [],
            submissionStatus: 'not_submitted',
            grade: null,
            feedback: '',
            isArchived: false,
            reminders: [],
            assignedDate: new Date(),
            lastModified: new Date()
        };
    }

    /**
     * Determine assignment type based on platform-specific data
     */
    determineAssignmentType(typeData) {
        if (!typeData) return 'other';
        
        if (Array.isArray(typeData)) {
            if (typeData.includes('ASSIGNMENT') || typeData.includes('assignment')) return 'assignment';
            if (typeData.includes('SHORT_ANSWER_QUESTION') || typeData.includes('quiz')) return 'quiz';
            if (typeData.includes('MULTIPLE_CHOICE_QUESTION') || typeData.includes('test')) return 'exam';
        }
        
        if (typeof typeData === 'string') {
            const lower = typeData.toLowerCase();
            if (lower.includes('quiz')) return 'quiz';
            if (lower.includes('exam') || lower.includes('test')) return 'exam';
            if (lower.includes('project')) return 'project';
            if (lower.includes('assignment')) return 'assignment';
        }
        
        return 'other';
    }

    /**
     * Sync assignments from a platform
     */
    async syncAssignments(userId, platform, platformData) {
        try {
            // Check if platform is supported
            if (this.comingSoonPlatforms.includes(platform)) {
                return {
                    success: false,
                    platform: platform,
                    error: `${platform} integration is coming soon! Currently only Google Classroom and Microsoft Teams are supported.`,
                    lastSyncTime: new Date()
                };
            }

            if (!this.supportedPlatforms.includes(platform)) {
                return {
                    success: false,
                    platform: platform,
                    error: `Unsupported platform: ${platform}`,
                    lastSyncTime: new Date()
                };
            }

            const assignments = [];
            
            for (const rawAssignment of platformData) {
                const parsedAssignment = this.parseAssignmentData(rawAssignment, platform);
                
                // Check if assignment already exists
                const existingAssignment = await Assignment.findOne({
                    userId: userId,
                    sourceId: parsedAssignment.sourceId,
                    platform: platform
                });

                if (existingAssignment) {
                    // Update existing assignment
                    const updatedAssignment = await Assignment.findByIdAndUpdate(
                        existingAssignment._id,
                        {
                            ...parsedAssignment,
                            lastSynced: new Date(),
                            // Preserve user modifications
                            status: existingAssignment.status,
                            priority: existingAssignment.priority,
                            notes: existingAssignment.notes,
                            tags: existingAssignment.tags,
                            estimatedHours: existingAssignment.estimatedHours,
                            actualHours: existingAssignment.actualHours
                        },
                        { new: true }
                    );
                    assignments.push(updatedAssignment);
                } else {
                    // Create new assignment
                    const newAssignment = new Assignment({
                        ...parsedAssignment,
                        userId: userId
                    });
                    const savedAssignment = await newAssignment.save();
                    assignments.push(savedAssignment);
                }
            }

            return {
                success: true,
                platform: platform,
                syncedCount: assignments.length,
                assignments: assignments,
                lastSyncTime: new Date()
            };
        } catch (error) {
            return {
                success: false,
                platform: platform,
                error: error.message,
                lastSyncTime: new Date()
            };
        }
    }

    /**
     * Get sync status for a user's platforms
     */
    async getSyncStatus(userId) {
        const syncStatus = {};
        
        for (const platform of this.allPlatforms) {
            const lastSyncedAssignment = await Assignment.findOne({
                userId: userId,
                platform: platform
            }).sort({ lastSynced: -1 });

            syncStatus[platform] = {
                isEnabled: lastSyncedAssignment ? true : false,
                isSupported: this.supportedPlatforms.includes(platform),
                isComingSoon: this.comingSoonPlatforms.includes(platform),
                lastSync: lastSyncedAssignment ? lastSyncedAssignment.lastSynced : null,
                assignmentCount: await Assignment.countDocuments({
                    userId: userId,
                    platform: platform
                })
            };
        }

        return syncStatus;
    }

    /**
     * Enable/disable platform sync for a user
     */
    async togglePlatformSync(userId, platform, enabled) {
        if (this.comingSoonPlatforms.includes(platform)) {
            throw new Error(`${platform} integration is coming soon! Currently only Google Classroom and Microsoft Teams are supported.`);
        }

        if (!this.supportedPlatforms.includes(platform)) {
            throw new Error(`Unsupported platform: ${platform}`);
        }

        if (!enabled) {
            // When disabling, archive all assignments from this platform
            await Assignment.updateMany(
                { userId: userId, platform: platform },
                { isArchived: true }
            );
            
            // Clear sync interval if exists
            if (this.syncIntervals.has(`${userId}_${platform}`)) {
                clearInterval(this.syncIntervals.get(`${userId}_${platform}`));
                this.syncIntervals.delete(`${userId}_${platform}`);
            }
        }

        return {
            platform: platform,
            enabled: enabled,
            message: enabled ? 
                `Sync enabled for ${platform}` : 
                `Sync disabled for ${platform}. Existing assignments archived.`
        };
    }

    /**
     * Bulk import assignments from multiple platforms
     */
    async bulkImport(userId, platformsData) {
        const results = [];
        
        for (const [platform, data] of Object.entries(platformsData)) {
            if (!this.supportedPlatforms.includes(platform)) {
                results.push({
                    platform: platform,
                    success: false,
                    error: `Unsupported platform: ${platform}`
                });
                continue;
            }

            const result = await this.syncAssignments(userId, platform, data);
            results.push(result);
        }

        return {
            totalPlatforms: Object.keys(platformsData).length,
            successfulSyncs: results.filter(r => r.success).length,
            results: results
        };
    }

    /**
     * Get platform-specific export format
     */
    async exportAssignments(userId, platform, format = 'json') {
        const assignments = await Assignment.find({
            userId: userId,
            platform: platform,
            isArchived: false
        }).sort('dueDate');

        switch (format) {
            case 'json':
                return {
                    format: 'json',
                    data: assignments,
                    count: assignments.length,
                    exportDate: new Date()
                };
            case 'csv':
                return this.convertToCSV(assignments);
            case 'calendar':
                return this.convertToCalendar(assignments);
            default:
                throw new Error(`Unsupported export format: ${format}`);
        }
    }

    /**
     * Convert assignments to CSV format
     */
    convertToCSV(assignments) {
        const headers = [
            'Title', 'Course', 'Due Date', 'Due Time', 'Status', 'Priority', 
            'Platform', 'Assignment Type', 'Max Points', 'Description'
        ];

        const rows = assignments.map(assignment => [
            assignment.title,
            assignment.courseName,
            assignment.dueDate ? assignment.dueDate.toISOString().split('T')[0] : '',
            assignment.dueTime || '',
            assignment.status,
            assignment.priority,
            assignment.platform,
            assignment.assignmentType,
            assignment.maxPoints || '',
            assignment.description.replace(/["\n\r]/g, ' ')
        ]);

        const csvContent = [headers, ...rows]
            .map(row => row.map(field => `"${field}"`).join(','))
            .join('\n');

        return {
            format: 'csv',
            data: csvContent,
            filename: `assignments_${new Date().toISOString().split('T')[0]}.csv`
        };
    }

    /**
     * Convert assignments to calendar format (iCal)
     */
    convertToCalendar(assignments) {
        let calendarContent = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//Universal Assignment Tracker//EN'
        ];

        assignments.forEach(assignment => {
            if (assignment.dueDate) {
                const dueDate = new Date(assignment.dueDate);
                const formattedDate = dueDate.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
                
                calendarContent.push(
                    'BEGIN:VEVENT',
                    `UID:${assignment.sourceId || assignment._id}@universaltracker.com`,
                    `DTSTART:${formattedDate}`,
                    `SUMMARY:${assignment.title}`,
                    `DESCRIPTION:${assignment.description}`,
                    `LOCATION:${assignment.courseName}`,
                    `CATEGORIES:${assignment.platform},${assignment.assignmentType}`,
                    'END:VEVENT'
                );
            }
        });

        calendarContent.push('END:VCALENDAR');

        return {
            format: 'ical',
            data: calendarContent.join('\n'),
            filename: `assignments_${new Date().toISOString().split('T')[0]}.ics`
        };
    }
}

export default new PlatformIntegrationService();
