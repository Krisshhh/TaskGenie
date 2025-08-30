// OAuth Integration Test Script
// Run this to test the OAuth functionality

import fetch from 'node-fetch';

const BASE_URL = 'http://localhost:3000';

class OAuthTester {
    constructor() {
        this.cookies = '';
    }

    async testOAuthStatus() {
        console.log('🔍 Testing OAuth Status Endpoint...');
        
        try {
            const response = await fetch(`${BASE_URL}/api/auth/oauth/status`, {
                method: 'GET',
                headers: {
                    'Cookie': this.cookies
                }
            });

            const data = await response.json();
            console.log('✅ OAuth Status:', data);
            return data;
        } catch (error) {
            console.error('❌ OAuth Status Test Failed:', error.message);
            return null;
        }
    }

    async testOAuthInitiation(platform) {
        console.log(`🚀 Testing OAuth Initiation for ${platform}...`);
        
        try {
            const response = await fetch(`${BASE_URL}/api/auth/oauth/${platform}`, {
                method: 'GET',
                headers: {
                    'Cookie': this.cookies
                },
                redirect: 'manual'
            });

            if (response.status === 302 || response.status === 200) {
                const data = await response.json();
                console.log(`✅ OAuth Initiation for ${platform}:`, data);
                return data;
            } else {
                throw new Error(`HTTP ${response.status}`);
            }
        } catch (error) {
            console.error(`❌ OAuth Initiation Test Failed for ${platform}:`, error.message);
            return null;
        }
    }

    async testPlatformEndpoints() {
        console.log('🔧 Testing Platform-specific Endpoints...');

        const platforms = ['google', 'microsoft'];
        
        for (const platform of platforms) {
            console.log(`\n--- Testing ${platform} endpoints ---`);
            
            // Test connection endpoint
            try {
                const testResponse = await fetch(`${BASE_URL}/api/auth/oauth/${platform}/test`, {
                    method: 'GET',
                    headers: {
                        'Cookie': this.cookies
                    }
                });
                
                console.log(`🔗 ${platform} test connection:`, testResponse.status === 200 ? '✅' : '❌');
            } catch (error) {
                console.log(`🔗 ${platform} test connection: ❌ ${error.message}`);
            }

            // Test assignments endpoint
            try {
                const assignmentsResponse = await fetch(`${BASE_URL}/api/auth/oauth/${platform}/assignments`, {
                    method: 'GET',
                    headers: {
                        'Cookie': this.cookies
                    }
                });
                
                console.log(`📚 ${platform} assignments:`, assignmentsResponse.status === 200 ? '✅' : '❌');
            } catch (error) {
                console.log(`📚 ${platform} assignments: ❌ ${error.message}`);
            }

            // Test courses endpoint
            try {
                const coursesResponse = await fetch(`${BASE_URL}/api/auth/oauth/${platform}/courses`, {
                    method: 'GET',
                    headers: {
                        'Cookie': this.cookies
                    }
                });
                
                console.log(`🏫 ${platform} courses:`, coursesResponse.status === 200 ? '✅' : '❌');
            } catch (error) {
                console.log(`🏫 ${platform} courses: ❌ ${error.message}`);
            }
        }
    }

    async runFullTest() {
        console.log('🎯 Starting OAuth Integration Tests...\n');

        // Test OAuth status
        await this.testOAuthStatus();

        // Test OAuth initiation for both platforms
        await this.testOAuthInitiation('google');
        await this.testOAuthInitiation('microsoft');

        // Test platform endpoints
        await this.testPlatformEndpoints();

        console.log('\n🏁 OAuth Integration Tests Complete!');
        console.log('\n📝 Notes:');
        console.log('- Some tests may fail if OAuth tokens are not configured');
        console.log('- Connection tests require valid OAuth credentials');
        console.log('- Assignment/course fetching requires authenticated users');
        console.log('- For full testing, complete the OAuth flow in the browser first');
    }
}

// Environment check
function checkEnvironment() {
    console.log('🔍 Checking Environment Configuration...\n');
    
    const requiredEnvVars = [
        'GOOGLE_CLIENT_ID',
        'GOOGLE_CLIENT_SECRET',
        'TEAMS_CLIENT_ID',
        'TEAMS_CLIENT_SECRET',
        'MONGODB_URI',
        'SESSION_SECRET'
    ];

    const missing = requiredEnvVars.filter(envVar => !process.env[envVar]);
    
    if (missing.length > 0) {
        console.log('❌ Missing Environment Variables:');
        missing.forEach(envVar => console.log(`   - ${envVar}`));
        console.log('\n💡 Please check your .env file and OAuth_Setup_Guide.md');
        return false;
    }

    console.log('✅ All required environment variables are set');
    return true;
}

// Service availability check
async function checkServices() {
    console.log('🔍 Checking Service Availability...\n');
    
    try {
        const response = await fetch(`${BASE_URL}/health`);
        if (response.ok) {
            console.log('✅ Backend server is running');
            return true;
        }
    } catch (error) {
        console.log('❌ Backend server is not responding');
        console.log('💡 Make sure to run: npm run dev (in backend directory)');
        return false;
    }
    
    return false;
}

// Main execution
async function main() {
    console.log('🚀 Universal Assignment Tracker - OAuth Integration Test\n');
    
    // Check environment
    if (!checkEnvironment()) {
        process.exit(1);
    }
    
    // Check services
    if (!(await checkServices())) {
        process.exit(1);
    }
    
    // Run OAuth tests
    const tester = new OAuthTester();
    await tester.runFullTest();
}

// Run if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
    main().catch(console.error);
}

export default OAuthTester;
