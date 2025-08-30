// API configuration and utilities
class APIClient {
    constructor() {
        // Use relative URLs since frontend and backend are on same server
        this.baseURL = '/api';
        this.isLoggedIn = false;
        this.checkAuthStatus();
    }

    // Check if user is authenticated (session-based)
    async checkAuthStatus() {
        try {
            const response = await fetch('/api/auth/me', {
                method: 'GET',
                credentials: 'include',
                headers: {
                    'Content-Type': 'application/json',
                }
            });
            this.isLoggedIn = response.ok;
            return this.isLoggedIn;
        } catch (error) {
            this.isLoggedIn = false;
            return false;
        }
    }

    // Get headers for requests
    getHeaders() {
        return {
            'Content-Type': 'application/json',
        };
    }

    // Generic API request method
    async request(endpoint, options = {}) {
        const url = `${this.baseURL}${endpoint}`;
        const config = {
            credentials: 'include', // Include cookies for session-based auth
            headers: this.getHeaders(),
            ...options,
        };

        console.log('API Request:', { url, method: config.method, body: config.body }); // Debug log

        try {
            const response = await fetch(url, config);
            
            console.log('API Response:', { 
                status: response.status, 
                statusText: response.statusText,
                url: response.url 
            }); // Debug log

            // Handle authentication errors
            if (response.status === 401) {
                this.isLoggedIn = false;
                // Redirect to login if not already there
                if (!window.location.pathname.includes('login.html')) {
                    window.location.href = '/login.html';
                }
                throw new Error('Authentication required');
            }

            let data;
            try {
                data = await response.json();
                console.log('API Response Data:', data); // Debug log
            } catch (jsonError) {
                console.error('Failed to parse JSON response:', jsonError);
                throw new Error(`Server returned ${response.status}: ${response.statusText}`);
            }

            if (!response.ok) {
                throw new Error(data.message || `API request failed with status ${response.status}`);
            }

            return data;
        } catch (error) {
            console.error('API Error Details:', error);
            throw error;
        }
    }

    // GET request
    async get(endpoint) {
        return this.request(endpoint, { method: 'GET' });
    }

    // POST request
    async post(endpoint, body) {
        return this.request(endpoint, {
            method: 'POST',
            body: JSON.stringify(body),
        });
    }

    // PUT request
    async put(endpoint, body) {
        return this.request(endpoint, {
            method: 'PUT',
            body: JSON.stringify(body),
        });
    }

    // DELETE request
    async delete(endpoint) {
        return this.request(endpoint, { method: 'DELETE' });
    }

    // Check if user is authenticated
    isAuthenticated() {
        return this.isLoggedIn;
    }

    // Clear authentication (session-based logout)
    async logout() {
        try {
            await this.post('/auth/logout');
        } catch (error) {
            console.warn('Logout API call failed:', error);
        }
        this.isLoggedIn = false;
    }
}

// Create global API instance
const api = new APIClient();

// Authentication API methods
const authAPI = {
    async register(userData) {
        const response = await api.post('/auth/register', userData);
        if (response.status === 'success') {
            api.isLoggedIn = true;
        }
        return response;
    },

    async login(credentials) {
        const response = await api.post('/auth/login', credentials);
        if (response.status === 'success') {
            api.isLoggedIn = true;
        }
        return response;
    },

    async logout() {
        await api.logout();
        window.location.href = '/login.html';
    },

    async getProfile() {
        return api.get('/auth/me');
    },

    async updateProfile(profileData) {
        return api.put('/auth/profile', profileData);
    },

    async changePassword(passwordData) {
        return api.put('/auth/change-password', passwordData);
    }
};

// Assignments API methods
const assignmentsAPI = {
    async getAll(params = {}) {
        const queryString = new URLSearchParams(params).toString();
        const endpoint = queryString ? `/assignments?${queryString}` : '/assignments';
        return api.get(endpoint);
    },

    async getById(id) {
        return api.get(`/assignments/${id}`);
    },

    async create(assignmentData) {
        return api.post('/assignments', assignmentData);
    },

    async update(id, assignmentData) {
        return api.put(`/assignments/${id}`, assignmentData);
    },

    async delete(id) {
        return api.delete(`/assignments/${id}`);
    },

    async markComplete(id, data = {}) {
        return api.put(`/assignments/${id}/complete`, data);
    },

    async getDueSoon(days = 7) {
        return api.get(`/assignments/due-soon?days=${days}`);
    },

    async getOverdue() {
        return api.get('/assignments/overdue');
    },

    async getStats() {
        return api.get('/assignments/stats');
    }
};

// Platforms API methods
const platformsAPI = {
    async getStatus() {
        return api.get('/platforms/status');
    },

    async connectTeams() {
        return api.post('/platforms/teams/connect');
    },

    async connectClassroom() {
        return api.post('/platforms/classroom/connect');
    },

    async disconnectPlatform(platform) {
        return api.post(`/platforms/${platform}/disconnect`);
    },

    async syncPlatform(platform) {
        return api.post(`/platforms/${platform}/sync`);
    }
};

// Users API methods
const usersAPI = {
    async getProfile() {
        return api.get('/users/profile');
    },

    async updateProfile(profileData) {
        return api.put('/users/profile', profileData);
    },

    async getStats() {
        return api.get('/users/stats');
    },

    async deleteAccount(passwordData) {
        return api.delete('/users/account', passwordData);
    }
};

// Export for use in other files
window.api = api;
window.authAPI = authAPI;
window.assignmentsAPI = assignmentsAPI;
window.platformsAPI = platformsAPI;
window.usersAPI = usersAPI;
