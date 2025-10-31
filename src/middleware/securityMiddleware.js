// src/middleware/securityMiddleware.js
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const mongoSanitize = require('express-mongo-sanitize');
const xss = require('xss-clean');
const hpp = require('hpp');
const logger = require('../config/logger');

// Rate limiting configurations for different endpoints
const createRateLimiter = (windowMs, max, message) => {
    return rateLimit({
        windowMs,
        max,
        message,
        handler: (req, res) => {
            logger.warn({
                rateLimitExceeded: {
                    ip: req.ip,
                    url: req.originalUrl,
                    userId: req.user?.id
                }
            });
            res.status(429).json({
                success: false,
                error: {
                    message,
                    retryAfter: res.getHeader('Retry-After')
                }
            });
        },
        standardHeaders: true,
        legacyHeaders: false,
    });
};

// Different rate limiters for different purposes
const rateLimiters = {
    general: createRateLimiter(
        15 * 60 * 1000, // 15 minutes
        100, // limit each IP to 100 requests per windowMs
        'Too many requests from this IP, please try again later.'
    ),
    
    strict: createRateLimiter(
        15 * 60 * 1000, // 15 minutes
        5, // limit each IP to 5 requests per windowMs
        'Too many attempts, please try again later.'
    ),
    
    auth: createRateLimiter(
        15 * 60 * 1000, // 15 minutes
        10, // limit each IP to 10 requests per windowMs
        'Too many authentication attempts, please try again later.'
    )
};

// Socket.IO rate limiting
const socketRateLimiter = (eventName, maxEmits = 10, windowMs = 1000) => {
    const clients = new Map();
    
    return (socket, next) => {
        const now = Date.now();
        const clientData = clients.get(socket.id) || { count: 0, resetTime: now + windowMs };
        
        if (now > clientData.resetTime) {
            clientData.count = 0;
            clientData.resetTime = now + windowMs;
        }
        
        if (clientData.count >= maxEmits) {
            logger.warn(`Rate limit exceeded for socket ${socket.id} on event ${eventName}`);
            return next(new Error('Rate limit exceeded'));
        }
        
        clientData.count++;
        clients.set(socket.id, clientData);
        
        // Clean up disconnected clients
        socket.on('disconnect', () => {
            clients.delete(socket.id);
        });
        
        next();
    };
};

// Security headers
const securityHeaders = helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            connectSrc: ["'self'", "ws:", "wss:"],
            scriptSrc: ["'self'", "'unsafe-inline'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            imgSrc: ["'self'", "data:", "https:"],
        },
    },
    crossOriginEmbedderPolicy: false,
});

// Input sanitization middleware
const sanitizeInput = (req, res, next) => {
    // Sanitize body, params, and query
    ['body', 'params', 'query'].forEach(key => {
        if (req[key]) {
            Object.keys(req[key]).forEach(field => {
                if (typeof req[key][field] === 'string') {
                    req[key][field] = req[key][field].trim();
                }
            });
        }
    });
    next();
};

module.exports = {
    rateLimiters,
    socketRateLimiter,
    securityHeaders,
    sanitizeInput,
    mongoSanitize: mongoSanitize(),
    xssClean: xss(),
    hpp: hpp()
};

