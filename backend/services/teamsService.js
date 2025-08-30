import axios from 'axios';
import Assignment from '../models/Assignment.js';
import User from '../models/User.js';

class TeamsService {
    constructor() {
        this.graphBaseUrl = 'https://graph.microsoft.com/v1.0';
        this.authUrl = 'https://login.microsoftonline.com/common/oauth2/v2.0';
    }

    // Generate OAuth URL for Teams connection
    getAuthUrl(redirectUri, state) {
        const params = new URLSearchParams({
            client_id: process.env.TEAMS_CLIENT_ID,
            response_type: 'code',
            redirect_uri: redirectUri,
            scope: 'https://graph.microsoft.com/EduAssignments.Read https://graph.microsoft.com/EduRoster.Read https://graph.microsoft.com/User.Read offline_access',
            state: state,
            response_mode: 'query'
        });

        return `${this.authUrl}/authorize?${params.toString()}`;
    }

    // Exchange authorization code for access token
    async exchangeCodeForToken(code, redirectUri) {
        try {
            const response = await axios.post(`${this.authUrl}/token`, new URLSearchParams({
                client_id: process.env.TEAMS_CLIENT_ID,
                client_secret: process.env.TEAMS_CLIENT_SECRET,
                code: code,
                grant_type: 'authorization_code',
                redirect_uri: redirectUri
            }), {
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded'
                }
            });

            return response.data;
        } catch (error) {
            console.error('Teams token exchange error:', error.response?.data || error.message);
            throw new Error('Failed to exchange authorization code for token');
        }
    }

    // Refresh access token using refresh token
    async refreshToken(refreshToken) {
        try {
            const response = await axios.post(`${this.authUrl}/token`, new URLSearchParams({
                client_id: process.env.TEAMS_CLIENT_ID,
                client_secret: process.env.TEAMS_CLIENT_SECRET,
                refresh_token: refreshToken,
                grant_type: 'refresh_token'
            }), {
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded'
                }
            });

            return response.data;
        } catch (error) {
            console.error('Teams token refresh error:', error.response?.data || error.message);
            throw new Error('Failed to refresh Teams token');
        }
    }

    // Get user profile from Teams
    async getUserProfile(accessToken) {
        try {
            const response = await axios.get(`${this.graphBaseUrl}/me`, {
                headers: {
                    'Authorization': `Bearer ${accessToken}`
                }
            });

            return response.data;
        } catch (error) {
            console.error('Teams user profile error:', error.response?.data || error.message);
            throw new Error('Failed to get user profile from Teams');
        }
    }

    // Fetch assignments from Teams
    async fetchAssignments(accessToken) {
        try {
            const response = await axios.get(`${this.graphBaseUrl}/education/me/assignments`, {
                headers: {
                    'Authorization': `Bearer ${accessToken}`
                }
            });

            return response.data.value.map(this.transformAssignment);
        } catch (error) {
            console.error('Teams assignments fetch error:', error.response?.data || error.message);
            throw new Error('Failed to fetch assignments from Teams');
        }
    }

    // Get assignment details
    async getAssignmentDetails(accessToken, assignmentId) {
        try {
            const [assignment, resources, submission] = await Promise.all([
                axios.get(`${this.graphBaseUrl}/education/assignments/${assignmentId}`, {
                    headers: { 'Authorization': `Bearer ${accessToken}` }
                }),
                axios.get(`${this.graphBaseUrl}/education/assignments/${assignmentId}/resources`, {
                    headers: { 'Authorization': `Bearer ${accessToken}` }
                }),
                axios.get(`${this.graphBaseUrl}/education/me/assignments/${assignmentId}/submissions`, {
                    headers: { 'Authorization': `Bearer ${accessToken}` }
                })
            ]);

            return {
                assignment: this.transformAssignment(assignment.data),
                resources: resources.data.value,
                submission: submission.data.value[0] || null
            };
        } catch (error) {
            console.error('Teams assignment details error:', error.response?.data || error.message);
            throw new Error('Failed to get assignment details from Teams');
        }
    }

    // Get class information
    async getClassInfo(accessToken, classId) {
        try {
            const [classData, teachers] = await Promise.all([
                axios.get(`${this.graphBaseUrl}/education/classes/${classId}`, {
                    headers: { 'Authorization': `Bearer ${accessToken}` }
                }),
                axios.get(`${this.graphBaseUrl}/education/classes/${classId}/teachers`, {
                    headers: { 'Authorization': `Bearer ${accessToken}` }
                })
            ]);

            return {
                ...classData.data,
                teachers: teachers.data.value
            };
        } catch (error) {
            console.error('Teams class info error:', error.response?.data || error.message);
            throw new Error('Failed to get class information from Teams');
        }
    }

    // Transform Teams assignment to our format
    transformAssignment(teamsAssignment) {
        return {
            platformId: teamsAssignment.id,
            title: teamsAssignment.displayName,
            description: teamsAssignment.instructions || '',
            dueDate: new Date(teamsAssignment.dueDateTime),
            assignedDate: new Date(teamsAssignment.assignedDateTime),
            platform: 'teams',
            platformUrl: teamsAssignment.webUrl,
            course: {
                name: teamsAssignment.classDisplayName || 'Unknown Course',
                code: teamsAssignment.classExternalId,
                subject: teamsAssignment.classDisplayName?.split(' ')[0] || 'General'
            },
            grading: {
                maxPoints: teamsAssignment.grading?.maxPoints || 100,
                gradingScheme: teamsAssignment.grading?.gradingScheme || 'points'
            },
            allowLateSubmission: teamsAssignment.allowLateSubmissions || false,
            lastSynced: new Date()
        };
    }

    // Sync assignments for a user
    async syncUserAssignments(userId) {
        try {
            const user = await User.findById(userId);
            if (!user.platforms.teams.connected) {
                throw new Error('Teams not connected for this user');
            }

            let accessToken = user.platforms.teams.accessToken;

            // Check if token needs refresh
            try {
                await this.getUserProfile(accessToken);
            } catch (error) {
                if (error.response?.status === 401) {
                    // Token expired, refresh it
                    const tokenData = await this.refreshToken(user.platforms.teams.refreshToken);
                    accessToken = tokenData.access_token;

                    // Update user with new tokens
                    user.platforms.teams.accessToken = accessToken;
                    if (tokenData.refresh_token) {
                        user.platforms.teams.refreshToken = tokenData.refresh_token;
                    }
                    await user.save();
                }
            }

            // Fetch assignments from Teams
            const teamsAssignments = await this.fetchAssignments(accessToken);
            let syncedCount = 0;

            for (const assignmentData of teamsAssignments) {
                // Check if assignment already exists
                const existingAssignment = await Assignment.findOne({
                    userId,
                    platformId: assignmentData.platformId,
                    platform: 'teams'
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
            user.platforms.teams.lastSync = new Date();
            await user.save();

            return {
                success: true,
                syncedCount,
                message: `Synced ${syncedCount} assignments from Teams`
            };

        } catch (error) {
            console.error('Teams sync error:', error.message);
            throw error;
        }
    }
}

export default TeamsService;
