import User from '../models/User.js';

class GoogleClassroomService {
    constructor() {
        this.apiBaseUrl = 'https://classroom.googleapis.com/v1';
    }

    /**
     * Get access token for user (refresh if needed)
     */
    async getAccessToken(userId) {
        const user = await User.findById(userId).select('+platformTokens');
        const googleTokens = user.platformTokens?.google;

        if (!googleTokens || !googleTokens.access_token) {
            throw new Error('Google Classroom not connected');
        }

        // Check if token is expired
        if (googleTokens.expires_at && new Date() >= googleTokens.expires_at) {
            if (!googleTokens.refresh_token) {
                throw new Error('Token expired and no refresh token available');
            }
            
            // Refresh the token
            await this.refreshAccessToken(userId, googleTokens.refresh_token);
            
            // Get updated tokens
            const updatedUser = await User.findById(userId).select('+platformTokens');
            return updatedUser.platformTokens.google.access_token;
        }

        return googleTokens.access_token;
    }

    /**
     * Refresh access token
     */
    async refreshAccessToken(userId, refreshToken) {
        const response = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: new URLSearchParams({
                client_id: process.env.GOOGLE_CLIENT_ID,
                client_secret: process.env.GOOGLE_CLIENT_SECRET,
                refresh_token: refreshToken,
                grant_type: 'refresh_token'
            })
        });

        if (!response.ok) {
            throw new Error('Failed to refresh Google token');
        }

        const tokens = await response.json();

        // Update user tokens
        await User.findByIdAndUpdate(userId, {
            $set: {
                'platformTokens.google.access_token': tokens.access_token,
                'platformTokens.google.expires_at': new Date(Date.now() + (tokens.expires_in * 1000)),
                'platformTokens.google.refreshed_at': new Date()
            }
        });
    }

    /**
     * Make authenticated API request
     */
    async makeApiRequest(userId, endpoint, options = {}) {
        const accessToken = await this.getAccessToken(userId);
        
        const response = await fetch(`${this.apiBaseUrl}${endpoint}`, {
            ...options,
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Accept': 'application/json',
                ...options.headers
            }
        });

        if (!response.ok) {
            const errorData = await response.text();
            throw new Error(`Google Classroom API error: ${response.status} ${errorData}`);
        }

        return await response.json();
    }

    /**
     * Get user's courses
     */
    async getCourses(userId) {
        try {
            const data = await this.makeApiRequest(userId, '/courses', {
                method: 'GET'
            });

            return data.courses || [];
        } catch (error) {
            console.error('Error fetching Google Classroom courses:', error);
            throw error;
        }
    }

    /**
     * Get course assignments (coursework)
     */
    async getCourseAssignments(userId, courseId) {
        try {
            const data = await this.makeApiRequest(userId, `/courses/${courseId}/courseWork`, {
                method: 'GET'
            });

            return data.courseWork || [];
        } catch (error) {
            console.error(`Error fetching assignments for course ${courseId}:`, error);
            throw error;
        }
    }

    /**
     * Get all assignments from all courses
     */
    async getAllAssignments(userId) {
        try {
            const courses = await this.getCourses(userId);
            const assignments = [];

            for (const course of courses) {
                try {
                    const courseAssignments = await this.getCourseAssignments(userId, course.id);
                    
                    // Add course context to each assignment
                    const assignmentsWithContext = courseAssignments.map(assignment => ({
                        ...assignment,
                        courseId: course.id,
                        courseName: course.name,
                        courseSection: course.section,
                        instructorName: course.ownerId // This could be enhanced to get actual teacher name
                    }));

                    assignments.push(...assignmentsWithContext);
                } catch (error) {
                    console.error(`Error fetching assignments for course ${course.name}:`, error);
                    // Continue with other courses even if one fails
                }
            }

            return assignments;
        } catch (error) {
            console.error('Error fetching all Google Classroom assignments:', error);
            throw error;
        }
    }

    /**
     * Get assignment submissions for a specific assignment
     */
    async getAssignmentSubmissions(userId, courseId, assignmentId) {
        try {
            const data = await this.makeApiRequest(userId, 
                `/courses/${courseId}/courseWork/${assignmentId}/studentSubmissions`, {
                method: 'GET'
            });

            return data.studentSubmissions || [];
        } catch (error) {
            console.error(`Error fetching submissions for assignment ${assignmentId}:`, error);
            throw error;
        }
    }

    /**
     * Get user's own submission for an assignment
     */
    async getUserSubmission(userId, courseId, assignmentId) {
        try {
            const submissions = await this.getAssignmentSubmissions(userId, courseId, assignmentId);
            
            // Get user info to match submission
            const user = await User.findById(userId).select('platformTokens');
            const userEmail = user.platformTokens?.google?.userInfo?.email;
            
            if (!userEmail) {
                return null;
            }

            // Find user's submission
            const userSubmission = submissions.find(submission => 
                submission.userId === user.platformTokens.google.userInfo.id
            );

            return userSubmission || null;
        } catch (error) {
            console.error(`Error fetching user submission for assignment ${assignmentId}:`, error);
            return null;
        }
    }

    /**
     * Transform Google Classroom assignment to universal format
     */
    transformAssignment(assignment) {
        return {
            sourceId: assignment.id,
            title: assignment.title || 'Untitled Assignment',
            description: assignment.description || '',
            dueDate: assignment.dueDate ? this.parseGoogleDate(assignment.dueDate, assignment.dueTime) : null,
            dueTime: assignment.dueTime ? this.parseGoogleTime(assignment.dueTime) : null,
            courseId: assignment.courseId,
            courseName: assignment.courseName || 'Unknown Course',
            courseSection: assignment.courseSection,
            instructorName: assignment.instructorName || 'Unknown Instructor',
            assignmentType: this.determineAssignmentType(assignment.workType),
            maxPoints: assignment.maxPoints || null,
            submissionTypes: this.parseSubmissionTypes(assignment.submissionModification),
            materials: assignment.materials || [],
            alternateLink: assignment.alternateLink,
            state: assignment.state,
            platform: 'classroom',
            creationTime: assignment.creationTime ? new Date(assignment.creationTime) : new Date(),
            updateTime: assignment.updateTime ? new Date(assignment.updateTime) : new Date()
        };
    }

    /**
     * Parse Google date format
     */
    parseGoogleDate(dateObj, timeObj = null) {
        if (!dateObj) return null;
        
        const date = new Date(dateObj.year, dateObj.month - 1, dateObj.day);
        
        if (timeObj) {
            date.setHours(timeObj.hours || 0, timeObj.minutes || 0, 0, 0);
        }
        
        return date;
    }

    /**
     * Parse Google time format
     */
    parseGoogleTime(timeObj) {
        if (!timeObj) return null;
        
        const hours = timeObj.hours || 0;
        const minutes = timeObj.minutes || 0;
        
        return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
    }

    /**
     * Determine assignment type from work type
     */
    determineAssignmentType(workType) {
        if (!workType) return 'assignment';
        
        switch (workType) {
            case 'ASSIGNMENT':
                return 'assignment';
            case 'SHORT_ANSWER_QUESTION':
            case 'MULTIPLE_CHOICE_QUESTION':
                return 'quiz';
            default:
                return 'assignment';
        }
    }

    /**
     * Parse submission types
     */
    parseSubmissionTypes(submissionModification) {
        if (!submissionModification) return [];
        
        return submissionModification.submissionTypes || [];
    }

    /**
     * Test connection to Google Classroom
     */
    async testConnection(userId) {
        try {
            const courses = await this.getCourses(userId);
            
            return {
                success: true,
                message: 'Google Classroom connection successful',
                coursesFound: courses.length
            };
        } catch (error) {
            return {
                success: false,
                message: error.message,
                error: error
            };
        }
    }
}

export default new GoogleClassroomService();
