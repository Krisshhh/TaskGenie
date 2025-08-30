import User from '../models/User.js';

class MicrosoftTeamsService {
    constructor() {
        this.apiBaseUrl = 'https://graph.microsoft.com/v1.0';
        this.betaApiBaseUrl = 'https://graph.microsoft.com/beta';
    }

    /**
     * Get access token for user (refresh if needed)
     */
    async getAccessToken(userId) {
        const user = await User.findById(userId).select('+platformTokens');
        const microsoftTokens = user.platformTokens?.microsoft;

        if (!microsoftTokens || !microsoftTokens.access_token) {
            throw new Error('Microsoft Teams not connected');
        }

        // Check if token is expired
        if (microsoftTokens.expires_at && new Date() >= microsoftTokens.expires_at) {
            if (!microsoftTokens.refresh_token) {
                throw new Error('Token expired and no refresh token available');
            }
            
            // Refresh the token
            await this.refreshAccessToken(userId, microsoftTokens.refresh_token);
            
            // Get updated tokens
            const updatedUser = await User.findById(userId).select('+platformTokens');
            return updatedUser.platformTokens.microsoft.access_token;
        }

        return microsoftTokens.access_token;
    }

    /**
     * Refresh access token
     */
    async refreshAccessToken(userId, refreshToken) {
        const response = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: new URLSearchParams({
                client_id: process.env.TEAMS_CLIENT_ID,
                client_secret: process.env.TEAMS_CLIENT_SECRET,
                refresh_token: refreshToken,
                grant_type: 'refresh_token'
            })
        });

        if (!response.ok) {
            throw new Error('Failed to refresh Microsoft token');
        }

        const tokens = await response.json();

        // Update user tokens
        await User.findByIdAndUpdate(userId, {
            $set: {
                'platformTokens.microsoft.access_token': tokens.access_token,
                'platformTokens.microsoft.expires_at': new Date(Date.now() + (tokens.expires_in * 1000)),
                'platformTokens.microsoft.refreshed_at': new Date()
            }
        });
    }

    /**
     * Make authenticated API request
     */
    async makeApiRequest(userId, endpoint, options = {}, useBeta = false) {
        const accessToken = await this.getAccessToken(userId);
        const baseUrl = useBeta ? this.betaApiBaseUrl : this.apiBaseUrl;
        
        const response = await fetch(`${baseUrl}${endpoint}`, {
            ...options,
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Accept': 'application/json',
                ...options.headers
            }
        });

        if (!response.ok) {
            const errorData = await response.text();
            throw new Error(`Microsoft Graph API error: ${response.status} ${errorData}`);
        }

        return await response.json();
    }

    /**
     * Get user's classes (teams/groups with education license)
     */
    async getClasses(userId) {
        try {
            // Get all groups where user is a member and has education context
            const data = await this.makeApiRequest(userId, '/me/memberOf/microsoft.graph.group', {
                method: 'GET'
            });

            // Filter for education/class groups
            const educationGroups = data.value.filter(group => 
                group.groupTypes && 
                (group.groupTypes.includes('Unified') || group.mailEnabled)
            );

            return educationGroups;
        } catch (error) {
            console.error('Error fetching Microsoft Teams classes:', error);
            throw error;
        }
    }

    /**
     * Get assignments for a specific class
     */
    async getClassAssignments(userId, classId) {
        try {
            // Use beta API for education assignments
            const data = await this.makeApiRequest(userId, 
                `/education/classes/${classId}/assignments`, {
                method: 'GET'
            }, true);

            return data.value || [];
        } catch (error) {
            console.error(`Error fetching assignments for class ${classId}:`, error);
            // If education API fails, try general approach
            return await this.getClassAssignmentsAlternative(userId, classId);
        }
    }

    /**
     * Alternative method to get assignments (through channels/files)
     */
    async getClassAssignmentsAlternative(userId, classId) {
        try {
            // Get team channels
            const channelsData = await this.makeApiRequest(userId, `/teams/${classId}/channels`, {
                method: 'GET'
            });

            const assignments = [];
            
            for (const channel of channelsData.value) {
                try {
                    // Get files in channel that might be assignments
                    const filesData = await this.makeApiRequest(userId, 
                        `/teams/${classId}/channels/${channel.id}/filesFolder/children`, {
                        method: 'GET'
                    });

                    // Look for assignment-like files
                    const assignmentFiles = filesData.value.filter(file => 
                        file.name && (
                            file.name.toLowerCase().includes('assignment') ||
                            file.name.toLowerCase().includes('homework') ||
                            file.name.toLowerCase().includes('task')
                        )
                    );

                    assignments.push(...assignmentFiles.map(file => ({
                        id: file.id,
                        name: file.name,
                        createdDateTime: file.createdDateTime,
                        lastModifiedDateTime: file.lastModifiedDateTime,
                        webUrl: file.webUrl,
                        channelId: channel.id,
                        channelName: channel.displayName,
                        type: 'file'
                    })));

                } catch (error) {
                    console.error(`Error fetching files for channel ${channel.displayName}:`, error);
                }
            }

            return assignments;
        } catch (error) {
            console.error('Error in alternative assignment fetch:', error);
            return [];
        }
    }

    /**
     * Get all assignments from all classes with detailed status
     */
    async getAllAssignments(userId) {
        try {
            const classes = await this.getClasses(userId);
            const allAssignments = [];

            for (const classGroup of classes) {
                try {
                    const classAssignments = await this.getClassAssignments(userId, classGroup.id);
                    
                    // Process each assignment and determine its status
                    for (const assignment of classAssignments) {
                        const enrichedAssignment = {
                            ...assignment,
                            classId: classGroup.id,
                            className: classGroup.displayName,
                            classDescription: classGroup.description,
                            classEmail: classGroup.mail,
                            status: await this.determineAssignmentStatus(userId, classGroup.id, assignment),
                            submissionStatus: await this.getUserSubmissionStatus(userId, classGroup.id, assignment.id)
                        };
                        
                        allAssignments.push(enrichedAssignment);
                    }
                } catch (error) {
                    console.error(`Error fetching assignments for class ${classGroup.displayName}:`, error);
                    // Continue with other classes even if one fails
                }
            }

            // Sort assignments by due date (upcoming first, then overdue)
            allAssignments.sort((a, b) => {
                const dateA = new Date(a.dueDateTime || a.createdDateTime);
                const dateB = new Date(b.dueDateTime || b.createdDateTime);
                return dateA - dateB;
            });

            return allAssignments;
        } catch (error) {
            console.error('Error fetching all Microsoft Teams assignments:', error);
            throw error;
        }
    }

    /**
     * Determine assignment status (upcoming, completed, overdue, missing)
     */
    async determineAssignmentStatus(userId, classId, assignment) {
        try {
            const now = new Date();
            const dueDate = assignment.dueDateTime ? new Date(assignment.dueDateTime) : null;
            
            // Check if user has submitted
            const userSubmission = await this.getUserSubmission(userId, classId, assignment.id);
            
            if (userSubmission) {
                if (userSubmission.status === 'submitted' || userSubmission.status === 'returned') {
                    return 'completed';
                }
            }
            
            // Check due dates for pending assignments
            if (dueDate) {
                if (now > dueDate) {
                    return 'overdue';
                } else {
                    return 'upcoming';
                }
            }
            
            return 'upcoming'; // Default for assignments without due dates
        } catch (error) {
            console.error('Error determining assignment status:', error);
            return 'unknown';
        }
    }

    /**
     * Get detailed submission status for user
     */
    async getUserSubmissionStatus(userId, classId, assignmentId) {
        try {
            const submission = await this.getUserSubmission(userId, classId, assignmentId);
            
            if (!submission) {
                return {
                    submitted: false,
                    status: 'not_submitted',
                    submittedDate: null,
                    grade: null
                };
            }
            
            return {
                submitted: true,
                status: submission.status,
                submittedDate: submission.submittedDateTime,
                grade: submission.grade,
                feedback: submission.feedback,
                late: submission.excusedDateTime ? false : (submission.submittedDateTime && submission.assignment?.dueDateTime) ? 
                      new Date(submission.submittedDateTime) > new Date(submission.assignment.dueDateTime) : false
            };
        } catch (error) {
            console.error('Error getting user submission status:', error);
            return {
                submitted: false,
                status: 'error',
                submittedDate: null,
                grade: null
            };
        }
    }

    /**
     * Get assignment submissions for a specific assignment
     */
    async getAssignmentSubmissions(userId, classId, assignmentId) {
        try {
            const data = await this.makeApiRequest(userId, 
                `/education/classes/${classId}/assignments/${assignmentId}/submissions`, {
                method: 'GET'
            }, true);

            return data.value || [];
        } catch (error) {
            console.error(`Error fetching submissions for assignment ${assignmentId}:`, error);
            return [];
        }
    }

    /**
     * Get user's own submission for an assignment
     */
    async getUserSubmission(userId, classId, assignmentId) {
        try {
            const submissions = await this.getAssignmentSubmissions(userId, classId, assignmentId);
            
            // Get user info to match submission
            const user = await User.findById(userId).select('platformTokens');
            const userEmail = user.platformTokens?.microsoft?.userInfo?.email;
            
            if (!userEmail) {
                return null;
            }

            // Find user's submission
            const userSubmission = submissions.find(submission => 
                submission.submittedBy?.user?.id === user.platformTokens.microsoft.userInfo.id
            );

            return userSubmission || null;
        } catch (error) {
            console.error(`Error fetching user submission for assignment ${assignmentId}:`, error);
            return null;
        }
    }

    /**
     * Transform Microsoft Teams assignment to universal format
     */
    transformAssignment(assignment) {
        return {
            sourceId: assignment.id,
            title: assignment.displayName || assignment.name || 'Untitled Assignment',
            description: assignment.instructions?.content || assignment.description || '',
            dueDate: assignment.dueDateTime ? new Date(assignment.dueDateTime) : null,
            dueTime: assignment.dueDateTime ? new Date(assignment.dueDateTime).toTimeString().slice(0, 5) : null,
            courseId: assignment.classId,
            courseName: assignment.className || 'Unknown Class',
            courseDescription: assignment.classDescription,
            instructorName: assignment.createdBy?.user?.displayName || 'Unknown Instructor',
            assignmentType: this.determineAssignmentType(assignment),
            maxPoints: assignment.grading?.maxPoints || null,
            submissionTypes: this.parseSubmissionTypes(assignment),
            resources: assignment.resources || [],
            webUrl: assignment.webUrl,
            status: assignment.status || 'pending', // Use determined status or default to pending
            platform: 'teams',
            creationTime: assignment.createdDateTime ? new Date(assignment.createdDateTime) : new Date(),
            updateTime: assignment.lastModifiedDateTime ? new Date(assignment.lastModifiedDateTime) : new Date(),
            allowLateSubmissions: assignment.allowLateSubmissions,
            allowStudentsToAddResources: assignment.allowStudentsToAddResources,
            // Additional status information
            submissionStatus: assignment.submissionStatus || {
                submitted: false,
                status: 'not_submitted',
                submittedDate: null,
                grade: null
            },
            isOverdue: assignment.dueDateTime ? new Date() > new Date(assignment.dueDateTime) && assignment.status !== 'completed' : false,
            isCompleted: assignment.status === 'completed',
            isUpcoming: assignment.dueDateTime ? new Date() < new Date(assignment.dueDateTime) && assignment.status !== 'completed' : true
        };
    }

    /**
     * Determine assignment type
     */
    determineAssignmentType(assignment) {
        if (assignment.grading && assignment.grading['@odata.type']) {
            const gradingType = assignment.grading['@odata.type'];
            
            if (gradingType.includes('rubric')) {
                return 'project';
            } else if (gradingType.includes('points')) {
                return 'assignment';
            }
        }
        
        if (assignment.displayName || assignment.name) {
            const name = (assignment.displayName || assignment.name).toLowerCase();
            
            if (name.includes('quiz') || name.includes('test')) {
                return 'quiz';
            } else if (name.includes('exam')) {
                return 'exam';
            } else if (name.includes('project')) {
                return 'project';
            }
        }
        
        return 'assignment';
    }

    /**
     * Parse submission types
     */
    parseSubmissionTypes(assignment) {
        const types = [];
        
        if (assignment.submissions) {
            types.push('online_upload');
        }
        
        if (assignment.resources && assignment.resources.length > 0) {
            types.push('external_tool');
        }
        
        return types.length > 0 ? types : ['online_upload'];
    }

    /**
     * Test connection to Microsoft Teams
     */
    async testConnection(userId) {
        try {
            const classes = await this.getClasses(userId);
            
            return {
                success: true,
                message: 'Microsoft Teams connection successful',
                classesFound: classes.length
            };
        } catch (error) {
            return {
                success: false,
                message: error.message,
                error: error
            };
        }
    }

    /**
     * Get user profile info
     */
    async getUserProfile(userId) {
        try {
            const profile = await this.makeApiRequest(userId, '/me', {
                method: 'GET'
            });
            
            return profile;
        } catch (error) {
            console.error('Error fetching user profile:', error);
            throw error;
        }
    }
}

export default new MicrosoftTeamsService();
