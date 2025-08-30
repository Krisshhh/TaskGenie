import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

import connectDB from './config/database.js';
import authRoutes from './routes/auth.js';
import oauthRoutes from './routes/oauth.js';
import assignmentRoutes from './routes/assignments.js';
import platformRoutes from './routes/platforms.js';
import userRoutes from './routes/users.js';
import notificationRoutes from './routes/notifications.js';
import analyticsRoutes from './routes/analytics.js';
import platformIntegrationRoutes from './routes/platformIntegration.js';
import { errorHandler } from './middleware/errorHandler.js';

// Import services
import SyncService from './services/syncService.js';

// Load environment variables
dotenv.config();

// Get current directory path (ES modules)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// Connect to MongoDB
connectDB();

// Security middleware
app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }
}));

// Rate limiting
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // limit each IP to 100 requests per windowMs
    message: 'Too many requests from this IP, please try again later.'
});
app.use('/api/', limiter);

// CORS configuration
app.use(cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5000',
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));

// Session configuration
app.use(session({
    secret: process.env.SESSION_SECRET || 'your-session-secret-change-in-production',
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
        mongoUrl: process.env.MONGODB_URI,
        touchAfter: 24 * 3600 // lazy session update
    }),
    cookie: {
        secure: process.env.NODE_ENV === 'production', // HTTPS only in production
        httpOnly: true, // Prevent XSS attacks
        maxAge: null // Default: Session expires when browser closes (will be set dynamically)
    },
    name: 'sessionId' // Custom session cookie name
}));

// Custom logging middleware for debugging API routes only
app.use((req, res, next) => {
    // Only log API routes, ignore static files, favicon, etc.
    if (req.originalUrl.startsWith('/api/')) {
        console.log(`\n� ${req.method} ${req.originalUrl}`);
        if (req.body && Object.keys(req.body).length > 0) {
            console.log(`� Body:`, req.body);
        }
        
        // Log response for API routes only
        const originalSend = res.send;
        res.send = function(body) {
            console.log(`📤 Response [${res.statusCode}]:`, JSON.parse(body || '{}'));
            return originalSend.call(this, body);
        };
    }
    
    next();
});

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Logging - DISABLED to reduce console noise
// if (process.env.NODE_ENV === 'development') {
//     app.use(morgan('dev'));
// }

// Health check route
app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'success',
        message: 'Server is running!',
        timestamp: new Date().toISOString(),
        environment: process.env.NODE_ENV
    });
});

// Serve static files from public directory
app.use(express.static(path.join(__dirname, 'public')));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/auth', oauthRoutes);
app.use('/api/assignments', assignmentRoutes);
app.use('/api/platforms', platformRoutes);
app.use('/api/users', userRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/platform-integration', platformIntegrationRoutes);

// Initialize background services
const syncService = new SyncService();

// Start background services after server is ready
const initializeServices = async () => {
    try {
        await syncService.initialize();
        console.log('🔄 Background services initialized');
    } catch (error) {
        console.error('❌ Failed to initialize background services:', error.message);
    }
};

// Service health endpoint
app.get('/api/services/health', async (req, res) => {
    try {
        const healthStatus = await syncService.healthCheck();
        res.status(healthStatus.status === 'healthy' ? 200 : 503).json(healthStatus);
    } catch (error) {
        res.status(503).json({
            status: 'unhealthy',
            error: error.message
        });
    }
});

// Manual sync endpoint (for testing)
app.post('/api/services/sync/:userId', async (req, res) => {
    const { userId } = req.params;
    try {
        const result = await syncService.triggerUserSync(userId);
        res.status(200).json({
            status: 'success',
            message: 'Sync triggered successfully',
            data: result
        });
    } catch (error) {
        res.status(500).json({
            status: 'error',
            message: 'Sync failed',
            error: error.message
        });
    }
});

// Serve index.html for all non-API routes (SPA support)
app.get('*', (req, res) => {
    // Skip API routes
    if (req.path.startsWith('/api/')) {
        return res.status(404).json({
            status: 'error',
            message: `Route ${req.originalUrl} not found`
        });
    }
    
    // Serve index.html for all other routes
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Global error handler
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

const server = app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT} in ${process.env.NODE_ENV} mode`);
    console.log(`📊 Health check: http://localhost:${PORT}/health`);
    console.log(`🌐 Application URL: http://localhost:${PORT}`);
    console.log(`🔗 API Base URL: http://localhost:${PORT}/api`);
    console.log(`📱 Open http://localhost:${PORT} in your browser to access the app`);
    
    // Initialize services after server starts
    initializeServices();
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err, promise) => {
    console.log(`❌ Unhandled Rejection: ${err.message}`);
    server.close(() => {
        syncService.stopAllJobs();
        process.exit(1);
    });
});

// Handle SIGTERM for graceful shutdown
process.on('SIGTERM', () => {
    console.log('🛑 SIGTERM received. Shutting down gracefully...');
    server.close(() => {
        syncService.stopAllJobs();
        console.log('✅ Process terminated');
    });
});

export default app;
