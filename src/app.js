// src/app.js
const express = require('express');
const { createServer } = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');

const logger = require('./config/logger');
const redisClient = require('./config/redis');
const socketHandler = require('./handlers/socketHandler');
const { errorHandler, socketErrorHandler } = require('./middleware/errorHandler');
const { requestLogger, socketRequestLogger } = require('./middleware/requestLogger');
const { 
    rateLimiters, 
    securityHeaders, 
    sanitizeInput,
    mongoSanitize,
    xssClean,
    hpp
} = require('./middleware/securityMiddleware');

const app = express();
const httpServer = createServer(app);

// Security middleware
app.use(securityHeaders);
app.use(mongoSanitize);
app.use(xssClean);
app.use(hpp);

// Basic middleware
app.use(cors({
    origin: process.env.CORS_ORIGINS?.split(',') || '*',
    credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Request logging
app.use(requestLogger);

// Input sanitization
app.use(sanitizeInput);

// Rate limiting
app.use('/api/', rateLimiters.general);
app.use('/api/auth/', rateLimiters.auth);

// Health check
app.get('/health', async (req, res) => {
    try {
        const redisHealth = await redisClient.ping();
        res.json({
            status: 'healthy',
            timestamp: new Date().toISOString(),
            services: {
                redis: redisHealth === 'PONG' ? 'connected' : 'disconnected'
            }
        });
    } catch (error) {
        res.status(503).json({
            status: 'unhealthy',
            error: error.message
        });
    }
});

// API version info
app.get('/api/v1/info', (req, res) => {
    res.json({
        name: 'OSS WebSocket Server',
        version: process.env.npm_package_version || '1.0.0',
        environment: process.env.NODE_ENV,
        uptime: process.uptime()
    });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({
        success: false,
        error: {
            message: 'Route not found',
            path: req.originalUrl
        }
    });
});

// Socket.IO setup
const io = new Server(httpServer, {
    cors: {
        origin: process.env.CORS_ORIGINS?.split(',') || '*',
        credentials: true
    },
    path: process.env.SOCKET_IO_PATH || '/socket.io',
    maxHttpBufferSize: parseInt(process.env.MAX_HTTP_BUFFER_SIZE || 1e6),
    pingTimeout: parseInt(process.env.PING_TIMEOUT || 60000),
    pingInterval: parseInt(process.env.PING_INTERVAL || 25000),
    transports: ['websocket', 'polling']
});

// Socket middleware
io.use(socketRequestLogger);

// Initialize socket handlers
socketHandler(io);

// Error handling (must be last)
app.use(errorHandler);

// Export for testing
module.exports = httpServer;
module.exports.io = io;

