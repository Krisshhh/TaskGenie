import { google } from 'googleapis';
import Assignment from '../models/Assignment.js';
import User from '../models/User.js';

class ClassroomService {
    constructor() {
        this.oauth2Client = new google.auth.OAuth2(
            process.env.GOOGLE_CLIENT_ID,
            process.env.GOOGLE_CLIENT_SECRET,
            process.env.GOOGLE_REDIRECT_URI
        );
        
        this.classroom = google.classroom({ version: 'v1', auth: this.oauth2Client });
    }

    // Generate OAuth URL for Google Classroom connection
    getAuthUrl(state) {
        const scopes = [
            'https://www.googleapis.com/auth/classroom.courses.readonly',
            'https://www.googleapis.com/auth/classroom.coursework.me.readonly',
            'https://www.googleapis.com/auth/classroom.profile.emails',
            'https://www.googleapis.com/auth/classroom.rosters.readonly'
        ];

        return this.oauth2Client.generateAuthUrl({
            access_type: 'offline',
            scope: scopes,
            state: state,
            prompt: 'consent' // Force consent to get refresh token
        });
    }

    // Exchange authorization code for tokens
    async exchangeCodeForToken(code) {
        try {
            const { tokens } = await this.oauth2Client.getToken(code);
            this.oauth2Client.setCredentials(tokens);
            return tokens;
        } catch (error) {
            console.error('Classroom token exchange error:', error.message);
            throw new Error('Failed to exchange authorization code for token');
        }
    }

    // Refresh access token
    async refreshToken(refreshToken) {
        try {
            this.oauth2Client.setCredentials({
                refresh_token: refreshToken
            });

            const { credentials } = await this.oauth2Client.refreshAccessToken();
            return credentials;
        } catch (error) {
            console.error('Classroom token refresh error:', error.message);
            throw new Error('Failed to refresh Classroom token');
        }
    }

    // Get user profile
    async getUserProfile(accessToken) {
        try {
            this.oauth2Client.setCredentials({ access_token: accessToken });
            
            const response = await this.classroom.userProfiles.get({
                userId: 'me'
            });

            return response.data;
        } catch (error) {
            console.error('Classroom user profile error:', error.message);
            throw new Error('Failed to get user profile from Classroom');
        }
    }

    // Fetch all courses
    async fetchCourses(accessToken) {
        try {
            this.oauth2Client.setCredentials({ access_token: accessToken });

            const response = await this.classroom.courses.list({
                studentId: 'me',
                courseStates: ['ACTIVE']
            });

            return response.data.courses || [];
        } catch (error) {
            console.error('Classroom courses fetch error:', error.message);
            throw new Error('Failed to fetch courses from Classroom');
        }
    }

    // Fetch coursework (assignments) for all courses
    async fetchAssignments(accessToken) {
        try {
            this.oauth2Client.setCredentials({ access_token: accessToken });

            const courses = await this.fetchCourses(accessToken);
            const allAssignments = [];

            for (const course of courses) {
                try {
                    const response = await this.classroom.courses.courseWork.list({
                        courseId: course.id
                    });

                    const courseWork = response.data.courseWork || [];
                    
                    for (const work of courseWork) {
                        const transformedAssignment = this.transformAssignment(work, course);
                        allAssignments.push(transformedAssignment);
                    }
                } catch (courseError) {
                    console.error(`Error fetching assignments for course ${course.id}:`, courseError.message);
                    // Continue with other courses
                }
            }

            return allAssignments;
        } catch (error) {
            console.error('Classroom assignments fetch error:', error.message);
            throw new Error('Failed to fetch assignments from Classroom');
        }
    }

    // Get assignment details
    async getAssignmentDetails(accessToken, courseId, assignmentId) {
        try {
            this.oauth2Client.setCredentials({ access_token: accessToken });

            const [assignment, submission] = await Promise.all([
                this.classroom.courses.courseWork.get({
                    courseId: courseId,
                    id: assignmentId
                }),
                this.classroom.courses.courseWork.studentSubmissions.list({
                    courseId: courseId,
                    courseWorkId: assignmentId,
                    userId: 'me'
                })
            ]);

            return {
                assignment: assignment.data,
                submission: submission.data.studentSubmissions?.[0] || null
            };
        } catch (error) {
            console.error('Classroom assignment details error:', error.message);
            throw new Error('Failed to get assignment details from Classroom');
        }
    }

    // Transform Classroom assignment to our format
    transformAssignment(classroomAssignment, course) {
        return {
            platformId: classroomAssignment.id,
            title: classroomAssignment.title,
            description: classroomAssignment.description || '',
            dueDate: classroomAssignment.dueDate ? 
                new Date(
                    classroomAssignment.dueDate.year,
                    classroomAssignment.dueDate.month - 1,
                    classroomAssignment.dueDate.day,
                    classroomAssignment.dueTime?.hours || 23,
                    classroomAssignment.dueTime?.minutes || 59
                ) : null,
            assignedDate: new Date(classroomAssignment.creationTime),
            platform: 'classroom',
            platformUrl: classroomAssignment.alternateLink,
            course: {
                name: course.name,
                code: course.section || course.name,
                instructor: course.ownerId,
                subject: course.name.split(' ')[0] || 'General'
            },
            grading: {
                maxPoints: classroomAssignment.maxPoints || 100,
                gradingScheme: 'points'
            },
            attachments: classroomAssignment.materials?.map(material => ({
                name: material.driveFile?.driveFile?.title || material.link?.title || 'Attachment',
                url: material.driveFile?.driveFile?.alternateLink || material.link?.url,
                type: material.driveFile ? 'file' : 'link'
            })) || [],
            lastSynced: new Date()
        };
    }

    // Sync assignments for a user
    async syncUserAssignments(userId) {
        try {
            const user = await User.findById(userId);
            if (!user.platforms.classroom.connected) {
                throw new Error('Google Classroom not connected for this user');
            }

            let accessToken = user.platforms.classroom.accessToken;

            // Check if token needs refresh
            try {
                await this.getUserProfile(accessToken);
            } catch (error) {
                if (error.message.includes('invalid_grant') || error.message.includes('unauthorized')) {
                    // Token expired, refresh it
                    const tokenData = await this.refreshToken(user.platforms.classroom.refreshToken);
                    accessToken = tokenData.access_token;

                    // Update user with new tokens
                    user.platforms.classroom.accessToken = accessToken;
                    if (tokenData.refresh_token) {
                        user.platforms.classroom.refreshToken = tokenData.refresh_token;
                    }
                    await user.save();
                }
            }

            // Fetch assignments from Classroom
            const classroomAssignments = await this.fetchAssignments(accessToken);
            let syncedCount = 0;

            for (const assignmentData of classroomAssignments) {
                // Skip assignments without due dates (optional assignments)
                if (!assignmentData.dueDate) continue;

                // Check if assignment already exists
                const existingAssignment = await Assignment.findOne({
                    userId,
                    platformId: assignmentData.platformId,
                    platform: 'classroom'
                });

                if (existingAssignment) {
                    // Update existing assignment
                    Object.assign(existingAssignment, assignmentData);
                    await existingAssignment.save();
                } else {
                    // Create new assignment
                    await Assignment.create({
                        userId,
                        ...assignmentData
                    });
                }
                syncedCount++;
            }

            // Update last sync time
            user.platforms.classroom.lastSync = new Date();
            await user.save();

            return {
                success: true,
                syncedCount,
                message: `Synced ${syncedCount} assignments from Google Classroom`
            };

        } catch (error) {
            console.error('Classroom sync error:', error.message);
            throw error;
        }
    }
}

export default ClassroomService;
